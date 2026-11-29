import type { FormulaError } from '@roomwise/calc-engine';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '@/test/axe';
import { renderWithProviders } from '@/test/render-with-providers';
import { FormulaField } from './FormulaField';

const errors: FormulaError[] = [
  { code: 'UNKNOWN_VARIABLE', position: 4, length: 3 },
];

function formatError(error: FormulaError) {
  return `Problem ${error.code}`;
}

function renderField(list: FormulaError[], onChange = vi.fn()) {
  return renderWithProviders(
    <FormulaField
      label="Formula"
      goToErrorLabel="Go to error"
      value="a * foo + 1"
      onChange={onChange}
      errors={list}
      formatError={formatError}
    />,
  );
}

describe('FormulaField', () => {
  it('reports typed value', () => {
    const onChange = vi.fn();
    renderField([], onChange);
    fireEvent.change(screen.getByLabelText('Formula'), {
      target: { value: 'x' },
    });
    expect(onChange).toHaveBeenCalledWith('x');
  });

  it('is valid without errors and has no go to error button', () => {
    renderField([]);
    expect(screen.getByLabelText('Formula')).not.toHaveAttribute(
      'aria-invalid',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('marks the offending range under the formula', () => {
    renderField(errors);
    expect(screen.getByText('^^^', { exact: false }).textContent).toBe(
      '    ^^^',
    );
  });

  it('flags the field invalid and links the errors', () => {
    renderField(errors);
    const input = screen.getByLabelText('Formula');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Problem UNKNOWN_VARIABLE');
  });

  it('puts the caret on the error range', () => {
    renderField(errors);
    const input = screen.getByLabelText<HTMLInputElement>('Formula');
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
