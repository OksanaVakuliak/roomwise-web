import type { CutSwitchValue } from '@/components/ui';

export const CUT_TEXT_KEYS = {
  FLOOR: {
    title: 'title',
    layers: 'layersLabel',
    shareLayers: 'shareLayersLabel',
    empty: 'empty',
  },
  WALLS: {
    title: 'titleWalls',
    layers: 'layersLabelWalls',
    shareLayers: 'shareLayersLabelWalls',
    empty: 'emptyWalls',
  },
  CEILING: {
    title: 'titleCeiling',
    layers: 'layersLabelCeiling',
    shareLayers: 'shareLayersLabelCeiling',
    empty: 'emptyCeiling',
  },
} as const satisfies Record<CutSwitchValue, Record<string, string>>;
