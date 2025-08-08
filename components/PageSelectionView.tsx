import React, { useState } from 'react';
import { PdfPage, PageType, PAGE_TYPES } from '../types';
import { CheckCircleIcon } from './icons';

interface PageSelectionViewProps {
    pages: PdfPage[];
    initialSelectedIndexes: Set<number>;
    fileName: string;
    onConfirm: (selectedPages: PdfPage[]) => void;
    onCancel: () => void;
}

const PageTypeBadge = ({ type }: { type: PageType }) => {
    const typeStyles: Record<PageType, string> = {
        [PAGE_TYPES.SCHEDULE]: 'bg-blue-600 text-white',
        [PAGE_TYPES.PLAN]: 'bg-green-600 text-white',
        [PAGE_TYPES.LEGEND]: 'bg-purple-600 text-white',
        [PAGE_TYPES.SPEC]: 'bg-orange-600 text-white',
        [PAGE_TYPES.DETAILS]: 'bg-gray-600 text-white',
        [PAGE_TYPES.OTHER]: 'bg-gray-400 text-white',
        [PAGE_TYPES.UNCLASSIFIED]: 'bg-red-500 text-white',
    };

    return (
        <div className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold z-10 ${typeStyles[type] || typeStyles.Other}`}>
            {type}
        </div>
    );
};


const PageSelectionView: React.FC<PageSelectionViewProps> = ({ pages, initialSelectedIndexes, fileName, onConfirm, onCancel }) => {
    const [selectedIndexes, setSelectedIndexes] = useState<Set<number>>(initialSelectedIndexes);

    const toggleSelection = (index: number) => {
        const newSelection = new Set(selectedIndexes);
        if (newSelection.has(index)) {
            newSelection.delete(index);
        } else {
            newSelection.add(index);
        }
        setSelectedIndexes(newSelection);
    };

    const handleSelectAll = () => {
        const allIndexes = new Set(pages.map((_, i) => i));
        setSelectedIndexes(allIndexes);
    };

    const handleClearAll = () => {
        setSelectedIndexes(new Set());
    };

    const handleConfirm = () => {
        const selectedPages = pages.filter((_, index) => selectedIndexes.has(index));
        onConfirm(selectedPages);
    };

    return (
        <div className="p-4 sm:p-8 w-full flex flex-col h-full sm:h-[85vh]">
            <div className="flex-shrink-0">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4">
                    <div>
                        <h2 className="text-2xl font-bold text-[var(--color-brand-dark)]">Select Pages for Analysis</h2>
                        <p className="text-gray-500 mt-1">
                            The AI has classified and pre-selected relevant pages. Review and adjust before starting.
                        </p>
                        <p className="text-sm text-gray-400 font-mono mt-1">{fileName}</p>
                    </div>
                    <div className="flex space-x-2 mt-4 sm:mt-0">
                         <button onClick={handleSelectAll} className="bg-gray-200 text-gray-800 font-semibold py-2 px-4 rounded-lg hover:bg-gray-300 transition-colors">Select All</button>
                         <button onClick={handleClearAll} className="bg-gray-200 text-gray-800 font-semibold py-2 px-4 rounded-lg hover:bg-gray-300 transition-colors">Clear All</button>
                    </div>
                </div>
            </div>

            <div className="flex-grow overflow-y-auto border border-gray-200 bg-gray-50 rounded-lg p-4 custom-scrollbar">
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-4">
                    {pages.map((page, index) => {
                        const isSelected = selectedIndexes.has(index);
                        return (
                            <div 
                                key={page.pageNumber} 
                                onClick={() => toggleSelection(index)}
                                className={`relative rounded-lg shadow-md overflow-hidden cursor-pointer border-4 transition-all duration-200 ${isSelected ? 'border-[var(--color-brand-blue)] scale-105' : 'border-transparent hover:border-gray-300'}`}
                            >
                                <PageTypeBadge type={page.pageType} />
                                <img 
                                    src={`data:image/png;base64,${page.imageBase64}`} 
                                    alt={`Page ${page.pageNumber}`}
                                    className="w-full h-auto object-contain block"
                                    loading="lazy"
                                />
                                {isSelected && (
                                    <div className="absolute top-1.5 right-1.5 bg-[var(--color-brand-blue)] text-white rounded-full">
                                        <CheckCircleIcon className="w-6 h-6" />
                                    </div>
                                )}
                                <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-60 text-white text-xs text-center py-1">
                                    Page {page.pageNumber}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="flex-shrink-0 flex justify-end items-center mt-6 space-x-4">
                <button onClick={onCancel} className="text-[var(--color-brand-blue)] font-semibold py-2 px-4 rounded-lg hover:bg-blue-50 transition-colors">
                    Cancel
                </button>
                <button 
                    onClick={handleConfirm}
                    disabled={selectedIndexes.size === 0}
                    className="bg-[var(--color-brand-orange)] text-white font-bold py-3 px-8 rounded-lg hover:opacity-90 disabled:bg-gray-300 disabled:cursor-not-allowed transition-opacity"
                >
                    Analyze {selectedIndexes.size} Page(s)
                </button>
            </div>
        </div>
    );
};

export default PageSelectionView;