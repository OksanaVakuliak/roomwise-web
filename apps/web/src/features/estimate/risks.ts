import type { Cuts } from '@roomwise/calc-engine';
import type { EstimateRisk } from './model';

export function estimateRisks(
  cuts: Cuts | null,
  locale: 'uk' | 'en',
): EstimateRisk[] {
  const risks: EstimateRisk[] = [];
  for (const room of cuts?.rooms ?? []) {
    for (const construction of room.constructions) {
      for (const remark of construction.remarks) {
        if (remark.severity !== 'PROBLEM') {
          continue;
        }
        remark.messages.forEach((message, index) => {
          risks.push({
            roomClientId: room.roomClientId,
            number: remark.number,
            ruleId: remark.ruleIds[index] ?? remark.ruleIds[0] ?? '',
            title: message[locale].title,
          });
        });
      }
    }
  }
  return risks;
}
