
import React from 'react';

interface ProcessingViewProps {
  progress: number;
  message: string;
}

const ProcessingView: React.FC<ProcessingViewProps> = ({ progress, message }) => {
  return (
    <div className="p-8 sm:p-12 flex flex-col items-center justify-center min-h-[400px]">
      <h2 className="text-2xl font-semibold text-[var(--color-brand-dark)] mb-4">Processing Document</h2>
      <div className="w-full max-w-md">
        <div className="bg-gray-200 rounded-full h-2.5 mb-2">
          <div
            className="bg-[var(--color-brand-blue)] h-2.5 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          ></div>
        </div>
        <div className="flex justify-between text-sm text-gray-500">
            <span>{message}</span>
            <span>{Math.round(progress)}%</span>
        </div>
      </div>
       <div className="mt-8 text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--color-brand-orange)]"></div>
        <p className="mt-2 text-sm text-gray-600">Please wait, this may take a few minutes...</p>
      </div>
    </div>
  );
};

export default ProcessingView;