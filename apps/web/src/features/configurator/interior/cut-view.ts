import type { CutHint, Cuts, Remark } from '@roomwise/calc-engine';
import type {
  CutLayerKind,
  CutLayerRole,
  HatchMaterial,
} from '@/components/ui';
import type { CutLayerData } from '@/lib/engine/cuts';

type Construction = Cuts['rooms'][number]['constructions'][number];
type Layer = CutLayerData;

export type CutSurface = Construction['surface'];
export type CutLayerStatusKey = Lowercase<Layer['status']>;

export type CutLayerView = {
  key: string;
  kind: CutLayerKind;
  statusKey: CutLayerStatusKey;
  role: CutLayerRole;
  position: 'first' | 'rest';
  material: HatchMaterial;
  thickness: number;
  thicknessMm: number | null;
  thicknessKnown: boolean;
  name: string;
  host: string | null;
  price: string | null;
  revision: number | null;
};

export type CutConstructionView = {
  surface: CutSurface;
  categoryId: string;
  productId: string | null;
  areaShare: number | null;
  totalThicknessMm: number;
  thicknessKnown: boolean;
  layers: CutLayerView[];
  remarks: Remark[];
  hints: CutHint[];
};

export type CutViewOptions = {
  locale: 'uk' | 'en';
  formatPrice: (layer: CutLayerData) => string;
};

export const MIN_LAYER_HEIGHT = 28;
export const MAX_LAYER_HEIGHT = 96;
const PX_PER_MM = 0.6;

const kinds: Record<Layer['status'], CutLayerKind> = {
  INCLUDED: 'included',
  PROBLEM: 'problem',
  NEW: 'new',
  EXISTING: 'existing',
};

export function layerHeight(thicknessMm: number | null): number {
  if (thicknessMm === null) {
    return MIN_LAYER_HEIGHT;
  }
  return Math.min(
    MAX_LAYER_HEIGHT,
    Math.max(MIN_LAYER_HEIGHT, Math.round(thicknessMm * PX_PER_MM)),
  );
}

function toLayerView(
  layer: Layer,
  index: number,
  host: string | null,
  { locale, formatPrice }: CutViewOptions,
): CutLayerView {
  return {
    key: layer.key,
    kind: kinds[layer.status],
    statusKey: layer.status.toLowerCase() as CutLayerStatusKey,
    role: layer.role === 'INSERT' ? 'insert' : 'layer',
    position: index === 0 ? 'first' : 'rest',
    material: layer.hatch,
    thickness: layerHeight(layer.thicknessMm),
    thicknessMm: layer.thicknessMm,
    thicknessKnown: layer.thicknessMm !== null,
    name: layer.name[locale],
    host: layer.role === 'INSERT' ? host : null,
    price: layer.amountCents === null ? null : formatPrice(layer),
    revision: layer.revision,
  };
}

function toLayerViews(
  layers: Layer[],
  options: CutViewOptions,
): CutLayerView[] {
  return layers.map((layer, index) => {
    const host = layers
      .slice(index + 1)
      .find((candidate) => candidate.role !== 'INSERT');
    return toLayerView(
      layer,
      index,
      host ? host.name[options.locale] : null,
      options,
    );
  });
}

export function toCutConstructions(
  constructions: Cuts['rooms'][number]['constructions'],
  options: CutViewOptions,
  surface?: CutSurface,
): CutConstructionView[] {
  return constructions
    .filter(
      (construction) =>
        surface === undefined || construction.surface === surface,
    )
    .map((construction) => ({
      surface: construction.surface,
      categoryId: construction.categoryId,
      productId: construction.productId,
      areaShare: construction.areaShare,
      totalThicknessMm: construction.totalThicknessMm,
      thicknessKnown: construction.thicknessKnown,
      layers: toLayerViews(construction.layers, options),
      remarks: construction.remarks,
      hints: construction.hints,
    }));
}
