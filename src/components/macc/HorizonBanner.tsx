'use client';
// The single horizon of the curve (decision Q5): every bar is abatement in one year against
// the BTR1 inventory baseline. Always shown — a MACC without a year invites "by when?".
import { useLocale, useTranslations } from 'next-intl';
import { dataset } from '@/lib/data';
import { fmt } from '@/lib/format';

export default function HorizonBanner() {
  const locale = useLocale();
  const t = useTranslations('horizon');
  const { horizonYear = 2035, baselineYear = 2022, totalEmissionsMt } = dataset.meta;
  return (
    <div className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-800" data-horizon-banner="">
      <span className="font-semibold">{t('title', { year: horizonYear, base: baselineYear })}</span>{' '}
      {t('body', { year: horizonYear, base: baselineYear, mt: fmt(totalEmissionsMt, locale, { maximumFractionDigits: 0 }) })}
    </div>
  );
}
