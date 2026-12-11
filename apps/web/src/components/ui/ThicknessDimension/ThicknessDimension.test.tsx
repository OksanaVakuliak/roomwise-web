import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from '@/test/axe';
import { ThicknessDimension } from './ThicknessDimension';

describe('ThicknessDimension', () => {
  it('shows the label next to the content it measures', async () => {
    const { container } = render(
      <ThicknessDimension label="66 mm to the slab">
        <p>Layers</p>
      </ThicknessDimension>,
    );
    expect(screen.getByText('66 mm to the slab')).toBeInTheDocument();
    expect(screen.getByText('Layers')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders the desktop size', () => {
    render(
      <ThicknessDimension label="66 mm" size="desktop">
        <p>Layers</p>
      </ThicknessDimension>,
    );
    expect(screen.getByText('66 mm')).toBeInTheDocument();
  });
});
