import type { CutSwitchValue } from '@/components/ui';

export const CUT_TEXT_KEYS = {
  FLOOR: {
    title: 'title',
    layers: 'layersLabel',
    shareLayers: 'shareLayersLabel',
    empty: 'empty',
    total: 'total',
    totalAtLeast: 'totalAtLeast',
  },
  WALLS: {
    title: 'titleWalls',
    layers: 'layersLabelWalls',
    shareLayers: 'shareLayersLabelWalls',
    empty: 'emptyWalls',
    total: 'totalWalls',
    totalAtLeast: 'totalAtLeastWalls',
  },
  CEILING: {
    title: 'titleCeiling',
    layers: 'layersLabelCeiling',
    shareLayers: 'shareLayersLabelCeiling',
    empty: 'emptyCeiling',
    total: 'totalCeiling',
    totalAtLeast: 'totalAtLeastCeiling',
  },
} as const satisfies Record<CutSwitchValue, Record<string, string>>;
