'use client';
// Secondary call-to-action under the read-first lead: proposing a measure through the AI
// connector. Opens the connector panel further down; renders nothing when no connector
// URL is configured. No Supabase import (static core).
import { useTranslations } from 'next-intl';
import { mcpConnectorUrl } from '@/lib/config';
import { openConnectPanel } from '@/lib/connect-panel';

export default function ProposeMeasureLink() {
  const t = useTranslations('app');
  if (!mcpConnectorUrl) return null;
  return (
    <p className="mt-1.5 text-xs text-muted">
      {t.rich('propose', {
        link: (chunks) => (
          <button onClick={openConnectPanel} className="font-medium text-violet-700 underline underline-offset-2">
            {chunks}
          </button>
        ),
      })}
    </p>
  );
}
