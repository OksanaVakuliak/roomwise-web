export type PlanFloor = 'wood' | 'tile' | 'paint';

export type PlanRoom = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  floor: PlanFloor;
  plateWidth?: number;
  labelX?: number;
  labelY?: number;
};

export type PlanWall = readonly [number, number, number, number];

export type PlanOpening = {
  kind: 'door' | 'window';
  axis: 'h' | 'v';
  at: number;
  from: number;
  width: number;
  hinge?: 'a' | 'b';
  swing?: 1 | -1;
};

export type PlanView = {
  scale: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
  detail?: number;
};

export type PlanLayout = {
  width: number;
  height: number;
  view: PlanView;
  rooms: readonly PlanRoom[];
  walls: readonly PlanWall[];
  openings: readonly PlanOpening[];
};
