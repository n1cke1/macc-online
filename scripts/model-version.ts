// The one model version of the curve (W1e) — shared by the bake and `curve-invariants`.
//
//   modelVersion = <country>-<first 12 hex of sha256(inputsSha256 + curveSha256)>
//     inputsSha256 = sha256 of the bake inputs: the library + the published measure documents
//                    (sorted by id), exactly as committed in data/<country>/measures.bundle.json
//     curveSha256  = sha256 of the baked bars (model.data.json `projects`)
//
// So the version changes when a measure, a library value or the calc result changes, and two
// people who rebake the same committed inputs get the same string. Hashing uses a key-sorted
// JSON serialisation, so it does not depend on the key order a database returns.
import { createHash } from 'node:crypto';
import type { MaccPoint } from '../data/schema';
import type { Library, Measure } from '../src/lib/measure/schema';

export function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export interface ModelVersion {
  modelVersion: string;
  inputsSha256: string;
  curveSha256: string;
}

export function computeModelVersion(
  country: string,
  library: Library,
  published: Measure[],
  projects: MaccPoint[],
): ModelVersion {
  const measures = [...published].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  const inputsSha256 = sha256(stableStringify({ library, measures }));
  const curveSha256 = sha256(stableStringify(projects));
  return { modelVersion: `${country}-${sha256(inputsSha256 + curveSha256).slice(0, 12)}`, inputsSha256, curveSha256 };
}
