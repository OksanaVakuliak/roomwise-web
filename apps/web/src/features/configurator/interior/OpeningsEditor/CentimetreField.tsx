'use client';

import { useTranslations } from 'next-intl';
import {
  type ChangeEvent,
  type KeyboardEvent,
  useCallback,
  useState,
} from 'react';
import { NumberField } from '@/components/ui';
import { parseDecimal } from '@/lib/form/parseDecimal';
import { CM_MM, useCentimetres } from './use-centimetres';

export type CentimetreFieldProps = {
  label: string;
  hint?: string;
  invalidMessage: string;
  valueMm: number;
  resetKey: string;
  onApply: (mm: number) => string | undefined;
  onRefuse: (message: string) => void;
};

type Entry = {
  key: string;
  text: string;
  submitted: string;
  error: string | undefined;
};

export function CentimetreField({
  label,
  hint,
  invalidMessage,
  valueMm,
  resetKey,
  onApply,
  onRefuse,
}: CentimetreFieldProps) {
  const t = useTranslations('OpeningsEditor');
  const cm = useCentimetres();
  const initial = cm(valueMm);
  const fresh: Entry = {
    key: resetKey,
    text: initial,
    submitted: initial,
    error: undefined,
  };
  const [stored, setEntry] = useState(fresh);
  const entry = stored.key === resetKey ? stored : fresh;
  if (stored.key !== resetKey) setEntry(fresh);

  const changeText = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const { value } = event.target;
    setEntry((current) => ({ ...current, text: value }));
  }, []);

  const settle = useCallback(
    (changes: Partial<Entry>) =>
      setEntry((current) => ({ ...current, error: undefined, ...changes })),
    [],
  );

  const { text, submitted } = entry;
  const apply = useCallback(() => {
    if (text === submitted) return;
    const value = parseDecimal(text);
    if (value === null || value === undefined) {
      settle({ submitted: text, error: invalidMessage });
      onRefuse(invalidMessage);
      return;
    }
    const target = Math.round(value) * CM_MM;
    if (text === initial || target === valueMm) {
      settle({ text: initial, submitted: initial });
      return;
    }
    const error = onApply(target);
    settle({ submitted: text, error });
    if (error) onRefuse(error);
  }, [
    text,
    submitted,
    initial,
    valueMm,
    invalidMessage,
    onApply,
    onRefuse,
    settle,
  ]);

  const submit = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      apply();
    },
    [apply],
  );

  return (
    <NumberField
      decimal
      label={label}
      hint={hint}
      unit={t('unit')}
      value={entry.text}
      error={entry.error}
      onChange={changeText}
      onBlur={apply}
      onKeyDown={submit}
    />
  );
}
