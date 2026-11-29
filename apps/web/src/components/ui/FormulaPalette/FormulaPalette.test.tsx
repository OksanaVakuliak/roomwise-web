import { fireEvent, screen, within } from '@testing-library/react';
import { useCallback, useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '@/test/axe';
import { renderWithProviders } from '@/test/render-with-providers';
import {
  FormulaField,
  type FormulaFieldHandle,
} from '../FormulaField/FormulaField';
import { FormulaPalette, type FormulaPaletteGroup } from './FormulaPalette';

const groups: FormulaPaletteGroup[] = [
  {
    title: 'Variables',
    items: [
      { token: 'floorArea', label: 'Floor area', hint: 'Square meters' },
      { token: 'wallArea', label: 'Wall area', hint: 'Walls minus openings' },
    ],
  },
  {
    title: 'Functions',
    items: [{ token: 'ceil()', label: 'Round up', hint: 'Next integer' }],
  },
];

function Harness({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  const handle = useRef<FormulaFieldHandle>(null);
  const insert = useCallback(
    (token: string) => handle.current?.insert(token),
    [],
  );
  return (
    <>
      <FormulaField
        label="Formula"
        goToErrorLabel="Go to error"
        value={value}
        onChange={setValue}
        errors={[]}
        onInsertRef={handle}
      />
      <FormulaPalette groups={groups} onInsert={insert} />
    </>
  );
}

describe('FormulaPalette', () => {
  it('renders every group with its items and hints', () => {
    renderWithProviders(<FormulaPalette groups={groups} onInsert={vi.fn()} />);
    const variables = screen.getByRole('region', { name: 'Variables' });
    expect(within(variables).getAllByRole('button')).toHaveLength(2);
    expect(
      screen.getByRole('region', { name: 'Functions' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Floor area/ }),
    ).toHaveAccessibleDescription('Square meters');
  });

  it('reports the token of the clicked item', () => {
    const onInsert = vi.fn();
    renderWithProviders(<FormulaPalette groups={groups} onInsert={onInsert} />);
    fireEvent.click(screen.getByRole('button', { name: /Wall area/ }));
    expect(onInsert).toHaveBeenCalledWith('wallArea');
  });

  it('inserts the token at the caret of the field and restores focus', () => {
    renderWithProviders(<Harness initial="a + b" />);
    const input = screen.getByLabelText<HTMLInputElement>('Formula');
    input.focus();
    input.setSelectionRange(2, 2);
    fireEvent.click(screen.getByRole('button', { name: /Floor area/ }));
    expect(input).toHaveValue('a floorArea+ b');
    expect(input).toHaveFocus();
    expect(input.selectionStart).toBe(2 + 'floorArea'.length);
  });

  it('replaces the selected range', () => {
    renderWithProviders(<Harness initial="a + b" />);
    const input = screen.getByLabelText<HTMLInputElement>('Formula');
    input.setSelectionRange(4, 5);
    fireEvent.click(screen.getByRole('button', { name: /Wall area/ }));
    expect(input).toHaveValue('a + wallArea');
  });

  it('has no axe violations', async () => {
    const { container } = renderWithProviders(
      <FormulaPalette groups={groups} onInsert={vi.fn()} />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
