import type { Cuts } from '@roomwise/calc-engine';
import type { EstimateRisk } from './model';

export function estimateRisks(
  cuts: Cuts | null,
  locale: 'uk' | 'en',
): EstimateRisk[] {
  const risks: EstimateRisk[] = [];
  const seen = new Set<string>();
  for (const room of cuts?.rooms ?? []) {
    for (const construction of room.constructions) {
      for (const remark of construction.remarks) {
        if (remark.severity !== 'PROBLEM') {
          continue;
        }
        remark.messages.forEach((message, index) => {
          const ruleId = remark.ruleIds[index] ?? remark.ruleIds[0] ?? '';
          const key = `${room.roomClientId}:${ruleId}`;
          if (seen.has(key)) {
            return;
          }
          seen.add(key);
          risks.push({
            roomClientId: room.roomClientId,
            number: remark.number,
            ruleId,
            title: message[locale].title,
          });
        });
      }
    }
  }
  return risks;
}
