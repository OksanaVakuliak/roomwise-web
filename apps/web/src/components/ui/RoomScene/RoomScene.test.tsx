import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from '@/test/axe';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import { computeGeometry } from './geometry';
import { RoomScene, type SceneOpening } from './RoomScene';

const props = {
  lengthCm: 420,
  widthCm: 360,
  heightCm: 270,
  lengthLabel: '4.2 m',
  widthLabel: '3.6 m',
  heightLabel: '2.7 m',
  description: 'Bedroom 4.2 by 3.6 m, height 2.7 m',
};

const door: SceneOpening = {
  id: 'door',
  wall: 'A',
  kind: 'DOOR_INTERIOR',
  offsetCm: 40,
  bottomCm: 0,
  widthCm: 80,
  heightCm: 200,
};

const openings: SceneOpening[] = [
  door,
  {
    id: 'window',
    wall: 'B',
    kind: 'WINDOW',
    offsetCm: 140,
    bottomCm: 85,
    widthCm: 140,
    heightCm: 150,
  },
  { ...door, id: 'hidden', wall: 'C', kind: 'ARCH' },
];

const skirting = {
  heightCm: 6,
  runs: [
    { wall: 'A' as const, fromCm: 0, toCm: 40 },
    { wall: 'A' as const, fromCm: 120, toCm: 360 },
    { wall: 'D' as const, fromCm: 0, toCm: 420 },
  ],
};

function markup(container: HTMLElement) {
  return container.querySelector('svg')?.innerHTML;
}

describe('RoomScene', () => {
  it('exposes one image whose text alternative lists all dimensions', () => {
    renderWithProviders(<RoomScene {...props} />);
    const scene = screen.getByRole('img', { name: props.description });
    expect(scene).toHaveAccessibleName(/4\.2/);
    expect(scene).toHaveAccessibleName(/3\.6/);
    expect(scene).toHaveAccessibleName(/2\.7/);
    expect(screen.getAllByRole('img')).toHaveLength(1);
  });

  it('shows the dimension values', () => {
    const { container } = renderWithProviders(<RoomScene {...props} />);
    expect(screen.getByText('4.2 m')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('3.6 m')).toBeInTheDocument();
    expect(screen.getByText('2.7 m')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  it('reproduces the design box for the sample room', () => {
    const { container } = renderWithProviders(<RoomScene {...props} />);
    const polygons = container.querySelectorAll('polygon');
    expect(polygons[0]).toHaveAttribute(
      'points',
      '0,0 94.6,54.6 13.5,101.4 -81.1,46.8',
    );
  });

  it('derives the geometry from the room dimensions', () => {
    const small = renderWithProviders(<RoomScene {...props} />);
    const smallBox = small.container
      .querySelector('svg')
      ?.getAttribute('viewBox');
    small.unmount();
    const large = renderWithProviders(
      <RoomScene {...props} lengthCm={900} widthCm={300} heightCm={300} />,
    );
    const largeBox = large.container
      .querySelector('svg')
      ?.getAttribute('viewBox');
    expect(largeBox).not.toBe(smallBox);
  });

  it.each(['mobile', 'desktop'] as const)('applies the %s size', (size) => {
    const { container } = renderWithProviders(
      <RoomScene {...props} size={size} />,
    );
    expect((container.firstChild as HTMLElement).className).toMatch(
      new RegExp(size),
    );
  });

  it('draws no section line without a section', () => {
    const { container } = renderWithProviders(
      <RoomScene {...props} sectionLabel="A" />,
    );
    expect(container.querySelectorAll('line')).toHaveLength(1);
    expect(container.querySelectorAll('path')).toHaveLength(15);
    expect(screen.queryByText('A')).toBeNull();
  });

  it('reproduces the design floor section line with a label at both ends', () => {
    const { container } = renderWithProviders(
      <RoomScene {...props} section="floor" sectionLabel="A" />,
    );
    const lines = container.querySelectorAll('line');
    const cut = lines[lines.length - 1];
    expect(Number(cut.getAttribute('x1'))).toBeCloseTo(-58, 0);
    expect(Number(cut.getAttribute('y1'))).toBeCloseTo(18, 0);
    expect(Number(cut.getAttribute('x2'))).toBeCloseTo(70, 0);
    expect(Number(cut.getAttribute('y2'))).toBeCloseTo(92, 0);
    expect(container.querySelectorAll('path')).toHaveLength(16);
    const marks = screen.getAllByText('A');
    expect(marks).toHaveLength(2);
    for (const mark of marks) {
      expect(mark).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it.each(['floor', 'wall', 'ceiling'] as const)(
    'places the %s section line inside the view box',
    (section) => {
      const { container } = renderWithProviders(
        <RoomScene {...props} section={section} sectionLabel="X" />,
      );
      const [minX, minY, width, height] = (
        container.querySelector('svg')?.getAttribute('viewBox') ?? ''
      )
        .split(' ')
        .map(Number);
      const lines = container.querySelectorAll('line');
      const cut = lines[lines.length - 1];
      for (const [x, y] of [
        [cut.getAttribute('x1'), cut.getAttribute('y1')],
        [cut.getAttribute('x2'), cut.getAttribute('y2')],
      ].map((pair) => pair.map(Number))) {
        expect(x).toBeGreaterThan(minX);
        expect(x).toBeLessThan(minX + width);
        expect(y).toBeGreaterThan(minY);
        expect(y).toBeLessThan(minY + height);
      }
    },
  );

  it.each(['floor', 'wall', 'ceiling'] as const)(
    'draws the %s section ticks across the line',
    (section) => {
      const cut = computeGeometry(420, 360, 270, section).cut;
      const [, tx, ty] =
        cut?.ticks.match(/l(-?[\d.]+) (-?[\d.]+)/)?.map(Number) ?? [];
      const dx = (cut?.line.x2 ?? 0) - (cut?.line.x1 ?? 0);
      const dy = (cut?.line.y2 ?? 0) - (cut?.line.y1 ?? 0);
      const cosine =
        Math.abs(dx * tx + dy * ty) / (Math.hypot(dx, dy) * Math.hypot(tx, ty));
      expect(cosine).toBeLessThan(0.2);
    },
  );

  it.each([
    [420, 360, 270],
    [100, 100, 220],
    [100, 3000, 270],
    [100, 400, 500],
    [150, 600, 270],
    [200, 200, 250],
    [500, 400, 270],
    [3000, 100, 270],
  ])(
    'keeps the wall section letters of a %ix%ix%i room off every stroke',
    (length, width, height) => {
      const geometry = computeGeometry(length, width, height, 'wall');
      const corners = geometry.outline
        .split(' ')
        .map((pair) => pair.split(',').map(Number));
      const segments = corners
        .slice(1)
        .map((point, index) => [corners[index], point]);
      for (const path of geometry.dimensionPaths) {
        const match = path.match(/^M(\S+) (\S+)L(\S+) (\S+)$/);
        if (match) {
          const [, x1, y1, x2, y2] = match.map(Number);
          segments.push([
            [x1, y1],
            [x2, y2],
          ]);
        }
      }
      const cut = geometry.cut;
      if (!cut) throw new Error('no section');
      segments.push([
        [cut.line.x1, cut.line.y1],
        [cut.line.x2, cut.line.y2],
      ]);
      for (const label of cut.labels) {
        for (const [[x1, y1], [x2, y2]] of segments) {
          for (let step = 0; step <= 100; step += 1) {
            const x = x1 + ((x2 - x1) * step) / 100;
            const y = y1 + ((y2 - y1) * step) / 100;
            expect(Math.abs(x - label.x) < 8 && Math.abs(y - label.y) < 8).toBe(
              false,
            );
          }
        }
      }
    },
  );

  it('keeps one image with the section described in its text', () => {
    renderWithProviders(
      <RoomScene
        {...props}
        description={`${props.description}, section A to A through the floor`}
        section="floor"
        sectionLabel="A"
      />,
    );
    expect(screen.getAllByRole('img')).toHaveLength(1);
    expect(screen.getByRole('img')).toHaveAccessibleName(/section A to A/);
  });

  it('draws no patterns without surfaces', () => {
    const { container } = renderWithProviders(<RoomScene {...props} />);
    expect(container.querySelector('pattern')).toBeNull();
    expect(container.querySelector('image')).toBeNull();
  });

  it('fills floor and walls with real-scale texture patterns', () => {
    const surface = {
      textureUrl: 'https://cdn.test/oak.jpg',
      tileWidthMm: 190,
      tileLengthMm: 1200,
      fallbackColor: '#aa0000',
    };
    const { container } = renderWithProviders(
      <RoomScene {...props} surfaces={{ floor: surface, walls: surface }} />,
    );
    const patterns = container.querySelectorAll('pattern');
    expect(patterns).toHaveLength(3);
    const ids = new Set([...patterns].map((pattern) => pattern.id));
    expect(ids.size).toBe(3);
    const floor = patterns[0];
    expect(Number(floor.getAttribute('width'))).toBeCloseTo(31.2);
    expect(Number(floor.getAttribute('height'))).toBeCloseTo(4.94);
    expect(floor.querySelector('image')).toHaveAttribute(
      'href',
      surface.textureUrl,
    );
    expect(container.querySelectorAll('polygon[fill="#aa0000"]')).toHaveLength(
      3,
    );
    expect(
      container.querySelector(`polygon[fill="url(#${floor.id})"]`),
    ).not.toBeNull();
  });

  it('fills a colour-only surface without a pattern', () => {
    const { container } = renderWithProviders(
      <RoomScene
        {...props}
        surfaces={{ walls: { fallbackColor: '#336699' } }}
      />,
    );
    expect(container.querySelector('pattern')).toBeNull();
    expect(container.querySelector('image')).toBeNull();
    expect(container.querySelectorAll('polygon[fill="#336699"]')).toHaveLength(
      2,
    );
  });

  it('keeps pattern ids unique across instances', () => {
    const surface = {
      textureUrl: 'a.jpg',
      tileWidthMm: 600,
      tileLengthMm: 600,
      fallbackColor: '#fff',
    };
    const { container } = renderWithProviders(
      <>
        <RoomScene {...props} surfaces={{ floor: surface }} />
        <RoomScene {...props} surfaces={{ floor: surface }} />
      </>,
    );
    const [first, second] = container.querySelectorAll('pattern');
    expect(first.id).not.toBe(second.id);
  });

  it('marks each opening on the visible walls with its kind and wall', () => {
    const { container } = renderWithProviders(
      <RoomScene {...props} openings={openings} wallThicknessCm={12} />,
    );
    expect(
      [...container.querySelectorAll('[data-opening]')].map((mark) => [
        mark.getAttribute('data-opening'),
        mark.getAttribute('data-wall'),
      ]),
    ).toEqual([
      ['DOOR_INTERIOR', 'A'],
      ['WINDOW', 'B'],
    ]);
  });

  it('clips what lies behind each wall to its hole', () => {
    const { container } = renderWithProviders(
      <>
        <RoomScene {...props} openings={openings} wallThicknessCm={12} />
        <RoomScene {...props} openings={openings} wallThicknessCm={12} />
      </>,
    );
    const ids = [...container.querySelectorAll('clipPath')].map(({ id }) => id);
    expect(new Set(ids).size).toBe(4);
    for (const id of ids) {
      expect(
        container.querySelector(`[clip-path="url(#${id})"]`),
      ).not.toBeNull();
    }
  });

  it('draws the skirting of the visible walls under the openings', () => {
    const { container } = renderWithProviders(
      <RoomScene {...props} openings={openings} skirting={skirting} />,
    );
    const strip = container.querySelector('[data-skirting]');
    expect(strip?.querySelectorAll('polygon')).toHaveLength(2);
    expect(strip?.nextElementSibling).toHaveAttribute('data-opening');
  });

  it('draws what stands off the wall after every recess', () => {
    const { container } = renderWithProviders(
      <RoomScene
        {...props}
        openings={[
          { ...openings[1], sill: { depthCm: 35, thicknessCm: 3 } },
          door,
        ]}
        wallThicknessCm={12}
      />,
    );
    const front = container.querySelector('[data-front]') as SVGElement;
    const marks = [...container.querySelectorAll('[data-opening]')];
    expect(marks).toHaveLength(2);
    for (const mark of marks) {
      expect(
        mark.compareDocumentPosition(front) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  });

  it('finishes the reveals with the wall surface', () => {
    const { container } = renderWithProviders(
      <RoomScene
        {...props}
        openings={openings}
        wallThicknessCm={12}
        surfaces={{
          walls: {
            textureUrl: '/brick.jpg',
            tileWidthMm: 600,
            tileLengthMm: 600,
            fallbackColor: '#445544',
          },
        }}
      />,
    );
    const pattern = container.querySelector(
      '[data-surface="rightWall"] pattern',
    );
    const fills = [
      ...container.querySelectorAll(
        '[data-opening="WINDOW"] [data-reveal] polygon[fill]',
      ),
    ].map((shape) => shape.getAttribute('fill'));
    expect(new Set(fills)).toEqual(
      new Set(['#445544', `url(#${pattern?.id})`]),
    );
  });

  it('draws nothing new for hidden walls or a missing skirting', () => {
    const plain = renderWithProviders(<RoomScene {...props} />);
    const before = markup(plain.container);
    plain.unmount();
    const { container } = renderWithProviders(
      <RoomScene
        {...props}
        openings={[openings[2]]}
        skirting={null}
        wallThicknessCm={12}
      />,
    );
    expect(markup(container)).toBe(before);
  });

  it('keeps the section line on top of the openings', () => {
    const { container } = renderWithProviders(
      <RoomScene {...props} openings={openings} section="wall" />,
    );
    const marks = container.querySelectorAll('[data-opening]');
    const cut = [...container.querySelectorAll('line')].at(-1) as SVGElement;
    expect(
      marks[marks.length - 1].compareDocumentPosition(cut) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it.each(forEachLocale)('has no axe violations in %s', async (locale) => {
    const { container } = renderWithProviders(
      <RoomScene
        {...props}
        openings={openings}
        skirting={skirting}
        wallThicknessCm={12}
      />,
      { locale },
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
