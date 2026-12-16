'use client';
// Carbon-price lever + readout: "at $X/t, N measures clear M Mt/yr at net cost C" and
// "reaching N Mt/yr needs a carbon price of $Y/t and costs Z". UI only — it reads the
// plotted merit order (same filter as the chart) and never touches the model.
import { useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { clearingAt, costToReach, visiblePoints } from '@/lib/curve-readout';
import { fmt, fmtInt, fmtMt, fmtMac } from '@/lib/format';
import { CARBON_PRICE_MAX, useCarbon, useScenario, useUi } from '@/store';

export default function CarbonPricePanel() {
  const locale = useLocale();
  const t = useTranslations('carbon');
  const projects = useScenario((s) => s.projects);
  const { hiddenSectors, showDisplaced } = useUi();
  const { price, targetMt, setPrice, setTargetMt } = useCarbon();

  const points = useMemo(
    () => visiblePoints(projects, hiddenSectors, showDisplaced),
    [projects, hiddenSectors, showDisplaced],
  );
  const clear = useMemo(() => clearingAt(points, price), [points, price]);
  const reach = useMemo(() => costToReach(points, targetMt * 1000), [points, targetMt]);
  const totalMt = Math.ceil(clear.totalAbatementKt / 1000);

  const money = (mUsd: number) => fmt(mUsd, locale, { maximumFractionDigits: 0 });
  const share = clear.totalAbatementKt ? clear.abatementKt / clear.totalAbatementKt : 0;

  return (
    <section className="rounded-lg border border-red-200 bg-red-50/30 p-4" data-carbon-panel="">
      <h2 className="text-sm font-semibold">{t('title')}</h2>
      <p className="mb-3 mt-1 text-xs text-muted">{t('hint')}</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <label htmlFor="carbon-price" className="text-sm text-slate-700">{t('priceLabel')}</label>
            <span className="text-sm font-semibold tabular-nums text-red-700">
              {fmtInt(price, locale)} USD/{locale === 'en' ? 't' : 'т'} CO₂
            </span>
          </div>
          <input
            id="carbon-price"
            type="range"
            min={0}
            max={CARBON_PRICE_MAX}
            step={1}
            value={price}
            onChange={(e) => setPrice(Number(e.target.value))}
            className="w-full accent-red-600"
          />
          <p className="mt-2 text-sm text-slate-800" data-readout-price="">
            {t('clears', {
              price: fmtInt(price, locale),
              count: clear.count,
              total: clear.total,
              mt: fmtMt(clear.abatementKt, locale),
              share: fmt(share * 100, locale, { maximumFractionDigits: 0 }),
            })}{' '}
            {t('clearsCost', { cost: money(clear.costMUsd) })}
          </p>
        </div>

        <div>
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <label htmlFor="carbon-target" className="text-sm text-slate-700">{t('targetLabel')}</label>
            <span className="text-sm font-semibold tabular-nums text-violet-700">
              {fmtInt(targetMt, locale)} Mt CO₂eq/{locale === 'en' ? 'yr' : 'год'}
            </span>
          </div>
          <input
            id="carbon-target"
            type="range"
            min={0}
            max={Math.max(totalMt, 1)}
            step={1}
            value={Math.min(targetMt, Math.max(totalMt, 1))}
            onChange={(e) => setTargetMt(Number(e.target.value))}
            className="w-full accent-violet-600"
          />
          <p className="mt-2 text-sm text-slate-800" data-readout-target="">
            {reach.reachable
              ? t('reach', {
                  mt: fmtInt(targetMt, locale),
                  count: reach.count,
                  mac: fmtMac(reach.marginalMac, locale),
                  cost: money(reach.costMUsd),
                })
              : t('unreachable', { mt: fmtInt(targetMt, locale), total: fmtMt(reach.totalAbatementKt, locale) })}
          </p>
        </div>
      </div>
      <p className="mt-3 text-[11px] text-muted">{t('method')}</p>
    </section>
  );
}
