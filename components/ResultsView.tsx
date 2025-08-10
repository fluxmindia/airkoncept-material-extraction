import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Item, PdfPage, VerificationStatus, Scorecard } from '../types';
import { generateExcel } from '../services/excelService';
import { generatePdf } from '../services/pdfExportService';
import { verifyEquipmentData, verifyMaterialData } from '../services/geminiService';
import { DownloadIcon, RestartIcon, AlertTriangleIcon, ShieldCheckIcon, CircleIcon, DocumentTextIcon, PencilIcon, CheckIcon, XMarkIcon } from './icons';
import VerificationPanel from './VerificationPanel';

interface ResultsViewProps {
  items: Item[];
  pages: PdfPage[];
  fileName: string;
  scorecard: Scorecard;
  onReset: () => void;
}

const FormattedVerificationNote = ({ notes }: { notes: string }) => {
  // Split the notes string by the 'FIELD' keyword, filtering out any empty results
  const parts = notes.split('FIELD ').filter(p => p.trim());

  if (parts.length === 0) {
    return <p>{notes}</p>; // Fallback for plain text notes
  }

  return (
    <div className="space-y-2">
      {parts.map((part, index) => {
        // For each part, find the field name, status, and details
        const details = part.split('|').map(s => s.trim());
        const fieldLine = details.shift() || '';
        const [fieldName, ...statusParts] = fieldLine.split(':');
        const status = statusParts.join(':').trim();

        // Determine color based on status
        let statusColor = 'text-gray-300';
        if (status.includes('MATCH')) statusColor = 'text-green-400 font-bold';
        else if (status.includes('MISMATCH')) statusColor = 'text-orange-400 font-bold';
        else if (status.includes('ABSENT_ON_DOC')) statusColor = 'text-blue-400 font-semibold';

        return (
          <div key={index}>
            <div className="font-semibold capitalize text-white">
              {fieldName}: <span className={statusColor}>{status}</span>
            </div>
            {details.map((detail, dIndex) => {
              if (!detail.trim()) return null;
              // Further split detail into key/value if possible
              const [key, ...valueParts] = detail.split('=');
              const value = valueParts.join('=').replace(/"/g, ''); // Remove quotes
              
              return (
                <div key={dIndex} className="text-xs text-gray-400 pl-2 flex">
                  <span className="font-medium uppercase mr-2">{key}:</span>
                  <span className="truncate flex-1" title={value}>{value || '-'}</span>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};


const StatusIcon = ({ status, notes }: { status: VerificationStatus, notes?: string }) => {
    const iconMap: Record<VerificationStatus, React.ReactNode> = {
        unverified: <span title="Unverified"><CircleIcon className="w-4 h-4 text-gray-400" /></span>,
        verifying: <div className="w-4 h-4 animate-spin rounded-full border-2 border-[var(--color-brand-blue)] border-t-transparent" title="Verifying..."></div>,
        verified: <span title="Verified"><ShieldCheckIcon className="w-5 h-5 text-green-500" /></span>,
        discrepancy: <span title="Discrepancy found"><AlertTriangleIcon className="w-5 h-5 text-[#E76D2D]" /></span>,
    };

    return (
        <div className="relative flex justify-center group">
            {iconMap[status]}
            {notes && (
                <div className="absolute left-full z-50 ml-3 top-1/2 -translate-y-1/2 w-72 p-3 bg-[var(--color-brand-dark)] text-white text-xs rounded-lg shadow-2xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none text-left leading-relaxed">
                    <div className="absolute top-1/2 -translate-y-1/2 right-full w-0 h-0 border-y-8 border-y-transparent border-r-8 border-r-[var(--color-brand-dark)]"></div>
                    <p className="font-bold border-b border-gray-600 pb-1.5 mb-2">Validation Note:</p>
                    <FormattedVerificationNote notes={notes} />
                </div>
            )}
        </div>
    );
};

const ResultsView: React.FC<ResultsViewProps> = ({ items, pages, fileName, scorecard, onReset }) => {
  const [localItems, setLocalItems] = useState<Item[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<Item>>({});

  const [isVerifying, setIsVerifying] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [filters, setFilters] = useState({
    text: '',
    category: 'all',
    sourcePage: 'all',
    verificationStatus: 'all',
  });

  useEffect(() => {
    setLocalItems(items.map(e => ({ ...e, verificationStatus: 'unverified' })));
  }, [items]);
  
  const handleFilterChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFilters(prev => ({ ...prev, [name]: value }));
  };

  const filteredItems = useMemo(() => {
    return localItems.filter(item => {
      const searchText = filters.text.toLowerCase();
      if (filters.text && !`${item.item} ${item.designation ?? ''} ${item.marca_especificada ?? ''} ${item.notes ?? ''}`.toLowerCase().includes(searchText)) {
        return false;
      }
      if (filters.category !== 'all' && item.categoria !== filters.category) {
        return false;
      }
      if (filters.sourcePage !== 'all' && item.sourcePage !== parseInt(filters.sourcePage)) {
        return false;
      }
      if (filters.verificationStatus !== 'all' && (item.verificationStatus || 'unverified') !== filters.verificationStatus) {
        return false;
      }
      return true;
    });
  }, [localItems, filters]);
  
  const handleSelectionChange = (itemId: string) => {
    setLocalItems(prevItems =>
      prevItems.map(item =>
        item.id === itemId ? { ...item, isSelected: !item.isSelected } : item
      )
    );
  };
  
  const handleSelectAll = (isChecked: boolean) => {
    const filteredIds = new Set(filteredItems.map(i => i.id));
    setLocalItems(prevItems =>
      prevItems.map(item =>
        filteredIds.has(item.id) ? { ...item, isSelected: isChecked } : item
      )
    );
  };

  const selectedItems = useMemo(() => localItems.filter(item => item.isSelected), [localItems]);

  const handleDownloadExcel = () => {
    generateExcel(selectedItems, fileName);
  };

  const handleDownloadPdf = async () => {
    const materialItems = selectedItems.filter(item => item.categoria === 'Material');
    if (materialItems.length === 0) {
      alert("No materials selected for PDF export. This export is for materials only.");
      return;
    }

    setIsGeneratingPdf(true);
    try {
      await generatePdf(materialItems, fileName);
    } catch (error) {
      console.error("Failed to generate PDF:", error);
      alert(`Could not generate PDF. ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsGeneratingPdf(false);
    }
  };
  
  const handleVerification = async () => {
    setIsVerifying(true);
    
    const itemsToVerify = filteredItems.filter(item => item.verificationStatus !== 'verified' && item.verificationStatus !== 'verifying');

    const verificationPromises = itemsToVerify.map(async (item) => {
        setLocalItems(prev => prev.map((e) => e.id === item.id ? { ...e, verificationStatus: 'verifying' } : e));
        
        const sourcePage = pages.find(p => p.pageNumber === item.sourcePage);
        if (!sourcePage) {
            return { ...item, verificationStatus: 'discrepancy' as VerificationStatus, verificationNotes: 'Source page image not found.' };
        }
        
        let result;
        if(item.categoria === 'Equipment') {
            result = await verifyEquipmentData(item, sourcePage);
        } else if (item.categoria === 'Material') {
            result = await verifyMaterialData(item, sourcePage);
        } else {
            result = { isVerified: true, notes: 'N/A for this category.' };
        }

        const newStatus: VerificationStatus = result.isVerified ? 'verified' : 'discrepancy';
        return { ...item, verificationStatus: newStatus, verificationNotes: result.notes };
    });

    for (const promise of verificationPromises) {
        const updatedItem = await promise;
        setLocalItems(prev => prev.map(e => e.id === updatedItem.id ? updatedItem : e));
    }

    setIsVerifying(false);
  };
  
  const handleRowClick = (item: Item) => {
    if (editingItemId !== item.id) {
        setSelectedItemId(item.id);
    }
  };

  const handleEditClick = (e: React.MouseEvent, item: Item) => {
    e.stopPropagation();
    setEditingItemId(item.id);
    setEditFormData(item);
  };
  
  const handleCancelEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingItemId(null);
    setEditFormData({});
  };

  const handleSaveEdit = (e: React.MouseEvent, itemId: string) => {
    e.stopPropagation();
    setLocalItems(prev => prev.map(item => item.id === itemId ? { ...item, ...editFormData } : item));
    setEditingItemId(null);
    setEditFormData({});
  };

  const handleEditFormChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setEditFormData(prev => ({...prev, [name]: name === 'quantidade' ? (value === 'bulk' ? 'bulk' : Number(value) || 0) : value}));
  }

  const selectedPageNumber = selectedItemId !== null ? localItems.find(i => i.id === selectedItemId)?.sourcePage : null;
  const selectedItem = selectedItemId !== null ? localItems.find(i => i.id === selectedItemId) : null;
  const selectedPage = selectedPageNumber !== null ? pages.find(p => p.pageNumber === selectedPageNumber) : null;
  
  const uniquePages = [...new Set(localItems.map(i => i.sourcePage))].sort((a,b) => a - b);
  const uniqueCategories = [...new Set(localItems.map(i => i.categoria))];

  const allFilteredItemsSelected = useMemo(() => {
    if (filteredItems.length === 0) return false;
    return filteredItems.every(item => item.isSelected);
  }, [filteredItems]);


  const exportDisabled = scorecard.crit_recall < 1.0 || scorecard.critics_conf_mean < 0.95;

  return (
    <div className="p-4 sm:p-6 lg:p-8 w-full flex flex-col flex-grow">
      <div className="grid grid-cols-5 gap-4 mb-4 p-4 bg-gray-100 rounded-lg border">
        <div className="text-center">
          <div className="text-xs text-gray-500">Precision</div>
          <div className="text-2xl font-bold text-[var(--color-brand-dark)]">{(scorecard.precision * 100).toFixed(0)}%</div>
        </div>
        <div className="text-center">
          <div className="text-xs text-gray-500">Recall</div>
          <div className="text-2xl font-bold text-[var(--color-brand-dark)]">{(scorecard.recall * 100).toFixed(0)}%</div>
        </div>
        <div className="text-center">
          <div className="text-xs text-gray-500">F1-Score</div>
          <div className="text-2xl font-bold text-[var(--color-brand-dark)]">{(scorecard.f1 * 100).toFixed(0)}%</div>
        </div>
        <div className="text-center">
          <div className="text-xs text-gray-500">Critical Recall</div>
          <div className={`text-2xl font-bold ${scorecard.crit_recall < 1 ? 'text-red-500' : 'text-green-500'}`}>{(scorecard.crit_recall * 100).toFixed(0)}%</div>
        </div>
        <div className="text-center">
          <div className="text-xs text-gray-500">Critics Conf. Mean</div>
          <div className={`text-2xl font-bold ${scorecard.critics_conf_mean < 0.95 ? 'text-red-500' : 'text-green-500'}`}>{(scorecard.critics_conf_mean * 100).toFixed(0)}%</div>
        </div>
      </div>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6">
        <div>
            <h2 className="text-2xl font-bold text-[var(--color-brand-dark)]">Extraction Complete</h2>
            <p className="text-gray-500 mt-1">
                {localItems.length > 0 ? `${localItems.length} total line items found. ${selectedItems.length} selected for export.` : 'No materials or equipment were found.'}
            </p>
        </div>
        <div className="flex space-x-2 mt-4 sm:mt-0 flex-wrap gap-2">
          <button onClick={onReset} className="flex items-center bg-gray-200 text-gray-800 font-semibold py-2 px-4 rounded-lg hover:bg-gray-300 transition-colors">
            <RestartIcon className="w-5 h-5 mr-2" />
            Start New
          </button>
           {localItems.length > 0 && (
            <>
              <button onClick={handleVerification} disabled={isVerifying} className="flex items-center bg-[var(--color-brand-blue)] text-white font-semibold py-2 px-4 rounded-lg hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity">
                  <ShieldCheckIcon className="w-5 h-5 mr-2" />
                  {isVerifying ? 'Validating...' : 'Validate All Items'}
              </button>
              <button onClick={handleDownloadPdf} disabled={isGeneratingPdf || exportDisabled} className="flex items-center bg-gray-600 text-white font-semibold py-2 px-4 rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed" title={exportDisabled ? scorecard.alerts.join(', ') : ''}>
                <DocumentTextIcon className="w-5 h-5 mr-2" />
                {isGeneratingPdf ? 'Generating PDF...' : 'Material PDF'}
              </button>
              <button onClick={handleDownloadExcel} disabled={exportDisabled} className="flex items-center bg-[var(--color-brand-orange)] text-white font-semibold py-2 px-4 rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed" title={exportDisabled ? scorecard.alerts.join(', ') : ''}>
                <DownloadIcon className="w-5 h-5 mr-2" />
                Download Excel
              </button>
            </>
          )}
        </div>
      </div>
      
      {localItems.length > 0 ? (
        <div className="flex flex-col flex-grow min-h-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4 p-4 bg-gray-50 rounded-lg border">
                <input type="text" name="text" value={filters.text} onChange={handleFilterChange} placeholder="Search items..." className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-[var(--color-brand-blue)] focus:border-[var(--color-brand-blue)] text-gray-800 bg-white"/>
                <select name="category" value={filters.category} onChange={handleFilterChange} className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-[var(--color-brand-blue)] focus:border-[var(--color-brand-blue)] bg-white text-gray-800">
                    <option value="all">All Categories</option>
                    {uniqueCategories.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <select name="sourcePage" value={filters.sourcePage} onChange={handleFilterChange} className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-[var(--color-brand-blue)] focus:border-[var(--color-brand-blue)] bg-white text-gray-800">
                    <option value="all">All Pages</option>
                    {uniquePages.map(p => <option key={p} value={p}>Page {p}</option>)}
                </select>
                <select name="verificationStatus" value={filters.verificationStatus} onChange={handleFilterChange} className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-[var(--color-brand-blue)] focus:border-[var(--color-brand-blue)] bg-white text-gray-800">
                    <option value="all">All Statuses</option>
                    <option value="verified">Verified</option>
                    <option value="discrepancy">Discrepancy</option>
                    <option value="unverified">Unverified</option>
                </select>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 flex-grow min-h-0">
                <div className="lg:col-span-2 flex flex-col min-h-0">
                    <div className="overflow-auto custom-scrollbar border border-gray-200 rounded-lg flex-grow">
                        <table className="w-full text-sm text-left text-gray-700 min-w-[800px]">
                        <thead className="text-xs text-white uppercase bg-[var(--color-brand-dark)] sticky top-0 z-20">
                            <tr>
                                <th scope="col" className="px-4 py-3 w-12 text-center">
                                    <input type="checkbox" className="form-checkbox h-4 w-4 bg-gray-700 border-gray-500 text-[var(--color-brand-orange)] rounded focus:ring-offset-0 focus:ring-1 focus:ring-[var(--color-brand-orange)]"
                                        checked={allFilteredItemsSelected}
                                        onChange={(e) => handleSelectAll(e.target.checked)}
                                        aria-label="Select all filtered items"
                                    />
                                </th>
                                <th scope="col" className="px-2 py-3 w-16 text-center">Status</th>
                                <th scope="col" className="px-4 py-3">Item / Designation</th>
                                <th scope="col" className="px-4 py-3">Notes</th>
                                <th scope="col" className="px-4 py-3 w-32 text-center">Qty</th>
                                <th scope="col" className="px-4 py-3 w-16 text-center">Page</th>
                                <th scope="col" className="px-4 py-3 w-24 text-center">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white">
                            {filteredItems.map((item) => (
                                <tr 
                                  key={item.id}
                                  onClick={() => handleRowClick(item)}
                                  className={`border-b border-gray-200 last:border-b-0 transition-colors duration-150 cursor-pointer ${selectedItemId === item.id ? 'bg-orange-50' : 'hover:bg-gray-50'} ${editingItemId === item.id ? 'bg-yellow-50' : ''}`}
                                >
                                <td className="px-4 py-3 text-center">
                                    <input type="checkbox" className="form-checkbox h-4 w-4 text-[var(--color-brand-orange)] border-gray-300 rounded focus:ring-[var(--color-brand-orange)]"
                                        checked={item.isSelected}
                                        onChange={() => handleSelectionChange(item.id)}
                                        onClick={(e) => e.stopPropagation()}
                                        aria-label={`Select item ${item.designation || item.item}`}
                                    />
                                </td>
                                <td className="px-2 py-3 text-center">
                                    <StatusIcon status={item.verificationStatus || 'unverified'} notes={item.verificationNotes} />
                                </td>
                                <td className="px-4 py-4 font-semibold text-gray-800">
                                  {editingItemId === item.id ? (
                                    <div className="space-y-1">
                                      <input type="text" placeholder="Item Name" name="item" value={editFormData.item || ''} onChange={handleEditFormChange} className="bg-white p-1 border rounded w-full shadow-sm text-sm font-normal"/>
                                      {item.categoria === 'Equipment' && (
                                          <>
                                          <input type="text" placeholder="Designation" name="designation" value={editFormData.designation || ''} onChange={handleEditFormChange} className="bg-white p-1 border rounded w-full shadow-sm text-sm font-normal"/>
                                          <input type="text" placeholder="Brand" name="marca_especificada" value={editFormData.marca_especificada || ''} onChange={handleEditFormChange} className="bg-white p-1 border rounded w-full shadow-sm text-sm font-normal"/>
                                          </>
                                      )}
                                    </div>
                                  ) : (
                                    <>
                                      <div>{item.designation || item.item}</div>
                                      <div className="text-xs text-gray-500 font-normal space-x-2 flex items-center">
                                          <span>{item.categoria}</span>
                                          {item.marca_especificada && (<><span>&bull;</span><span>{item.marca_especificada}</span></>)}
                                      </div>
                                    </>
                                  )}
                                </td>
                                <td className="px-4 py-4 text-xs max-w-xs">
                                  {editingItemId === item.id ? (
                                    <input type="text" name="notes" value={editFormData.notes || ''} onChange={handleEditFormChange} className="bg-white p-1 border rounded w-full shadow-sm"/>
                                  ) : (
                                    <span className='truncate block' title={item.notes}>{item.notes || '-'}</span>
                                  )}
                                </td>
                                <td className="px-4 py-4 text-center font-medium">
                                  {editingItemId === item.id ? (
                                    <div className="flex items-center space-x-1">
                                      <input type="text" name="quantidade" value={editFormData.quantidade?.toString()} onChange={handleEditFormChange} className="bg-white p-1 border rounded w-16 shadow-sm"/>
                                      <input type="text" name="unidade" value={editFormData.unidade} onChange={handleEditFormChange} className="bg-white p-1 border rounded w-16 shadow-sm"/>
                                    </div>
                                  ) : (
                                    `${item.quantidade} ${item.unidade}`
                                  )}
                                </td>
                                <td className="px-4 py-4 text-center font-semibold text-[var(--color-brand-blue)]">{item.sourcePage}</td>
                                <td className="px-4 py-4 text-center">
                                    {editingItemId === item.id ? (
                                        <div className="flex justify-center space-x-2">
                                            <button onClick={(e) => handleSaveEdit(e, item.id)} className="text-green-500 hover:text-green-700 p-1" title="Save"><CheckIcon className="w-5 h-5"/></button>
                                            <button onClick={handleCancelEdit} className="text-red-500 hover:text-red-700 p-1" title="Cancel"><XMarkIcon className="w-5 h-5"/></button>
                                        </div>
                                    ) : (
                                        <button onClick={(e) => handleEditClick(e, item)} className="text-gray-400 hover:text-[var(--color-brand-blue)] p-1" title="Edit"><PencilIcon className="w-4 h-4"/></button>
                                    )}
                                </td>
                            </tr>
                            ))}
                        </tbody>
                        </table>
                    </div>
                </div>

                <div className="lg:col-span-1 min-h-[400px] lg:min-h-0 hidden lg:block">
                  <VerificationPanel page={selectedPage || null} item={selectedItem || null} highlights={selectedItem?.origem.filter(o => o.bbox).map(o => ({ bbox: o.bbox! }))} />
                </div>
            </div>
        </div>
      ) : (
        <div className="text-center py-10 px-6 bg-gray-50 rounded-lg flex-grow flex flex-col justify-center items-center">
            <div className="w-12 h-12 text-[#E76D2D] mx-auto mb-4">
                <AlertTriangleIcon />
            </div>
            <h3 className="text-lg font-semibold text-[var(--color-brand-dark)]">No Data Extracted</h3>
            <p className="text-gray-600 mt-1 max-w-md mx-auto">The AI analyzed the selected pages but did not find any materials or structured equipment schedules to extract.</p>
        </div>
      )}
    </div>
  );
};

export default ResultsView;
