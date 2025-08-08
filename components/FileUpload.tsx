
import React, { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { UploadIcon } from './icons';

interface FileUploadProps {
  onFileUpload: (file: File) => void;
}

const FileUpload: React.FC<FileUploadProps> = ({ onFileUpload }) => {
  const [error, setError] = useState<string | null>(null);

  const onDrop = useCallback((acceptedFiles: File[], fileRejections: any[]) => {
    setError(null);
    if (fileRejections.length > 0) {
      setError(fileRejections[0].errors[0].message);
      return;
    }
    if (acceptedFiles.length > 0) {
      onFileUpload(acceptedFiles[0]);
    }
  }, [onFileUpload]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'] },
    maxSize: 104857600, // 100MB
    multiple: false,
  });

  const baseClasses = "border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all duration-300 ease-in-out h-full flex flex-col items-center justify-center";
  const inactiveClasses = "border-gray-300 bg-gray-50";
  const activeClasses = "border-[var(--color-brand-blue)] bg-blue-50 scale-105";

  return (
    <div className="p-8 sm:p-12 h-full">
      <div {...getRootProps()} className={`${baseClasses} ${isDragActive ? activeClasses : inactiveClasses}`}>
        <input {...getInputProps()} />
        <div className="flex flex-col items-center justify-center">
            <div className="w-16 h-16 text-gray-400 mb-4">
                <UploadIcon />
            </div>
            <p className="text-lg font-semibold text-[var(--color-brand-dark)]">
                {isDragActive ? "Drop the file here..." : "Drop PDF Here or Click to Browse"}
            </p>
            <p className="text-sm text-gray-500 mt-1">Max file size: 100MB</p>
            {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
        </div>
      </div>
    </div>
  );
};

export default FileUpload;