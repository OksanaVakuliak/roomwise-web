import type { RuleLevel } from '@roomwise/calc-engine';
import {
  FINISH_LEVELS,
  isMaterialLevel,
  type RuleTemplate,
} from '@/features/admin/pricing/templates';

export function defaultTemplate(level: RuleLevel): RuleTemplate {
  if (isMaterialLevel(level)) {
    return {
      kind: 'material',
      measure: 'floorArea',
      waste: true,
      addons: [],
      labor: null,
    };
  }
  return {
    kind: 'composite',
    terms: [
      {
        measure: level === 'OBJECT' ? 'roomsFloorArea' : 'surfaceArea',
        coefficients: [],
        factor: null,
        finishLevels: [...FINISH_LEVELS],
        flag: null,
      },
    ],
  };
}
