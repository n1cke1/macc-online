'use client';
// «See also» block of a bar's detail (W4c): outbound links to pages on the measure's subject.
// Rendered only when the measure carries `see_also` in koregen-macc.
import { useTranslations } from 'next-intl';
import { dataset } from '@/lib/data';
import { measureIdOf } from '@/lib/discuss';
import { seeAlsoOf, seeAlsoUrl } from '@/lib/see-also';

export default function SeeAlsoLinks({ id, locale }: { id: number; locale: 'ru' | 'en' }) {
  const t = useTranslations('seeAlso');
  const links = seeAlsoOf(measureIdOf(dataset.country, id));
  if (links.length === 0) return null;
  return (
    <section className="mt-4 rounded-md border border-line px-3 py-2 text-sm">
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{t('heading')}</h3>
      <ul className="space-y-1">
        {links.map((l) => (
          <li key={`${l.site}${l.path}`}>
            <a href={seeAlsoUrl(l, locale)} target="_blank" rel="noopener" className="text-sky-700 underline-offset-2 hover:underline">
              {l.label[locale] || l.label.ru}
            </a>
            <span className="ml-1 text-xs text-muted">{t(`site.${l.site}`)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
