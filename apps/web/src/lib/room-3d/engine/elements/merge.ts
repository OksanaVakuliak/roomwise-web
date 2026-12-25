import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  type Matrix4,
  SRGBColorSpace,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { normalShade } from '../../geometry';
import type { ElementMaterial } from '../../types';
import { WALL_PLANES, type WallPlaneId } from '../../wall-cells';
import type { Part } from './box';

export type PlacedPart = { wall: WallPlaneId; part: Part; matrix: Matrix4 };

export type WallRange = { wall: WallPlaneId; start: number; count: number };

export type MergedPart = {
  material: ElementMaterial;
  geometry: BufferGeometry;
  ranges: WallRange[];
};

function shadeGeometry(geometry: BufferGeometry) {
  const normal = geometry.getAttribute('normal');
  const colors = new Float32Array(normal.count * 3);
  const shade = new Color();
  for (let vertex = 0; vertex < normal.count; vertex++) {
    const factor = normalShade([
      normal.getX(vertex),
      normal.getY(vertex),
      normal.getZ(vertex),
    ]);
    shade.setRGB(factor, factor, factor, SRGBColorSpace);
    colors.set([shade.r, shade.g, shade.b], vertex * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
}

function mergeMaterial(
  material: ElementMaterial,
  placed: PlacedPart[],
): MergedPart {
  const ranges: WallRange[] = [];
  const geometries: BufferGeometry[] = [];
  let start = 0;
  for (const wall of Object.values(WALL_PLANES)) {
    let count = 0;
    for (const { part, matrix } of placed.filter(
      (item) => item.wall === wall,
    )) {
      part.geometry.applyMatrix4(matrix);
      shadeGeometry(part.geometry);
      geometries.push(part.geometry);
      count += part.geometry.getIndex()?.count ?? 0;
    }
    if (count > 0) ranges.push({ wall, start, count });
    start += count;
  }
  const geometry = mergeGeometries(geometries);
  for (const source of geometries) source.dispose();
  return { material, geometry, ranges };
}

export function mergeParts(placed: PlacedPart[]): MergedPart[] {
  const materials = new Set(placed.map(({ part }) => part.material));
  return [...materials].map((material) =>
    mergeMaterial(
      material,
      placed.filter(({ part }) => part.material === material),
    ),
  );
}
