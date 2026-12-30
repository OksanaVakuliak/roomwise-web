import type { PlacedOpening } from '@roomwise/calc-engine';
import type { useTranslations } from 'next-intl';
import { useCallback, useRef, useState } from 'react';

export type Notice = { id: number; text: string; visible: boolean };

type Translate = ReturnType<typeof useTranslations<'OpeningsEditor'>>;

type PlacedValues = {
  place: string;
  width: string;
  height: string;
  bottom: string;
};

export function placedMessage(
  t: Translate,
  { kind }: PlacedOpening,
  values: PlacedValues,
): string {
  return t(kind === 'WINDOW' ? 'placedWindow' : 'placed', values);
}

export function useAnnouncer() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const count = useRef(0);

  const announce = useCallback((text: string, { visible = false } = {}) => {
    count.current += 1;
    setNotice({ id: count.current, text, visible });
  }, []);
  const clearVisible = useCallback(
    () => setNotice((current) => (current?.visible ? null : current)),
    [],
  );

  return { notice, announce, clearVisible };
}
