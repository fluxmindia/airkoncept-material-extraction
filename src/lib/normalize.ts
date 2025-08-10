import { Item } from '../../types';

const unitMap: { [key: string]: string } = {
    'ft': 'ln ft',
    'feet': 'ln ft',
    'linear feet': 'ln ft',
    'pcs': 'un',
    'piece': 'un',
    'each': 'un',
    'ea': 'un',
};

const brandMap: { [key: string]: string } = {
    'carrier': 'Carrier',
    'trane': 'Trane',
    'lennox': 'Lennox',
    'goodman': 'Goodman',
    'rheem': 'Rheem',
    'york': 'York',
};

export function normalizeItems(items: Item[]): Item[] {
  return items.map(item => {
    // Normalize units
    const unitLower = item.unidade.toLowerCase();
    if (unitMap[unitLower]) {
      item.unidade = unitMap[unitLower];
    }

    // Normalize brand names
    if (item.marca_especificada) {
        const brandLower = item.marca_especificada.toLowerCase().trim();
        if (brandMap[brandLower]) {
            item.marca_especificada = brandMap[brandLower];
        }
    }

    // Normalize tags (e.g., AHU-01 -> AHU-1)
    if (item.tag) {
        item.tag = item.tag.toUpperCase().replace(/-0+([1-9])/, '-$1');
    }
    if (item.designation) {
        item.designation = item.designation.toUpperCase().replace(/-0+([1-9])/, '-$1');
    }

    // Coerce tonnage to number
    if (typeof item.tonelagem === 'string') {
        const tonnageAsString = item.tonelagem as any;
        const parsed = parseFloat(tonnageAsString.replace(/[^0-9.]/g, ''));
        if (!isNaN(parsed)) {
            item.tonelagem = parsed;
        }
    }
    
    return item;
  });
}
