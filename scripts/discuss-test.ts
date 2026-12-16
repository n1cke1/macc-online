// W2a — GitHub Discussions links per measure. `npm run discuss-test`; exits non-zero on failure.
import { discussionNewUrl, discussionSearchUrl, measureIdOf } from '../src/lib/discuss';
import { discussionsCategory, discussionsRepo } from '../src/lib/config';
import model from '../data/kz/model.data.json';
import bundleJson from '../data/kz/measures.bundle.json';

let failures = 0;
const ok = (cond: boolean, msg: string) => {
  if (cond) { console.log(`  ✓ ${msg}`); return; }
  failures++; console.log(`  ✗ ${msg}`);
};

const id = measureIdOf('kz', 20);
ok(id === 'kz-20', 'bar id 20 → measure id kz-20');
ok(
  discussionSearchUrl(id) === `https://github.com/${discussionsRepo}/discussions?discussions_q=kz-20`,
  'search link points at the configured repo with discussions_q=<id>',
);
const name = 'Feed additives & CH₄ (enteric)';
const u = new URL(discussionNewUrl(id, name));
ok(u.pathname === `/${discussionsRepo}/discussions/new`, 'new-discussion link path');
ok(u.searchParams.get('category') === discussionsCategory, 'new-discussion link carries the category');
ok(u.searchParams.get('title') === `[kz-20] ${name}`, 'title is "[<id>] <name>", round-trips through URL encoding');
const rawTitle = discussionNewUrl(id, name).split('&title=')[1] ?? '';
ok(rawTitle.length > 0 && !/[ &₄\[\]]/.test(rawTitle), 'title value is URL-encoded (no raw space, &, [ ], non-ASCII)');

// Every bar on the published curve maps back to a measure id the bundle knows.
const known = new Set((bundleJson as { measures: Array<{ id: string }> }).measures.map((m) => m.id));
const unmapped = (model as { projects: Array<{ id: number }> }).projects
  .map((p) => measureIdOf('kz', p.id))
  .filter((m) => !known.has(m));
ok(unmapped.length === 0, `every curve bar maps to a published measure id (unmapped: ${unmapped.join(',') || 'none'})`);

console.log(`\n${failures === 0 ? 'PASS' : `FAIL (${failures})`}`);
process.exit(failures === 0 ? 0 : 1);
