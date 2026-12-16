import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import VersionBadge from '@/components/VersionBadge';
import LocaleSwitch from '@/components/LocaleSwitch';
import MethodologyBanner from '@/components/macc/MethodologyBanner';
import HowToRead from '@/components/macc/HowToRead';
import KpiStrip from '@/components/macc/KpiStrip';
import SectorLegend from '@/components/macc/SectorLegend';
import MaccChart from '@/components/macc/MaccChart';
import MeasuresTable from '@/components/macc/MeasuresTable';
import ProjectDrilldown from '@/components/drilldown/ProjectDrilldown';
import AssumptionsPanel from '@/components/assumptions/AssumptionsPanel';
import GlobalAssumptionsPanel from '@/components/assumptions/GlobalAssumptionsPanel';
import ExportBar from '@/components/assumptions/ExportBar';
import ScenarioUrlSync from '@/components/assumptions/ScenarioUrlSync';
import CommunityLoader from '@/components/macc/CommunityLoader';
import AuthButtonGate from '@/components/collab/AuthButtonGate';
import AllComments from '@/components/collab/AllComments';
import MeasureDrilldownGate from '@/components/measure/MeasureDrilldownGate';
import McpConnectPanel from '@/components/measure/McpConnectPanel';
import ConnectAiGate from '@/components/measure/ConnectAiGate';
import ProposeMeasureLink from '@/components/measure/ProposeMeasureLink';
import CarbonPricePanel from '@/components/macc/CarbonPricePanel';
import HorizonBanner from '@/components/macc/HorizonBanner';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('app');

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{t('title')}</h1>
          <p className="mt-0.5 text-sm text-muted">{t('subtitle')}</p>
          {/* Read-first lead: the curve is a cited, recomputable measure base; proposing a
              measure through the AI connector is the secondary call-to-action. */}
          <p className="mt-2 max-w-3xl text-sm text-slate-700">{t('lead')}</p>
          <ProposeMeasureLink />
        </div>
        <div className="flex items-center gap-2">
          <ConnectAiGate />
          <AuthButtonGate />
          <LocaleSwitch />
        </div>
      </header>

      <ScenarioUrlSync />
      <CommunityLoader />

      <div className="space-y-4">
        <HorizonBanner />
        <MethodologyBanner />
        <KpiStrip />
        <HowToRead />

        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectorLegend />
            <ExportBar />
          </div>
          {/* Chart: secondary on mobile (scroll to it); measures table is primary below. */}
          <div className="hidden sm:block">
            <MaccChart />
          </div>
        </section>

        {/* Carbon price + abatement target: lines on the curve and a readout of what clears. */}
        <CarbonPricePanel />

        {/* Sliders sit under the curve they move. */}
        <AssumptionsPanel />
        <GlobalAssumptionsPanel />

        <section>
          <MeasuresTable />
        </section>

        {/* Read-only measure drill-down (formulas + indicators by section; logged-in only,
            renders nothing unless the collab/Supabase layer is configured) */}
        <MeasureDrilldownGate />

        {/* Secondary: propose a measure through the AI connector (header button and the
            lead link scroll here). */}
        <McpConnectPanel />

        {/* Mobile: chart available below the list */}
        <section className="sm:hidden">
          <MaccChart />
        </section>

        {/* Global comments feed — every comment, tagged with its anchor (collab
            layer; renders nothing when backend off) */}
        <AllComments className="rounded-lg border border-line bg-white p-4" />
      </div>

      <footer className="mt-6 flex justify-center border-t border-line pt-4">
        <VersionBadge />
      </footer>

      <ProjectDrilldown />
    </main>
  );
}
