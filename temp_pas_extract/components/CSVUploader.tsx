
import React, { useState, useRef } from 'react';
import { Upload, FileText, X, AlertCircle } from 'lucide-react';

interface CSVUploaderProps {
  onFilesSelected: (files: File[]) => void;
}

const CSVUploader: React.FC<CSVUploaderProps> = ({ onFilesSelected }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    // FIX: Explicitly cast Array.from result to File[] to fix 'unknown' type inference on line 26.
    const files = (Array.from(e.dataTransfer.files) as File[]).filter(f => f.name.endsWith('.csv'));
    const newFiles = [...selectedFiles, ...files];
    setSelectedFiles(newFiles);
    onFilesSelected(newFiles);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      const newFiles = [...selectedFiles, ...files];
      setSelectedFiles(newFiles);
      onFilesSelected(newFiles);
    }
  };

  const removeFile = (index: number) => {
    const newFiles = selectedFiles.filter((_, i) => i !== index);
    setSelectedFiles(newFiles);
    onFilesSelected(newFiles);
  };

  return (
    <div className="w-full">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative border-2 border-dashed rounded-xl p-8 transition-all duration-200 text-center ${
          isDragging 
            ? 'border-indigo-500 bg-indigo-50/50' 
            : 'border-slate-200 bg-white hover:border-indigo-300'
        }`}
      >
        <input
          type="file"
          multiple
          accept=".csv"
          onChange={handleFileInput}
          className="hidden"
          ref={fileInputRef}
        />
        <div className="flex flex-col items-center gap-3">
          <div className="p-4 bg-indigo-100 rounded-full text-indigo-600">
            <Upload size={32} />
          </div>
          <div>
            <p className="text-lg font-semibold text-slate-800">
              Upload your CSV files
            </p>
            <p className="text-sm text-slate-500 mt-1">
              Drag and drop or <button onClick={() => fileInputRef.current?.click()} className="text-indigo-600 font-medium hover:underline">browse files</button>
            </p>
          </div>
        </div>
      </div>

      {selectedFiles.length > 0 && (
        <div className="mt-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider">
            Selected Files ({selectedFiles.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {selectedFiles.map((file, idx) => (
              <div key={idx} className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-lg group animate-in fade-in slide-in-from-bottom-2">
                <div className="flex items-center gap-3 overflow-hidden">
                  <div className="text-indigo-500 shrink-0">
                    <FileText size={20} />
                  </div>
                  <span className="text-sm font-medium text-slate-700 truncate">{file.name}</span>
                </div>
                <button
                  onClick={() => removeFile(idx)}
                  className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-500 rounded-md transition-colors"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default CSVUploader;
