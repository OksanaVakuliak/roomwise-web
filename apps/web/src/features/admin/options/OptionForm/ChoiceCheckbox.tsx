'use client';

import { type ChangeEvent, useCallback } from 'react';
import { Checkbox } from '@/components/ui';

type ChoiceCheckboxProps = {
  value: string;
  label: string;
  checked: boolean;
  onToggle: (value: string, checked: boolean) => void;
};

export function ChoiceCheckbox({
  value,
  label,
  checked,
  onToggle,
}: ChoiceCheckboxProps) {
  const onChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onToggle(value, event.target.checked),
    [onToggle, value],
  );

  return <Checkbox label={label} checked={checked} onChange={onChange} />;
}
