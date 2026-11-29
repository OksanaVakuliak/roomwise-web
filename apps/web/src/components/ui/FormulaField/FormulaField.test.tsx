import type { FormulaError } from '@roomwise/calc-engine';
import { act, fireEvent, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '@/test/axe';
import { renderWithProviders } from '@/test/render-with-providers';
import { FormulaField, type FormulaFieldHandle } from './FormulaField';

const errors: FormulaError[] = [
  { code: 'UNKNOWN_VARIABLE', position: 4, length: 3 },
];

function formatError(error: FormulaError, value: string) {
  return `Problem ${error.code} in ${value.length}`;
}

function renderField(list: FormulaError[], onChange = vi.fn(), rows?: number) {
  return renderWithProviders(
    <FormulaField
      label="Formula"
      goToErrorLabel="Go to error"
      value="a * foo + 1"
      onChange={onChange}
      errors={list}
      formatError={formatError}
      rows={rows}
    />,
  );
}

function Harness({
  initial,
  handle,
}: {
  initial: string;
  handle: { current: FormulaFieldHandle | null };
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<FormulaFieldHandle>(null);
  handle.current = {
    insert: (token, caretBack) => ref.current?.insert(token, caretBack),
  };
  return (
    <FormulaField
      label="Formula"
      goToErrorLabel="Go to error"
      value={value}
      onChange={setValue}
      errors={[]}
      onInsertRef={ref}
    />
  );
}

function setup(initial: string) {
  const handle = { current: null as FormulaFieldHandle | null };
  renderWithProviders(<Harness initial={initial} handle={handle} />);
  const input = screen.getByLabelText<HTMLTextAreaElement>('Formula');
  return {
    input,
    insert: (token: string, back?: number) =>
      act(() => handle.current?.insert(token, back)),
  };
}

const mirror = () => screen.getByTestId('formula-mirror');

describe('FormulaField', () => {
  it('is a wrapping multi-line textarea', () => {
    renderField([]);
    expect(screen.getByLabelText('Formula').tagName).toBe('TEXTAREA');
  });

  it('reports typed value', () => {
    const onChange = vi.fn();
    renderField([], onChange);
    fireEvent.change(screen.getByLabelText('Formula'), {
      target: { value: 'x' },
    });
    expect(onChange).toHaveBeenCalledWith('x');
  });

  it('sizes the field by the minimum number of rows', () => {
    const { container } = renderField([], vi.fn(), 5);
    expect(
      (
        container.querySelector('[style]') as HTMLElement
      ).style.getPropertyValue('--rows'),
    ).toBe('5');
  });

  it('is valid without errors and has no go to error button', () => {
    renderField([]);
    expect(screen.getByLabelText('Formula')).not.toHaveAttribute(
      'aria-invalid',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(mirror().querySelector('mark')).toBeNull();
  });

  it('highlights the offending range inside the text', () => {
    renderField(errors);
    const marks = mirror().querySelectorAll('mark');
    expect(marks).toHaveLength(1);
    expect(marks[0].textContent).toBe('foo');
    expect(mirror()).toHaveAttribute('aria-hidden', 'true');
  });

  it('highlights one character for an empty range and a marker at the end', () => {
    renderField([{ code: 'FORMULA_SYNTAX', position: 2, length: 0 }]);
    expect(mirror().querySelector('mark')?.textContent).toBe('*');
  });

  it('shows a caret marker when the error is past the end', () => {
    renderField([{ code: 'FORMULA_SYNTAX', position: 11, length: 0 }]);
    expect(mirror().querySelector('mark')?.textContent).toBe(' ');
  });

  it('flags the field invalid and links the errors', () => {
    renderField(errors);
    const input = screen.getByLabelText('Formula');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Problem UNKNOWN_VARIABLE in 11');
  });

  it('puts the caret on the error range', () => {
    renderField(errors);
    const input = screen.getByLabelText<HTMLTextAreaElement>('Formula');
    fireEvent.click(screen.getByRole('button', { name: 'Go to error' }));
    expect(input).toHaveFocus();
    expect(input.selectionStart).toBe(4);
    expect(input.selectionEnd).toBe(7);
  });

  it('has no axe violations', async () => {
    const { container } = renderField(errors);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('FormulaField insert', () => {
  it('appends at the end when the field was never focused', () => {
    const { input, insert } = setup('a + b');
    insert('floorArea');
    expect(input).toHaveValue('a + b floorArea');
  });

  it('adds no space after an operator or an opening bracket', () => {
    const { input, insert } = setup('a * (');
    insert('floorArea');
    expect(input).toHaveValue('a * (floorArea');
  });

  it.each(['a', '12', '(a)', 'a *'])(
    'adds a space before after %s',
    (start) => {
      const { input, insert } = setup(start);
      insert('price');
      expect(input).toHaveValue(`${start} price`);
    },
  );

  it('adds a space after when an identifier or a bracket follows', () => {
    const { input, insert } = setup('a + b');
    input.focus();
    input.setSelectionRange(4, 4);
    insert('price');
    expect(input).toHaveValue('a + price b');
  });

  it('inserts at the remembered selection after the focus moved away', () => {
    const { input, insert } = setup('a + b');
    input.focus();
    input.setSelectionRange(1, 1);
    fireEvent.blur(input);
    input.blur();
    insert('price');
    expect(input).toHaveValue('a price + b');
  });

  it('replaces the selected range', () => {
    const { input, insert } = setup('a + b');
    input.focus();
    input.setSelectionRange(4, 5);
    insert('wallArea');
    expect(input).toHaveValue('a + wallArea');
  });

  it('puts the caret between the brackets of a function', () => {
    const { input, insert } = setup('a +');
    insert('min()', 1);
    expect(input).toHaveValue('a + min()');
    expect(input).toHaveFocus();
    expect(input.selectionStart).toBe('a + min('.length);
  });

  it('flashes the inserted range in the mirror until the next edit', () => {
    const { input, insert } = setup('a +');
    insert('price');
    expect(mirror().querySelector('mark[data-flash]')?.textContent).toBe(
      'price',
    );
    fireEvent.change(input, { target: { value: 'a + pric' } });
    expect(mirror().querySelector('mark')).toBeNull();
  });
});
