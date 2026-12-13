import type {
  CutLayerKind,
  CutLayerRole,
  HatchMaterial,
} from '@/components/ui';
import { cents, FLOOR_PRICE_CENTS } from './demo-flat';

export type DemoCutLayerId =
  | 'laminate'
  | 'underlay'
  | 'cable'
  | 'primer'
  | 'screed'
  | 'slab';

export type DemoCutLayer = {
  id: DemoCutLayerId;
  kind: CutLayerKind;
  role: CutLayerRole;
  material: HatchMaterial;
  thicknessMm: number;
  height: number;
  priceCents: number | null;
};

export const DEMO_CUT_LAYERS: readonly DemoCutLayer[] = [
  {
    id: 'laminate',
    kind: 'problem',
    role: 'layer',
    material: 'wood',
    thicknessMm: 11,
    height: 50,
    priceCents: FLOOR_PRICE_CENTS.oak,
  },
  {
    id: 'underlay',
    kind: 'new',
    role: 'layer',
    material: 'membrane',
    thicknessMm: 2,
    height: 41,
    priceCents: cents(85),
  },
  {
    id: 'cable',
    kind: 'new',
    role: 'layer',
    material: 'cable',
    thicknessMm: 3,
    height: 42,
    priceCents: cents(760),
  },
  {
    id: 'primer',
    kind: 'included',
    role: 'layer',
    material: 'glue',
    thicknessMm: 1,
    height: 39,
    priceCents: null,
  },
  {
    id: 'screed',
    kind: 'included',
    role: 'layer',
    material: 'screed',
    thicknessMm: 50,
    height: 67,
    priceCents: null,
  },
  {
    id: 'slab',
    kind: 'existing',
    role: 'layer',
    material: 'concrete',
    thicknessMm: 150,
    height: 92,
    priceCents: null,
  },
];

export const DEMO_CUT_TOTAL_MM = DEMO_CUT_LAYERS.reduce(
  (sum, layer) => sum + layer.thicknessMm,
  0,
);
