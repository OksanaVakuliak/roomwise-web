import { describe, expect, it } from 'vitest';
import { DEMO_FLAT_PLAN } from '../demo-flat';
import { buildPlanGeometry } from './plan-geometry';

describe('buildPlanGeometry', () => {
  const geometry = buildPlanGeometry(DEMO_FLAT_PLAN);

  it('places rooms on the drawing scale', () => {
    const living = geometry.rooms.find((room) => room.id === 'living');
    expect(living).toMatchObject({ x: 44, y: 40, width: 216, height: 168 });
    const bath = geometry.rooms.find((room) => room.id === 'bath');
    expect(bath?.centerX).toBe(44 + 8.3 * 40);
  });

  it('leaves gaps in the outer wall for the entrance and the windows', () => {
    const outer = geometry.walls.filter((wall) => wall.exterior);
    expect(outer).toHaveLength(4);
  });

  it('splits inner walls at door openings', () => {
    const inner = geometry.walls.filter((wall) => !wall.exterior);
    expect(inner).toHaveLength(8);
  });

  it('draws every door and window', () => {
    expect(geometry.doors).toHaveLength(5);
    expect(geometry.windows).toHaveLength(3);
  });

  it('labels the overall dimension lines', () => {
    expect(geometry.dimensions.topLine).toBe('M44 22H428');
    expect(geometry.dimensions.leftLine).toBe('M22 40V328');
  });
});
