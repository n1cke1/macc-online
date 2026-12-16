// Cross-links of a measure (W4c): `see_also` of the baked measure → absolute URLs. Pure string
// building; the links are data in koregen-macc, the base URLs live in config.ts.
import { seeAlsoSites } from './config';
import { bundleMeasure } from './calc/measure-recalc';
import type { SeeAlsoLink } from './measure/schema';

/** Absolute URL of one link for the locale (Koregen exports with trailing slashes). */
export function seeAlsoUrl(link: SeeAlsoLink, locale: 'ru' | 'en'): string {
  const site = seeAlsoSites[link.site];
  if (!site) throw new Error(`see_also: unknown site '${link.site}'`);
  return `${site.base}${locale === 'en' ? site.enPrefix : ''}${link.path}/`;
}

/** The `see_also` links of a published measure (empty when it has none). */
export function seeAlsoOf(measureId: string): SeeAlsoLink[] {
  return bundleMeasure(measureId)?.see_also ?? [];
}

/** Hash that opens a measure on the curve: `#kz-3`. Koregen back-links use the same form. */
export function measureHash(measureId: string): string {
  return `#${measureId}`;
}

/** Parse `#kz-3` → 'kz-3' for the given country; anything else → null. */
export function measureIdFromHash(hash: string, country: string): string | null {
  const m = hash.match(new RegExp(`^#(${country}-\\d+)$`));
  return m ? m[1] : null;
}
