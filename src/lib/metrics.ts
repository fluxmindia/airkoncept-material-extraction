import { Item, Scorecard } from '../../types';

export function computeScorecard(items: Item[], alerts: string[]): Scorecard {
  const criticalFlags = ['critico', 'regulatory_risk', 'schedule_recall'];
  
  const criticalItems = items.filter(item => 
    item.flags?.some(flag => criticalFlags.includes(flag)) ||
    item.origem.some(o => o.kind === 'schedule_row') // All schedule items are critical
  );

  const verifiedCriticalItems = criticalItems.filter(item => item.verificationStatus === 'verified');

  // Critical Recall: (# of verified critical items) / (total # of critical items)
  const crit_recall = criticalItems.length > 0 
    ? verifiedCriticalItems.length / criticalItems.length 
    : 1.0; // If no critical items, recall is 100%

  // Critics Confidence Mean: Average confidence score of verified critical items
  const critics_conf_mean = verifiedCriticalItems.length > 0
    ? verifiedCriticalItems.reduce((sum, item) => sum + (item.confianca || 0), 0) / verifiedCriticalItems.length
    : 1.0; // If no verified critical items, confidence is 100%

  // Placeholders for Precision, Recall, F1
  const precision = 0; // TODO: Implement precision calculation
  const recall = 0;    // TODO: Implement recall calculation
  const f1 = 0;        // TODO: Implement F1 score calculation

  return {
    precision,
    recall,
    f1,
    crit_recall,
    critics_conf_mean,
    alerts,
  };
}
