// Read the measure tree of the public data repo koregen-macc (git is the source of truth, W3b).
//
//   <dir>/measures/<cc>/<id>.yaml        one measure per file (published and drafts, `scope` says which)
//   <dir>/library/global/<section>.yaml  country-independent library sections
//   <dir>/library/<cc>/<section>.yaml    country-specific sections
//
// koregen-macc is public and takes proposals, so it is read as DATA only: this loader parses
// YAML and never imports or runs code from that repo (its validator/ is a copy of
// src/lib/measure, the bake uses the original here). The section table mirrors
// koregen-macc/validator/layout.ts; its order is the key order of the library object in
// measures.bundle.json, so changing it changes the bundle bytes.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { Library, Measure } from '../src/lib/measure/schema';

export const SECTIONS: Array<{ key: keyof Library; file: string; scope: 'global' | 'country' }> = [
  { key: 'resources', file: 'resources.yaml', scope: 'country' },
  { key: 'technologies', file: 'technologies.yaml', scope: 'country' },
  { key: 'products', file: 'products.yaml', scope: 'country' },
  { key: 'references', file: 'references.yaml', scope: 'country' },
  { key: 'checks', file: 'checks.yaml', scope: 'global' },
  { key: 'indicators', file: 'indicators.yaml', scope: 'country' },
  { key: 'subsectors', file: 'subsectors.yaml', scope: 'country' },
  { key: 'uiHelp', file: 'ui-help.yaml', scope: 'global' },
  { key: 'formulaTemplates', file: 'formula-templates.yaml', scope: 'global' },
  { key: 'globals', file: 'globals.yaml', scope: 'country' },
  { key: 'units', file: 'units.yaml', scope: 'global' },
  { key: 'bridges', file: 'bridges.yaml', scope: 'global' },
  // W4a1 — Koregen platform numbers (`kgn:<cc>#<key>`), synced from Koregen main by koregen-macc.
  { key: 'platform', file: 'platform.yaml', scope: 'country' },
];

export interface GitSource {
  library: Library;
  measures: Measure[];
  /** HEAD commit of the data repo, with `-dirty` when measures/ or library/ have uncommitted changes. */
  sha: string;
  dirty: boolean;
  /** Commit date of HEAD (yyyy-mm-dd); the bake date of a clean tree, so a rebake is reproducible. */
  commitDate: string;
}

const readYaml = (path: string): unknown => parse(readFileSync(path, 'utf8'));

function git(dir: string, args: string[]): string {
  return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export function loadGitSource(dir: string, country: string): GitSource {
  const library: Record<string, unknown> = {};
  for (const s of SECTIONS) {
    const sub = s.scope === 'global' ? 'global' : country;
    const path = join(dir, 'library', sub, s.file);
    if (!existsSync(path)) throw new Error(`koregen-macc: missing library/${sub}/${s.file}`);
    library[s.key] = readYaml(path);
  }
  const mdir = join(dir, 'measures', country);
  if (!existsSync(mdir)) throw new Error(`koregen-macc: missing measures/${country}/`);
  const measures: Measure[] = [];
  for (const name of readdirSync(mdir).filter((f) => f.endsWith('.yaml')).sort()) {
    const doc = readYaml(join(mdir, name)) as Measure | null;
    if (!doc || typeof doc !== 'object' || typeof doc.id !== 'string') throw new Error(`koregen-macc: measures/${country}/${name} has no id`);
    if (`${doc.id}.yaml` !== name) throw new Error(`koregen-macc: measures/${country}/${name} holds id ${doc.id}`);
    measures.push(doc);
  }
  const head = git(dir, ['rev-parse', 'HEAD']);
  const dirty = git(dir, ['status', '--porcelain', '--', 'measures', 'library']) !== '';
  const commitDate = git(dir, ['log', '-1', '--format=%cs', 'HEAD']);
  return { library: library as unknown as Library, measures, sha: dirty ? `${head}-dirty` : head, dirty, commitDate };
}
