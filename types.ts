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

export interface MaterialItem {
  id: string; // Unique identifier for each item
  category: 'Equipment' | 'Material';
  item: string; // e.g., "Air Handling Unit" or "MERV-13 Filters (2\" thick)"
  designation?: string; // e.g., "AHU-1"
  brand?: string; // e.g., "Trane", "Carrier"
  modelNumber?: string; // Only for 'Equipment'
  quantity: number | 'bulk';
  unit: string;
  notes?: string;
  sourcePage: number;
  isSelected: boolean; // For export selection
  verificationStatus?: VerificationStatus;
  verificationNotes?: string;
}

export type AppState =
  | { status: 'idle' }
  | { status: 'processing'; progress: number; message: string }
  | { status: 'classifying'; pages: Omit<PdfPage, 'pageType'>[]; progress: number; message: string }
  | { status: 'page-selection'; pages: PdfPage[]; selectedPageIndexes: Set<number>; fileName: string; }
  | { status: 'results'; items: MaterialItem[]; pages: PdfPage[]; fileName: string }
  | { status: 'error'; message: string };

export interface PdfPage {
    pageNumber: number;
    imageBase64: string;
    text: string;
    pageType: PageType;
}