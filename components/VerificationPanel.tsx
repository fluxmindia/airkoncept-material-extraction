
import React from 'react';
import { PdfPage, Item } from '../types';

interface VerificationPanelProps {
  page: PdfPage | null;
  item: Item | null;
  highlights?: { bbox: [number, number, number, number]; label?: string }[];
}

const VerificationPanel: React.FC<VerificationPanelProps> = ({ page, item, highlights }) => {
  if (!page) {
    return (
      <div className="h-full flex flex-col items-center justify-center bg-gray-50 rounded-lg border-2 border-dashed border-gray-300 p-8 text-center">
        <div className="w-16 h-16 text-gray-400 mb-4">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
          </svg>
        </div>
        <h3 className="text-lg font-semibold text-[var(--color-brand-dark)]">Verification Panel</h3>
        <p className="text-gray-500 mt-1">Click a row in the table to see its source document page here.</p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-white border border-gray-200 rounded-lg overflow-hidden shadow-sm">
      <div className="p-3 bg-gray-50 border-b border-gray-200">
        <h3 className="font-semibold text-[var(--color-brand-dark)]">Source Document: Page {page.pageNumber}</h3>
        {item && (
          <div className="text-xs text-gray-500 mt-1">
            {item.assumptions && item.assumptions.length > 0 && (
              <p>Assumptions: {item.assumptions.join(', ')}</p>
            )}
            {item.flags && item.flags.length > 0 && (
              <p>Flags: {item.flags.join(', ')}</p>
            )}
          </div>
        )}
      </div>
      <div className="flex-grow p-2 bg-gray-200 overflow-auto custom-scrollbar relative">
        <img
          src={`data:image/png;base64,${page.imageBase64}`}
          alt={`PDF Page ${page.pageNumber}`}
          className="w-full h-auto object-contain rounded shadow-md"
        />
        {highlights && (
          <svg className="absolute top-0 left-0 w-full h-full" style={{ pointerEvents: 'none' }}>
            {highlights.map((h, i) => (
              <rect
                key={i}
                x={h.bbox[0]}
                y={h.bbox[1]}
                width={h.bbox[2]}
                height={h.bbox[3]}
                className="fill-yellow-400/40 stroke-yellow-600 stroke-2"
              />
            ))}
          </svg>
        )}
      </div>
    </div>
  );
};

export default VerificationPanel;
