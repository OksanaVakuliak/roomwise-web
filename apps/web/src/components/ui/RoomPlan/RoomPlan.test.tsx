import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '@/test/axe';
import {
  makeBedroomLayout,
  makeLivingRoomLayout,
  makeTightRoomLayout,
} from '@/test/fixtures/elements';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import { RoomPlan } from './RoomPlan';

const props = {
  name: 'Bedroom',
  details: '4.2 × 3.6',
  lengthCm: 420,
  widthCm: 360,
};

const bedroom = { ...props, lengthCm: 400, widthCm: 350 };
const living = { ...props, lengthCm: 500, widthCm: 400 };

function drawing(element: React.ReactElement) {
  const { container } = renderWithProviders(element);
  const svg = container.querySelector('svg');
  const contour = () => svg?.querySelector('[data-contour]')?.getAttribute('d');
  const opening = (kind: string) =>
    svg?.querySelector(`g[data-opening="${kind}"]`) ?? null;
  const paths = (kind: string, part: string) =>
    Array.from(
      opening(kind)?.querySelectorAll(`[data-part="${part}"]`) ?? [],
      (node) => node.getAttribute('d'),
    );
  return { container, svg, contour, opening, paths };
}

describe('RoomPlan', () => {
  it('renders a button with the name and details', () => {
    renderWithProviders(<RoomPlan {...props} />);
    const button = screen.getByRole('button', { name: /Bedroom/ });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveTextContent('4.2 × 3.6');
  });

  it('is not marked current by default', () => {
    renderWithProviders(<RoomPlan {...props} />);
    expect(screen.getByRole('button')).not.toHaveAttribute('aria-current');
  });

  it('marks the current plan with aria-current', () => {
    renderWithProviders(<RoomPlan {...props} state="current" />);
    expect(screen.getByRole('button')).toHaveAttribute('aria-current', 'true');
  });

  it('derives the sketch proportions from the room dimensions', () => {
    const { container } = renderWithProviders(<RoomPlan {...props} />);
    const sketch = container.querySelector('button > span');
    expect(sketch).toHaveAttribute('aria-hidden', 'true');
    expect(sketch).toHaveStyle({
      '--room-length': '4.2',
      '--room-width': '3.6',
    });
  });

  it.each(['mobile', 'desktop'] as const)('applies the %s size', (size) => {
    renderWithProviders(<RoomPlan {...props} size={size} />);
    expect(screen.getByRole('button').className).toMatch(new RegExp(size));
  });

  it('forwards click handlers', () => {
    const onClick = vi.fn();
    renderWithProviders(<RoomPlan {...props} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('draws the plan in metres and hides it from assistive technology', () => {
    const { svg } = drawing(<RoomPlan {...props} />);
    expect(svg).toHaveAttribute('viewBox', '0 0 4.2 3.6');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
  });

  it.each([undefined, null])(
    'draws a closed contour for layout %s',
    (layout) => {
      const { svg, contour } = drawing(<RoomPlan {...props} layout={layout} />);
      expect(contour()).toBe('M0 3.6L0 0L4.2 0L4.2 3.6Z');
      expect(svg?.querySelector('[data-opening]')).toBeNull();
    },
  );

  it('leaves a gap in every wall where an opening is', () => {
    const { contour, opening } = drawing(
      <RoomPlan {...living} layout={makeLivingRoomLayout()} />,
    );
    expect(contour()).toBe(
      [
        'M0 3.1L0 2.8',
        'M0 1.8L0 0L1.8 0',
        'M3.2 0L5 0L5 0.3',
        'M5 1.8L5 4L0 4L0 3.9',
      ].join(''),
    );
    expect(opening('DOOR_INTERIOR')).toHaveAttribute('data-wall', 'A');
    expect(opening('WINDOW')).toHaveAttribute('data-wall', 'B');
    expect(opening('BALCONY_BLOCK')).toHaveAttribute('data-wall', 'C');
    expect(opening('ARCH')).toHaveAttribute('data-wall', 'A');
  });

  it('measures an opening on the bottom wall from the right', () => {
    const layout = makeBedroomLayout();
    const [door] = layout.openings;
    const { contour } = drawing(
      <RoomPlan
        {...bedroom}
        layout={{
          ...layout,
          openings: [{ ...door, wall: 'D', offsetMm: 500 }],
        }}
      />,
    );
    expect(contour()).toBe('M2.7 3.5L0 3.5L0 0L4 0L4 3.5L3.5 3.5');
  });

  it('draws a hinged door as a leaf with a quarter circle', () => {
    const { paths } = drawing(
      <RoomPlan {...bedroom} layout={makeBedroomLayout()} />,
    );
    expect(paths('DOOR_INTERIOR', 'swing')).toEqual([
      'M0 3.4L0.8 3.4A0.8 0.8 0 0 0 0 2.6',
    ]);
  });

  it('draws a window as a double line across the gap', () => {
    const { paths } = drawing(
      <RoomPlan {...bedroom} layout={makeBedroomLayout()} />,
    );
    expect(paths('WINDOW', 'window')).toEqual([
      'M1.3 0L2.7 0M1.3 0.25L2.7 0.25M1.3 0L1.3 0.25M2.7 0L2.7 0.25',
    ]);
  });

  it('draws a balcony block as a hinged door next to a window', () => {
    const { paths } = drawing(
      <RoomPlan {...living} layout={makeLivingRoomLayout()} />,
    );
    expect(paths('BALCONY_BLOCK', 'swing')).toEqual([
      'M5 0.3L4.3 0.3A0.7 0.7 0 0 0 5 1',
    ]);
    expect(paths('BALCONY_BLOCK', 'window')).toEqual([
      'M5 1L5 1.8M4.75 1L4.75 1.8M5 1L4.75 1M5 1.8L4.75 1.8',
    ]);
  });

  it('draws a sliding door as a leaf along the wall', () => {
    const layout = makeBedroomLayout();
    const [door] = layout.openings;
    const { paths } = drawing(
      <RoomPlan
        {...bedroom}
        layout={{
          ...layout,
          openings: [{ ...door, kind: 'DOOR_SLIDING', offsetMm: 1000 }],
        }}
      />,
    );
    expect(paths('DOOR_SLIDING', 'leaf')).toEqual(['M0.25 2.9L0.25 2.1']);
    expect(paths('DOOR_SLIDING', 'swing')).toEqual([]);
  });

  it('keeps a sliding leaf off the opening before it', () => {
    const layout = makeBedroomLayout();
    const [door] = layout.openings;
    const { paths } = drawing(
      <RoomPlan
        {...bedroom}
        layout={{
          ...layout,
          openings: [
            door,
            {
              ...door,
              clientId: 'sliding',
              kind: 'DOOR_SLIDING',
              offsetMm: 1200,
            },
          ],
        }}
      />,
    );
    expect(paths('DOOR_SLIDING', 'leaf')).toEqual(['M0.25 2.45L0.25 1.65']);
  });

  it('draws an arch as a dashed line without covering the fill', () => {
    const { paths } = drawing(
      <RoomPlan {...living} layout={makeLivingRoomLayout()} />,
    );
    expect(paths('ARCH', 'arch')).toEqual(['M0.08 2.8L0.08 1.8']);
    expect(paths('ARCH', 'gap')).toEqual([]);
  });

  it('keeps the door swing inside a tiny room', () => {
    const { opening } = drawing(
      <RoomPlan
        {...props}
        lengthCm={60}
        widthCm={120}
        layout={makeTightRoomLayout()}
      />,
    );
    const clip = opening('DOOR_INTERIOR')?.querySelector('svg');
    expect(clip).toHaveAttribute('width', '0.6');
    expect(clip).toHaveAttribute('height', '1.2');
    expect(clip?.querySelector('[data-part="swing"]')).not.toBeNull();
  });

  it('keeps the accessible name when the plan has openings', () => {
    renderWithProviders(<RoomPlan {...bedroom} layout={makeBedroomLayout()} />);
    expect(screen.getByRole('button')).toHaveAccessibleName('Bedroom4.2 × 3.6');
  });

  it.each(forEachLocale)('has no axe violations in %s', async (locale) => {
    const { container } = renderWithProviders(
      <RoomPlan {...living} layout={makeLivingRoomLayout()} state="current" />,
      { locale },
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
