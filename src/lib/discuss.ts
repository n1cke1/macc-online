// GitHub Discussions links for a measure (W2a). Pure string building — no network, no
// backend: the static core only links out. Repo and category come from config.ts.
import { discussionsCategory, discussionsRepoUrl } from './config';

/** Measure id of a curve bar. The bake numbers bars by the `kz-N` suffix (numericId). */
export function measureIdOf(country: string, numericId: number): string {
  return `${country}-${numericId}`;
}

/** Search the repo's discussions for the measure id (finds the existing thread, if any). */
export function discussionSearchUrl(measureId: string): string {
  return `${discussionsRepoUrl}/discussions?discussions_q=${encodeURIComponent(measureId)}`;
}

/** Start a new discussion titled `[<id>] <name>` in the configured category. */
export function discussionNewUrl(measureId: string, name: string): string {
  const title = `[${measureId}] ${name}`.trim();
  return `${discussionsRepoUrl}/discussions/new?category=${encodeURIComponent(discussionsCategory)}&title=${encodeURIComponent(title)}`;
}
