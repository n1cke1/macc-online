'use client';
// Makes a bar addressable by URL (W4c): `#kz-3` opens measure kz-3's detail, and selecting a bar
// writes its hash back (replaceState — no navigation, no history spam), so a bar can be linked
// from elsewhere (Koregen pages) and shared. Renders nothing. The scenario query (`?c=&g=…`,
// ScenarioUrlSync) is left untouched.
import { useEffect, useRef } from 'react';
import { dataset } from '@/lib/data';
import { measureIdOf } from '@/lib/discuss';
import { measureHash, measureIdFromHash } from '@/lib/see-also';
import { useScenario, useUi } from '@/store';

export default function SelectionUrlSync() {
  const selectedId = useUi((s) => s.selectedId);
  const rightOpen = useUi((s) => s.rightOpen);
  const select = useUi((s) => s.select);
  const hydrated = useRef(false);

  // Open the bar named by the hash on mount and on manual hash edits.
  useEffect(() => {
    const open = () => {
      const mid = measureIdFromHash(window.location.hash, dataset.country);
      if (!mid) return;
      const n = Number(mid.slice(dataset.country.length + 1));
      if (useScenario.getState().projects.some((p) => p.id === n)) select(n);
    };
    open();
    hydrated.current = true;
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mirror the open detail into the hash; closing it clears the hash.
  useEffect(() => {
    if (!hydrated.current) return;
    const want = selectedId != null && rightOpen ? measureHash(measureIdOf(dataset.country, selectedId)) : '';
    if (window.location.hash === want) return;
    window.history.replaceState(null, '', window.location.pathname + window.location.search + want);
  }, [selectedId, rightOpen]);

  return null;
}
