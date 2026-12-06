import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from '@/test/axe';
import { SquaresLoader } from './SquaresLoader';

describe('SquaresLoader', () => {
  it('exposes an indeterminate progressbar with the label', () => {
    render(<SquaresLoader label="Loading" />);
    const bar = screen.getByRole('progressbar', { name: 'Loading' });
    expect(bar).not.toHaveAttribute('aria-valuenow');
  });

  it('renders five hidden squares', () => {
    render(<SquaresLoader label="Loading" />);
    const squares = screen.getByRole('progressbar').children;
    expect(squares).toHaveLength(5);
    for (const square of Array.from(squares)) {
      expect(square).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('has no axe violations', async () => {
    const { container } = render(<SquaresLoader label="Loading" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
