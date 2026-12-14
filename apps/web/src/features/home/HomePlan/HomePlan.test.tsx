import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '@/test/axe';
import { DEMO_FLAT_PLAN } from '../demo-flat';
import { HomePlan } from './HomePlan';

const labels = Object.fromEntries(
  DEMO_FLAT_PLAN.rooms.map((room) => [
    room.id,
    { lines: [room.id, '1 × 1', '1 m²'], ariaLabel: `Room ${room.id}` },
  ]),
);

describe('HomePlan', () => {
  it('turns rooms into pressable buttons when interactive', () => {
    const onSelect = vi.fn();
    render(
      <HomePlan
        layout={DEMO_FLAT_PLAN}
        material="oak"
        labels={labels}
        interactive
        selectedId="bath"
        onSelect={onSelect}
        ariaLabel="Plan"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Room living' }));
    expect(onSelect).toHaveBeenLastCalledWith('living');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Room bath' }), {
      key: 'Enter',
    });
    expect(onSelect).toHaveBeenLastCalledWith('bath');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Room bath' }), {
      key: ' ',
    });
    expect(onSelect).toHaveBeenCalledTimes(3);
    expect(screen.getByRole('button', { name: 'Room bath' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Room living' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('is decorative without interaction', () => {
    const { container } = render(
      <HomePlan layout={DEMO_FLAT_PLAN} material="ash" labels={labels} />,
    );

    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  it('has no accessibility violations', async () => {
    const { container } = render(
      <HomePlan
        layout={DEMO_FLAT_PLAN}
        material="walnut"
        labels={labels}
        widthLabel="9.6 m"
        heightLabel="7.2 m"
        interactive
        ariaLabel="Plan"
      />,
    );

    expect(await axe(container)).toHaveNoViolations();
  });
});
