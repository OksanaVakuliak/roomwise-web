import { fireEvent, screen, within } from '@testing-library/react';
import { useCallback, useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '@/test/axe';
import { renderWithProviders } from '@/test/render-with-providers';
import {
  FormulaField,
  type FormulaFieldHandle,
} from '../FormulaField/FormulaField';
import {
  FormulaPalette,
  type FormulaPaletteGroup,
  type FormulaPaletteProps,
} from './FormulaPalette';

const groups: FormulaPaletteGroup[] = [
  {
    title: 'Variables',
    defaultOpen: true,
    items: [
      { token: 'floorArea', label: 'Floor area', hint: 'Square meters' },
      { token: 'wallArea', label: 'Wall area', hint: 'Walls minus openings' },
    ],
  },
  {
    title: 'Functions',
    items: [
      {
        token: 'ceil()',
        label: 'Round up',
        hint: 'Next integer',
        caretBack: 1,
      },
    ],
  },
];

const texts = {
  searchLabel: 'Search',
  clearSearchLabel: 'Clear',
  emptyLabel: 'Nothing found',
};

function renderPalette(props: Partial<FormulaPaletteProps> = {}) {
  return renderWithProviders(
    <FormulaPalette groups={groups} onInsert={vi.fn()} {...texts} {...props} />,
  );
}

function Harness({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  const handle = useRef<FormulaFieldHandle>(null);
  const insert = useCallback(
    (token: string, caretBack?: number) =>
      handle.current?.insert(token, caretBack),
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
      <FormulaPalette groups={groups} onInsert={insert} {...texts} />
    </>
  );
}

describe('FormulaPalette', () => {
  it('opens the default groups and collapses the others', () => {
    renderPalette();
    const variables = screen.getByRole('region', { name: 'Variables' });
    expect(within(variables).getAllByRole('button')).toHaveLength(3);
    expect(
      screen.getByRole('button', { name: 'Variables', expanded: true }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Functions', expanded: false }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Round up/ }),
    ).not.toBeInTheDocument();
  });

  it('expands a collapsed group', () => {
    renderPalette();
    fireEvent.click(screen.getByRole('button', { name: 'Functions' }));
    expect(
      screen.getByRole('button', { name: /Round up/ }),
    ).toBeInTheDocument();
  });

  it('describes an item by its hint', () => {
    renderPalette();
    expect(
      screen.getByRole('button', { name: /Floor area/ }),
    ).toHaveAccessibleDescription('Square meters');
  });

  it('shows the label and the token of an item', () => {
    renderPalette();
    const item = screen.getByRole('button', { name: /Floor area/ });
    expect(item).toHaveTextContent('Floor area');
    expect(item).toHaveTextContent('floorArea');
  });

  it('shows the target line only when given', () => {
    const { rerender } = renderPalette();
    expect(screen.queryByText('Insert into: Cost')).not.toBeInTheDocument();
    rerender(
      <FormulaPalette
        groups={groups}
        onInsert={vi.fn()}
        {...texts}
        targetLabel="Insert into: Cost"
      />,
    );
    expect(screen.getByText('Insert into: Cost')).toBeInTheDocument();
  });

  it('filters items by label, token and hint across collapsed groups', () => {
    renderPalette();
    const search = screen.getByRole('searchbox', { name: 'Search' });
    fireEvent.change(search, { target: { value: 'ceil' } });
    expect(screen.getByRole('button', { name: /Round up/ })).toBeVisible();
    expect(
      screen.queryByRole('region', { name: 'Variables' }),
    ).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'openings' } });
    expect(screen.getByRole('button', { name: /Wall area/ })).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /Floor area/ }),
    ).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'FLOOR' } });
    expect(screen.getByRole('button', { name: /Floor area/ })).toBeVisible();
  });

  it('shows the empty text when nothing matches', () => {
    renderPalette();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), {
      target: { value: 'zzz' },
    });
    expect(screen.getByRole('status')).toHaveTextContent('Nothing found');
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('reports the token of the clicked item', () => {
    const onInsert = vi.fn();
    renderPalette({ onInsert });
    fireEvent.click(screen.getByRole('button', { name: /Wall area/ }));
    expect(onInsert).toHaveBeenCalledWith('wallArea', undefined);
  });

  it('reports the caret offset of an item that has one', () => {
    const onInsert = vi.fn();
    renderPalette({ onInsert });
    fireEvent.click(screen.getByRole('button', { name: 'Functions' }));
    fireEvent.click(screen.getByRole('button', { name: /Round up/ }));
    expect(onInsert).toHaveBeenCalledWith('ceil()', 1);
  });

  it('puts the caret between the parentheses of an inserted function', () => {
    renderWithProviders(<Harness initial="a + b" />);
    const input = screen.getByLabelText<HTMLTextAreaElement>('Formula');
    fireEvent.click(screen.getByRole('button', { name: 'Functions' }));
    input.focus();
    input.setSelectionRange(5, 5);
    fireEvent.click(screen.getByRole('button', { name: /Round up/ }));
    expect(input).toHaveValue('a + b ceil()');
    expect(input.selectionStart).toBe('a + b ceil('.length);
  });

  it('inserts the token at the caret of the field with smart spacing', () => {
    renderWithProviders(<Harness initial="a + b" />);
    const input = screen.getByLabelText<HTMLTextAreaElement>('Formula');
    input.focus();
    input.setSelectionRange(4, 4);
    fireEvent.click(screen.getByRole('button', { name: /Floor area/ }));
    expect(input).toHaveValue('a + floorArea b');
    expect(input).toHaveFocus();
  });

  it('has no axe violations', async () => {
    const { container } = renderPalette({ targetLabel: 'Insert into: Cost' });
    expect(await axe(container)).toHaveNoViolations();
  });
});
