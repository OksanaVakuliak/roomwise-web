import type { SceneColors } from '@/lib/room-3d/types';

export function makeSceneColors(
  overrides: Partial<SceneColors> = {},
): SceneColors {
  return {
    background: '#ffffff',
    neutral: '#cccccc',
    edge: '#222222',
    elements: {
      leaf: '#b08d67',
      frame: '#f4f2ec',
      glass: '#9fc4d4',
      skirting: '#ece8de',
    },
    ...overrides,
  };
}
