export type VerificationStatus = 'unverified' | 'verifying' | 'verified' | 'discrepancy';

export const PAGE_TYPES = {
  SCHEDULE: 'Schedule',
  LEGEND: 'Legend',
  PLAN: 'Plan',
  SPEC: 'Specification',
  DETAILS: 'Details',
  OTHER: 'Other',
  UNCLASSIFIED: 'Unclassified'
} as const;

export type PageType = typeof PAGE_TYPES[keyof typeof PAGE_TYPES];

// PR-1: New data contracts
export type Evidence = {
  page: number;
  kind: 'schedule_row' | 'cell' | 'label' | 'note' | 'symbol';
  bbox?: [number, number, number, number];
  snippet?: string;
};

export interface Item {
  id: string;
  categoria: string;
  descricao: string;
  tag?: string;
  tonelagem?: number;
  marca_especificada?: string;
  item?: string;
  designation?: string;
  quantidade: number | string;
  unidade: string;
  origem: Evidence[];
  confianca?: number;
  flags?: string[];
  assumptions?: string[];
  notes?: string;
  sourcePage: number;
  isSelected: boolean;
  verificationStatus: VerificationStatus;
  verificationNotes?: string;
}

export type Scorecard = {
  precision: number;
  recall: number;
  f1: number;
  crit_recall: number;
  critics_conf_mean: number;
  alerts: string[];
};

export type AppState =
  | { status: 'idle' }
  | { status: 'processing'; progress: number; message: string }
  | { status: 'classifying'; pages: Omit<PdfPage, 'pageType'>[]; progress: number; message: string }
  | { status: 'page-selection'; pages: PdfPage[]; selectedPageIndexes: Set<number>; fileName: string; }
  | { status: 'results'; items: Item[]; pages: PdfPage[]; fileName: string }
  | { status: 'error'; message: string };

export interface PdfPage {
    pageNumber: number;
    imageBase64: string;
    text: string;
    pageType: PageType;
}
