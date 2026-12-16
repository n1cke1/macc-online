'use client';
// «Discuss on GitHub» + «start a discussion» for one measure (W2a). Plain outbound links:
// the page holds no comment state and needs no sign-in; GitHub handles accounts.
import { useTranslations } from 'next-intl';
import { dataset } from '@/lib/data';
import { discussionNewUrl, discussionSearchUrl, measureIdOf } from '@/lib/discuss';

export default function DiscussLinks({
  id,
  name,
  compact = false,
}: {
  /** Numeric bar id (MaccPoint.id). */
  id: number;
  /** Measure name; the discussion title uses the English name so one thread serves both locales. */
  name: { ru: string; en: string };
  compact?: boolean;
}) {
  const t = useTranslations('discuss');
  const mid = measureIdOf(dataset.country, id);
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  const linkCls = 'text-sky-700 underline-offset-2 hover:underline';
  if (compact) {
    return (
      <a href={discussionSearchUrl(mid)} target="_blank" rel="noopener noreferrer" onClick={stop} className={`text-xs ${linkCls}`} title={t('discussTitle', { id: mid })}>
        {t('discussShort')}
      </a>
    );
  }
  return (
    <section className="mt-4 rounded-md border border-line px-3 py-2 text-sm">
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{t('heading')}</h3>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <a href={discussionSearchUrl(mid)} target="_blank" rel="noopener noreferrer" onClick={stop} className={linkCls}>
          {t('discuss')}
        </a>
        <a href={discussionNewUrl(mid, name.en || name.ru)} target="_blank" rel="noopener noreferrer" onClick={stop} className={linkCls}>
          {t('start')}
        </a>
      </div>
      <p className="mt-1 text-xs text-muted">{t('hint', { id: mid })}</p>
    </section>
  );
}
