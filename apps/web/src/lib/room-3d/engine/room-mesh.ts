import type { RoomLayout } from '@roomwise/calc-engine';
import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  EdgesGeometry,
  FrontSide,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
} from 'three';
import {
  type PlaneId,
  type PlaneSpec,
  planeIds,
  planeShading,
  type RoomSize,
  roomPlanes,
  textureRepeat,
} from '../geometry';
import type {
  SceneColors,
  SceneMaterial,
  SurfaceKey,
  TextureStep,
} from '../types';
import { WALL_PLANES, wallCells } from '../wall-cells';
import { planeEuler } from './placement';
import { createWallEdgesGeometry, createWallGeometry } from './wall-geometry';

const TEXTURE_TINT = '#ffffff';
const EDGE_OPACITY_OVER_MATERIAL = 0.35;

type PlaneEntry = {
  surface: SurfaceKey;
  neutral: boolean;
  texture: Texture | null;
  step: TextureStep | null;
  mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  edges: LineSegments<BufferGeometry, LineBasicMaterial>;
};

export type RoomOpenings = Pick<RoomLayout, 'openings' | 'wallThicknessMm'>;

export type RoomMesh = {
  group: Group;
  planes: Record<PlaneId, PlaneEntry>;
};

function placePlane({ mesh, edges }: PlaneEntry, spec: PlaneSpec) {
  for (const object of [mesh, edges]) {
    object.position.set(...spec.position);
    object.rotation.copy(planeEuler(spec.id));
  }
}

function createPlaneGeometry(spec: PlaneSpec): PlaneGeometry {
  const { xs, ys, factors } = planeShading(spec);
  const stops = xs.length;
  const geometry = new PlaneGeometry(
    spec.widthM,
    spec.heightM,
    stops - 1,
    stops - 1,
  );
  const shade = new Color();
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const colors = new Float32Array(position.count * 3);
  for (let row = 0; row < stops; row++) {
    const yIndex = stops - 1 - row;
    for (let column = 0; column < stops; column++) {
      const vertex = row * stops + column;
      const x = xs[column];
      const y = ys[yIndex];
      const factor = factors[yIndex * stops + column];
      position.setXY(vertex, x, y);
      uv.setXY(
        vertex,
        (x + spec.widthM / 2) / spec.widthM,
        (y + spec.heightM / 2) / spec.heightM,
      );
      shade.setRGB(factor, factor, factor, SRGBColorSpace);
      colors.set([shade.r, shade.g, shade.b], vertex * 3);
    }
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}

function createEdgesGeometry(spec: PlaneSpec): EdgesGeometry {
  const outline = new PlaneGeometry(spec.widthM, spec.heightM);
  const edges = new EdgesGeometry(outline);
  outline.dispose();
  return edges;
}

function createGeometries(spec: PlaneSpec, layout: RoomOpenings | null) {
  const openings =
    layout?.openings.filter(({ wall }) => WALL_PLANES[wall] === spec.id) ?? [];
  if (!layout || openings.length === 0) {
    return {
      surface: createPlaneGeometry(spec),
      outline: createEdgesGeometry(spec),
    };
  }
  const cells = wallCells({
    lengthMm: Math.round(spec.widthM * 1000),
    heightMm: Math.round(spec.heightM * 1000),
    openings,
    wallThicknessMm: layout.wallThicknessMm,
  });
  return {
    surface: createWallGeometry(spec, cells),
    outline: createWallEdgesGeometry(cells),
  };
}

function edgeOpacity(neutral: boolean): number {
  return neutral ? 1 : EDGE_OPACITY_OVER_MATERIAL;
}

function setNeutral(entry: PlaneEntry, neutral: boolean) {
  entry.neutral = neutral;
  entry.edges.material.opacity = edgeOpacity(neutral);
}

function createPlane(
  spec: PlaneSpec,
  colors: SceneColors,
  openings: RoomOpenings | null,
): PlaneEntry {
  const { surface, outline } = createGeometries(spec, openings);
  const mesh = new Mesh(
    surface,
    new MeshBasicMaterial({
      color: colors.neutral,
      vertexColors: true,
      side: FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    }),
  );
  const edges = new LineSegments(
    outline,
    new LineBasicMaterial({
      color: colors.edge,
      transparent: true,
      opacity: edgeOpacity(true),
    }),
  );
  mesh.name = spec.id;
  edges.name = `${spec.id}-edges`;
  const entry = {
    surface: spec.surface,
    neutral: true,
    texture: null,
    step: null,
    mesh,
    edges,
  };
  placePlane(entry, spec);
  return entry;
}

export function createRoomMesh(
  room: RoomSize,
  colors: SceneColors,
  openings: RoomOpenings | null = null,
): RoomMesh {
  const group = new Group();
  const planes = {} as Record<PlaneId, PlaneEntry>;
  for (const spec of roomPlanes(room)) {
    const entry = createPlane(spec, colors, openings);
    planes[spec.id] = entry;
    group.add(entry.mesh, entry.edges);
  }
  return { group, planes };
}

export function rebuildRoomMesh(
  roomMesh: RoomMesh,
  room: RoomSize,
  openings: RoomOpenings | null = null,
) {
  for (const spec of roomPlanes(room)) {
    const entry = roomMesh.planes[spec.id];
    entry.mesh.geometry.dispose();
    entry.edges.geometry.dispose();
    const { surface, outline } = createGeometries(spec, openings);
    entry.mesh.geometry = surface;
    entry.edges.geometry = outline;
    placePlane(entry, spec);
    if (entry.texture && entry.step) {
      entry.texture.repeat.set(...textureRepeat(spec.id, room, entry.step));
    }
  }
}

function clearTexture(entry: PlaneEntry) {
  entry.texture?.dispose();
  entry.texture = null;
  entry.step = null;
  if (entry.mesh.material.map) {
    entry.mesh.material.map = null;
    entry.mesh.material.needsUpdate = true;
  }
}

function surfaceEntries(roomMesh: RoomMesh, surface: SurfaceKey) {
  return planeIds
    .map((id) => ({ id, entry: roomMesh.planes[id] }))
    .filter(({ entry }) => entry.surface === surface);
}

function isNeutral(material: SceneMaterial): boolean {
  return material.kind === 'neutral' || !material.color;
}

export function setRoomMeshSurface(
  roomMesh: RoomMesh,
  surface: SurfaceKey,
  material: SceneMaterial,
  colors: SceneColors,
) {
  const neutral = isNeutral(material);
  const color = material.kind === 'neutral' ? null : material.color;
  for (const { entry } of surfaceEntries(roomMesh, surface)) {
    clearTexture(entry);
    setNeutral(entry, neutral);
    entry.mesh.material.color.set(color || colors.neutral);
  }
}

export function setRoomMeshTexture(
  roomMesh: RoomMesh,
  surface: SurfaceKey,
  texture: Texture,
  step: TextureStep,
  room: RoomSize,
) {
  for (const { id, entry } of surfaceEntries(roomMesh, surface)) {
    entry.texture?.dispose();
    const clone = texture.clone();
    clone.repeat.set(...textureRepeat(id, room, step));
    entry.texture = clone;
    entry.step = step;
    setNeutral(entry, false);
    entry.mesh.material.map = clone;
    entry.mesh.material.color.set(TEXTURE_TINT);
    entry.mesh.material.needsUpdate = true;
  }
}

export function setRoomMeshColors(roomMesh: RoomMesh, colors: SceneColors) {
  for (const id of planeIds) {
    const { mesh, edges, neutral } = roomMesh.planes[id];
    if (neutral) mesh.material.color.set(colors.neutral);
    edges.material.color.set(colors.edge);
  }
}

export function setRoomMeshVisible(roomMesh: RoomMesh, visible: PlaneId[]) {
  for (const id of planeIds) {
    const { mesh, edges } = roomMesh.planes[id];
    mesh.visible = visible.includes(id);
    edges.visible = mesh.visible;
  }
}

export function disposeRoomMesh(roomMesh: RoomMesh) {
  for (const id of planeIds) {
    const entry = roomMesh.planes[id];
    const { mesh, edges } = entry;
    clearTexture(entry);
    mesh.geometry.dispose();
    mesh.material.dispose();
    edges.geometry.dispose();
    edges.material.dispose();
  }
  roomMesh.group.clear();
}
