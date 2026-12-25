import type {
  OpeningKind,
  PlacedOpening,
  RoomLayout,
  Wall,
} from '@roomwise/calc-engine';
import {
  type BufferGeometry,
  Group,
  Mesh,
  type MeshBasicMaterial,
} from 'three';
import {
  type PlaneId,
  type PlaneSpec,
  type RoomSize,
  roomPlane,
} from '../../geometry';
import type { ElementMaterial, SceneColors } from '../../types';
import { WALL_PLANES, type WallPlaneId } from '../../wall-cells';
import { planeMatrix } from '../placement';
import { arch } from './arch';
import { balconyBlock } from './balcony';
import type { OpeningFrame, Part, Rect } from './box';
import { casing } from './casing';
import { entranceDoor, interiorDoor, slidingDoor } from './door';
import { createElementMaterial } from './materials';
import { mergeParts, type PlacedPart, type WallRange } from './merge';
import { sill } from './sill';
import { type SkirtingLevel, skirtingRun } from './skirting';
import { casementWindow } from './window';

export type ElementMesh = {
  material: ElementMaterial;
  mesh: Mesh<BufferGeometry, MeshBasicMaterial[]>;
  ranges: WallRange[];
};

export type RoomElementsMesh = {
  group: Group;
  meshes: ElementMesh[];
  visibleWalls: string;
};

type Builder = (opening: PlacedOpening, frame: OpeningFrame) => Part[];

const BUILDERS: Record<OpeningKind, Builder> = {
  DOOR_INTERIOR: interiorDoor,
  DOOR_ENTRANCE: entranceDoor,
  DOOR_SLIDING: slidingDoor,
  WINDOW: casementWindow,
  BALCONY_BLOCK: balconyBlock,
  ARCH: arch,
};

function wallRect({ widthM, heightM }: PlaneSpec): Rect {
  return {
    x0: -widthM / 2,
    x1: widthM / 2,
    y0: -heightM / 2,
    y1: heightM / 2,
  };
}

function onWall(
  name: Wall,
  room: RoomSize,
  build: (area: Rect) => Part[],
): PlacedPart[] {
  const wall = WALL_PLANES[name];
  const spec = roomPlane(wall, room);
  const matrix = planeMatrix(spec);
  return build(wallRect(spec)).map((part) => ({ wall, part, matrix }));
}

function openingParts(
  opening: PlacedOpening,
  area: Rect,
  thicknessM: number,
): Part[] {
  const x0 = area.x0 + opening.offsetMm / 1000;
  const y0 = area.y0 + opening.bottomMm / 1000;
  const frame = {
    x0,
    x1: x0 + opening.widthMm / 1000,
    y0,
    y1: y0 + opening.heightMm / 1000,
    thicknessM,
  };
  return [
    BUILDERS[opening.kind](opening, frame),
    casing(opening, frame, area),
    sill(opening, frame, area),
  ].flat();
}

function skirtingParts(
  { openings, skirting }: RoomLayout,
  room: RoomSize,
): PlacedPart[] {
  const levels: SkirtingLevel[] = ['floor', 'ceiling'];
  return levels.flatMap((level) => {
    const trim = skirting[level];
    if (!trim) return [];
    return trim.runs.flatMap((run) =>
      onWall(run.wall, room, (area) =>
        skirtingRun(run, trim, level, openings, area),
      ),
    );
  });
}

function wallsKey(walls: readonly PlaneId[]): string {
  return Object.values(WALL_PLANES)
    .filter((wall) => walls.includes(wall))
    .join();
}

function showWalls(
  { mesh, ranges }: ElementMesh,
  visible: (wall: WallPlaneId) => boolean,
) {
  const groups: { start: number; count: number }[] = [];
  for (const { wall, start, count } of ranges) {
    if (!visible(wall)) continue;
    const last = groups.at(-1);
    if (last && last.start + last.count === start) last.count += count;
    else groups.push({ start, count });
  }
  mesh.geometry.clearGroups();
  for (const { start, count } of groups) {
    mesh.geometry.addGroup(start, count, 0);
  }
  mesh.visible = groups.length > 0;
}

export function createRoomElements(
  layout: RoomLayout,
  room: RoomSize,
  colors: SceneColors,
): RoomElementsMesh {
  const thicknessM = layout.wallThicknessMm / 1000;
  const placed = [
    ...layout.openings.flatMap((opening) =>
      onWall(opening.wall, room, (area) =>
        openingParts(opening, area, thicknessM),
      ),
    ),
    ...skirtingParts(layout, room),
  ];
  const group = new Group();
  const meshes = mergeParts(placed).map(({ material, geometry, ranges }) => {
    const mesh = new Mesh(geometry, [createElementMaterial(material, colors)]);
    mesh.name = `elements-${material}`;
    const entry = { material, mesh, ranges };
    showWalls(entry, () => true);
    group.add(mesh);
    return entry;
  });
  return {
    group,
    meshes,
    visibleWalls: wallsKey(Object.values(WALL_PLANES)),
  };
}

export function setRoomElementsVisible(
  elements: RoomElementsMesh,
  visible: PlaneId[],
) {
  const key = wallsKey(visible);
  if (key === elements.visibleWalls) return;
  elements.visibleWalls = key;
  for (const entry of elements.meshes) {
    showWalls(entry, (wall) => visible.includes(wall));
  }
}

export function setRoomElementsColors(
  { meshes }: RoomElementsMesh,
  colors: SceneColors,
) {
  for (const { material, mesh } of meshes) {
    mesh.material[0].color.set(colors.elements[material]);
  }
}

export function disposeRoomElements({ group, meshes }: RoomElementsMesh) {
  for (const { mesh } of meshes) {
    mesh.geometry.dispose();
    for (const material of mesh.material) material.dispose();
  }
  group.clear();
}
