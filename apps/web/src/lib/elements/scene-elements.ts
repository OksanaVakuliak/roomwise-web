import type { RoomLayout } from '@roomwise/calc-engine';
import type { RoomSceneProps } from '@/components/ui';

export type SceneElements = Required<
  Pick<RoomSceneProps, 'openings' | 'skirting' | 'wallThicknessCm'>
>;

const toCm = (millimetres: number) => millimetres / 10;

export function sceneElements(layout: RoomLayout): SceneElements {
  const { floor } = layout.skirting;
  return {
    wallThicknessCm: toCm(layout.wallThicknessMm),
    openings: layout.openings.map((opening) => ({
      id: opening.clientId,
      wall: opening.wall,
      kind: opening.kind,
      offsetCm: toCm(opening.offsetMm),
      bottomCm: toCm(opening.bottomMm),
      widthCm: toCm(opening.widthMm),
      heightCm: toCm(opening.heightMm),
      sill: opening.sill && {
        depthCm: toCm(opening.sill.depthMm),
        thicknessCm: toCm(opening.sill.thicknessMm),
      },
    })),
    skirting: floor && {
      heightCm: toCm(floor.heightMm),
      runs: floor.runs.map(({ wall, fromMm, toMm }) => ({
        wall,
        fromCm: toCm(fromMm),
        toCm: toCm(toMm),
      })),
    },
  };
}
