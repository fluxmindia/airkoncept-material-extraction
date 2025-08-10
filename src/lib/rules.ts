import { Item, PdfPage } from '../../types';
import { v4 as uuidv4 } from 'uuid';

function estimateFlexFromTerminals(items: Item[]): Item[] {
    const terminals = items.filter(i => ['diffuser', 'return', 'exhaust'].includes(i.categoria));
    if (terminals.length === 0) return items;

    const totalFlex = terminals.reduce((sum, term) => {
        // Simple estimation: 12 ft per terminal
        // A more advanced version would look at "Typ. of N" in callouts
        const qty = typeof term.quantidade === 'number' ? term.quantidade : 1;
        return sum + (qty * 12);
    }, 0);

    if (totalFlex > 0) {
        const flexDuctItem: Item = {
            id: uuidv4(),
            categoria: 'duct_flex',
            descricao: 'Flexible Air Duct, UL-181, R-6 (Estimated)',
            quantidade: totalFlex,
            unidade: 'ln ft',
            origem: [{ page: 0, kind: 'note', snippet: 'Estimated from terminal count' }],
            assumptions: [`Estimated 12 ln ft per terminal (range 8–14 ft).`],
            flags: [],
            sourcePage: 0, // Indicates a generated item
            isSelected: true,
            verificationStatus: 'unverified',
        };
        return [...items, flexDuctItem];
    }
    return items;
}


export function ruleCheck(items: Item[], pages: PdfPage[]): { items2: Item[]; alerts: string[] } {
  let processedItems = [...items];
  const alerts: string[] = [];

  // --- Rule-based Generation ---
  const ahus = items.filter(i => i.tag?.startsWith('AHU'));
  const cus = items.filter(i => i.tag?.startsWith('CU'));

  // Generate 1 filter per AHU if not present
  ahus.forEach(ahu => {
      const hasFilter = items.some(i => i.categoria === 'filter_2in_MERV13' && i.origem.some(o => o.snippet?.includes(ahu.tag!)));
      if (!hasFilter) {
          processedItems.push({
              id: uuidv4(),
              categoria: 'filter_2in_MERV13',
              descricao: 'Filter 2" MERV-13 for ' + ahu.tag,
              quantidade: 1,
              unidade: 'un',
              origem: [{ page: ahu.sourcePage, kind: 'note', snippet: `Rule-generated for ${ahu.tag}` }],
              assumptions: ['1 filter 2" MERV-13 per AHU rule'],
              sourcePage: ahu.sourcePage,
              isSelected: true,
              verificationStatus: 'unverified',
          });
      }
  });

  // Generate 1 pad per CU if not present
  cus.forEach(cu => {
      const hasPad = items.some(i => i.categoria === 'pad_4in' && i.origem.some(o => o.snippet?.includes(cu.tag!)));
      if (!hasPad) {
          processedItems.push({
              id: uuidv4(),
              categoria: 'pad_4in',
              descricao: 'Vibration Pad 4" for ' + cu.tag,
              quantidade: 1,
              unidade: 'un',
              origem: [{ page: cu.sourcePage, kind: 'note', snippet: `Rule-generated for ${cu.tag}` }],
              assumptions: ['1 pad 4" per CU rule'],
              sourcePage: cu.sourcePage,
              isSelected: true,
              verificationStatus: 'unverified',
          });
      }
  });
  
  // Estimate flex duct from terminals
  processedItems = estimateFlexFromTerminals(processedItems);

  // --- Critical Rule Checks ---
  const scheduleEquipment = items.filter(i => i.origem.some(o => o.kind === 'schedule_row'));
  if (scheduleEquipment.length > 0) {
      const reconciledCount = scheduleEquipment.filter(i => i.verificationStatus === 'verified').length;
      if (reconciledCount < scheduleEquipment.length) {
          const missing = scheduleEquipment.filter(i => i.verificationStatus !== 'verified').map(i => i.tag).join(', ');
          alerts.push(`Critical: Not all schedule equipment is reconciled. Missing: ${missing}`);
      }
  }

  processedItems.forEach(item => {
      if (item.categoria === 'duct_flex') {
          const desc = item.descricao.toLowerCase();
          if (!desc.includes('ul-181')) item.flags = [...(item.flags || []), 'regulatory_risk_no_ul181'];
          if (!desc.includes('r-6')) item.flags = [...(item.flags || []), 'regulatory_risk_no_r6'];
          // This is a simplified check. A real implementation would need to check length per run.
          if (typeof item.quantidade === 'number' && item.quantidade > 140) { // e.g. > 10 runs of 14ft
            item.flags = [...(item.flags || []), 'regulatory_risk_long_runs'];
            alerts.push(`High: Flex duct total is high, check for runs > 14ft.`);
          }
      }
  });

  // --- High/Medium/Low Checks ---
  const hasSheetDuct = items.some(i => i.categoria === 'duct_sheet');
  const hasDuctboard = items.some(i => i.categoria === 'ductboard');
  if (!hasSheetDuct && !hasDuctboard) {
      alerts.push("High: No sheet metal or ductboard detected. This may be an omission.");
  }

  return { items2: processedItems, alerts: alerts };
}
