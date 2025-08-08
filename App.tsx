import React, { useState, useCallback, useEffect } from 'react';
import { AppState, MaterialItem, PdfPage } from './types';
import FileUpload from './components/FileUpload';
import PageSelectionView from './components/PageSelectionView';
import ProcessingView from './components/ProcessingView';
import ResultsView from './components/ResultsView';
import { AlertTriangleIcon } from './components/icons';
import { processPdf } from './services/pdfService';
import { extractEquipmentFromPages, extractBulkMaterials, classifyPages } from './services/geminiService';

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>({ status: 'idle' });

  const identifyMechanicalPages = (pages: PdfPage[]): Set<number> => {
    const mechanicalRegex = /\b(M|MECH|MECHANICAL|NOTES|LEGEND|SCHEDULE)[\s-]*\d*/i;
    const sheetNumberRegex = /^(M-\d+)$/i;
    
    const mechanicalPageIndexes = new Set<number>();

    pages.forEach((page, index) => {
        const pageIdMatch = page.text.match(/\b(M-\d{3})\b/);

        if (mechanicalRegex.test(page.text) || (pageIdMatch && sheetNumberRegex.test(pageIdMatch[0]))) {
            mechanicalPageIndexes.add(index);
        }
    });

    return mechanicalPageIndexes;
  };

  const deduplicateAndCleanItems = (items: Omit<MaterialItem, 'id' | 'isSelected'>[]): MaterialItem[] => {
    const uniqueItems = new Map<string, Omit<MaterialItem, 'id' | 'isSelected'>>();
    
    for (const item of items) {
        const key = item.designation ? `${item.designation}-${item.sourcePage}` : `${item.item}-${item.sourcePage}`;
        if (!uniqueItems.has(key)) {
            uniqueItems.set(key, item);
        }
    }
    return Array.from(uniqueItems.values()).map((item, index) => ({
      ...item,
      id: `${Date.now()}-${index}`, // Simple unique ID
      isSelected: true, // Default to selected
    }));
  };

  const handleFileProcess = useCallback(async (file: File) => {
    try {
      setAppState({ status: 'processing', progress: 0, message: 'Reading PDF...' });
      const allPages = await processPdf(file, (progress) => {
        setAppState(prev => ({ ...prev, status: 'processing', progress: progress * 0.5, message: 'Reading PDF...' }));
      });
      
      setAppState({ status: 'classifying', pages: allPages, progress: 0, message: 'Classifying pages...' });

    } catch (error) {
      console.error(error);
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      setAppState({ status: 'error', message: `Failed to process file. ${errorMessage}` });
    }
  }, []);

  useEffect(() => {
    if (appState.status === 'classifying') {
      const runClassification = async () => {
        const classifiedPages = await classifyPages(appState.pages, (progress) => {
          setAppState(prev => {
            if (prev.status !== 'classifying') return prev;
            return {...prev, progress};
          });
        });
        
        const mechanicalPageIndexes = identifyMechanicalPages(classifiedPages);
        
        setAppState({
            status: 'page-selection',
            pages: classifiedPages,
            selectedPageIndexes: mechanicalPageIndexes,
            fileName: 'document.pdf' // Placeholder, consider passing from previous state
        });
      };
      runClassification();
    }
  }, [appState.status]);

  const handleAnalysis = useCallback(async (pagesToAnalyze: PdfPage[], fileName: string) => {
     try {
        const pageNumbers = pagesToAnalyze.map(p => p.pageNumber).join(', ');
        setAppState({ status: 'processing', progress: 0, message: `Analyzing pages: ${pageNumbers}` });
      
        // Run both AI specialists in parallel
        const [equipmentResults, materialResults] = await Promise.all([
            extractEquipmentFromPages(pagesToAnalyze, (progress, pageNum) => {
                setAppState(prev => ({ ...prev, status: 'processing', progress: progress * 50, message: `Analyzing Schedules... (Page ${pageNum})` }));
            }),
            extractBulkMaterials(pagesToAnalyze, (progress, pageNum) => {
                setAppState(prev => ({ ...prev, status: 'processing', progress: 50 + progress * 50, message: `Analyzing Materials... (Page ${pageNum})` }));
            })
        ]);

        const combinedItems = [...equipmentResults.flat(), ...materialResults.flat()];
        const finalItems = deduplicateAndCleanItems(combinedItems);
        
        // Sort by category then by item name
        finalItems.sort((a, b) => {
            if (a.category < b.category) return -1;
            if (a.category > b.category) return 1;
            const itemA = a.designation || a.item;
            const itemB = b.designation || b.item;
            if (itemA < itemB) return -1;
            if (itemA > itemB) return 1;
            return 0;
        });

        const allPagesFromOriginalState = appState.status === 'page-selection' ? appState.pages : [];

        setAppState({ 
            status: 'results', 
            items: finalItems,
            pages: allPagesFromOriginalState,
            fileName: fileName
        });

    } catch (error) {
      console.error(error);
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      setAppState({ status: 'error', message: `Failed to analyze pages. ${errorMessage}` });
    }
  }, [appState.status]);
  
  const handleReset = () => {
      setAppState({ status: 'idle' });
  };

  const renderContent = () => {
    switch (appState.status) {
      case 'idle':
        return <FileUpload onFileUpload={handleFileProcess} />;
      case 'page-selection':
        return (
            <PageSelectionView 
                pages={appState.pages}
                initialSelectedIndexes={appState.selectedPageIndexes}
                fileName={appState.fileName}
                onConfirm={(selectedPages) => handleAnalysis(selectedPages, appState.fileName)}
                onCancel={handleReset}
            />
        );
      case 'processing':
      case 'classifying':
        return <ProcessingView progress={appState.progress} message={appState.message} />;
      case 'results':
        return <ResultsView items={appState.items} pages={appState.pages} fileName={appState.fileName} onReset={handleReset} />;
      case 'error':
        return (
            <div className="text-center p-8 sm:p-12 flex flex-col items-center">
                <div className="w-12 h-12 text-[#E76D2D] mb-4">
                    <AlertTriangleIcon />
                </div>
                <h2 className="text-xl font-semibold text-[var(--color-brand-dark)]">Processing Error</h2>
                <p className="text-gray-600 mt-2 mb-6 max-w-md mx-auto">{appState.message}</p>
                <button
                    onClick={handleReset}
                    className="bg-[var(--color-brand-orange)] text-white font-semibold py-2 px-6 rounded-lg hover:opacity-90 transition-opacity"
                >
                    Try Again
                </button>
            </div>
        );
      default:
        return <FileUpload onFileUpload={handleFileProcess} />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center p-4 sm:p-6">
      <header className="text-center my-6 sm:my-10 flex flex-col items-center">
        <img src="https://airkoncept.com/wp-content/uploads/2021/11/logo.png" alt="AirKoncept Logo" className="h-12 sm:h-16 w-auto" />
        <p className="text-lg text-gray-500 mt-4">HVAC Material Extraction</p>
      </header>
      <main className="w-full max-w-screen-2xl bg-white rounded-2xl shadow-xl flex flex-col justify-center flex-grow mb-6">
        {renderContent()}
      </main>
      <footer className="text-center text-gray-500 text-sm">
        <p>Powered by AI. Accuracy may vary. Always verify critical data.</p>
        <p>&copy; {new Date().getFullYear()} AirKoncept AI System</p>
      </footer>
    </div>
  );
};

export default App;