
import React, { useState, useEffect } from 'react';
import { FileText, Upload, CalendarClock, Check, BarChart3, Database, Wifi, WifiOff, AlertTriangle } from 'lucide-react';
import { isSupabaseConfigured, checkDatabaseConnection } from '../services/supabase';

const FileUpload = ({ onDataLoaded }) => {
  const [currentListFile, setCurrentListFile] = useState(null);
  const [projectionListFile, setProjectionListFile] = useState(null);
  const [bidListFile, setBidListFile] = useState(null);
  const [aeListFile, setAeListFile] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [dbStatus, setDbStatus] = useState({ status: 'checking', message: 'Checking...' });
  
  const hasDb = isSupabaseConfigured();

  useEffect(() => {
    const verifyConnection = async () => {
        if (!hasDb) {
            setDbStatus({ status: 'error', message: 'Credentials Missing' });
            return;
        }
        const result = await checkDatabaseConnection();
        setDbStatus({ 
            status: result.success ? 'connected' : 'error', 
            message: result.message 
        });
    };
    verifyConnection();
  }, [hasDb]);

  const handleProcess = async () => {
    setIsProcessing(true);
    let currentData = '';
    let projectionData = '';
    let bidData = '';
    let aeData = '';

    if (currentListFile) {
      currentData = await readFile(currentListFile);
    }

    if (projectionListFile) {
      projectionData = await readFile(projectionListFile);
    }

    if (bidListFile) {
      bidData = await readFile(bidListFile);
    }

    if (aeListFile) {
      aeData = await readFile(aeListFile);
    }

    // Pass data up to be uploaded/parsed
    await onDataLoaded(currentData, projectionData || undefined, bidData || undefined, aeData || undefined);
    
    // Reset file selections after successful upload attempt
    setCurrentListFile(null);
    setProjectionListFile(null);
    setBidListFile(null);
    setAeListFile(null);
    
    setIsProcessing(false);
  };

  const readFile = (file) => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (evt) => resolve(evt.target.result);
      reader.readAsText(file);
    });
  };

  const hasAnyFile = currentListFile || projectionListFile || bidListFile || aeListFile;

  return (
    <div className="flex flex-col items-center justify-center p-8 bg-white rounded-xl shadow-lg border border-slate-200 max-w-lg mx-auto">
      <div className="bg-slate-100 p-4 rounded-full mb-4">
        {hasDb ? <Database size={48} className="text-blue-600" /> : <FileText size={48} className="text-slate-600" />}
      </div>
      <h2 className="text-2xl font-bold text-slate-800 mb-2">{hasDb ? "Update Database" : "Load Local Data"}</h2>
      <p className="text-slate-500 mb-6 text-center text-sm">
        {hasDb 
          ? "Upload new CSV files to update the centralized database. You can upload files individually or together." 
          : "Database not configured. Uploaded files will be used for this session only."}
      </p>

      {/* Connection Status Banner */}
      {hasDb && (
          <div className={`w-full mb-6 p-3 rounded-lg flex items-center justify-center gap-2 text-sm font-medium ${
              dbStatus.status === 'connected' ? 'bg-green-50 text-green-700 border border-green-200' :
              dbStatus.status === 'error' ? 'bg-red-50 text-red-700 border border-red-200' :
              'bg-blue-50 text-blue-700 border border-blue-200'
          }`}>
              {dbStatus.status === 'connected' && <Wifi size={16} />}
              {dbStatus.status === 'error' && <WifiOff size={16} />}
              {dbStatus.status === 'checking' && <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-blue-700"></div>}
              <span>Supabase: {dbStatus.message}</span>
          </div>
      )}
      
      <div className="w-full space-y-4">
        {/* Main List */}
        <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
           <label className="block text-sm font-semibold text-slate-700 mb-2">
             1. Seniority List
           </label>
           <label className="flex items-center justify-center w-full px-4 py-3 bg-white border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors">
              {currentListFile ? (
                <div className="flex items-center text-green-600">
                  <Check size={18} className="mr-2" />
                  <span className="text-sm font-medium truncate max-w-[200px]">{currentListFile.name}</span>
                </div>
              ) : (
                <>
                  <Upload className="w-5 h-5 mr-2 text-slate-400" />
                  <span className="text-sm text-slate-500">Choose CSV...</span>
                </>
              )}
              <input type="file" accept=".csv" className="hidden" onChange={(e) => setCurrentListFile(e.target.files?.[0] || null)} />
           </label>
        </div>

        {/* Projection List */}
        <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
           <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center justify-between">
             <span>2. Future Projection</span>
             <span className="text-xs font-normal text-slate-400 bg-white px-2 py-0.5 rounded border border-slate-200">Bid Award / Projection</span>
           </label>
           <label className="flex items-center justify-center w-full px-4 py-3 bg-white border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors">
              {projectionListFile ? (
                <div className="flex items-center text-green-600">
                  <CalendarClock size={18} className="mr-2" />
                  <span className="text-sm font-medium truncate max-w-[200px]">{projectionListFile.name}</span>
                </div>
              ) : (
                <>
                  <Upload className="w-5 h-5 mr-2 text-slate-400" />
                  <span className="text-sm text-slate-500">Choose CSV...</span>
                </>
              )}
              <input type="file" accept=".csv" className="hidden" onChange={(e) => setProjectionListFile(e.target.files?.[0] || null)} />
           </label>
        </div>

        {/* Bid Data List */}
        <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
           <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center justify-between">
             <span>3. Bid / Schedule Data</span>
             <span className="text-xs font-normal text-slate-400 bg-white px-2 py-0.5 rounded border border-slate-200">Line vs Reserve</span>
           </label>
           <label className="flex items-center justify-center w-full px-4 py-3 bg-white border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors">
              {bidListFile ? (
                <div className="flex items-center text-green-600">
                  <BarChart3 size={18} className="mr-2" />
                  <span className="text-sm font-medium truncate max-w-[200px]">{bidListFile.name}</span>
                </div>
              ) : (
                <>
                  <Upload className="w-5 h-5 mr-2 text-slate-400" />
                  <span className="text-sm text-slate-500">Choose CSV...</span>
                </>
              )}
              <input type="file" accept=".csv" className="hidden" onChange={(e) => setBidListFile(e.target.files?.[0] || null)} />
           </label>
        </div>

        {/* AE Data List */}
        <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
           <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center justify-between">
             <span>4. AE Award Data</span>
             <span className="text-xs font-normal text-slate-400 bg-white px-2 py-0.5 rounded border border-slate-200">Advance Entitlement</span>
           </label>
           <label className="flex items-center justify-center w-full px-4 py-3 bg-white border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors">
              {aeListFile ? (
                <div className="flex items-center text-green-600">
                  <BarChart3 size={18} className="mr-2" />
                  <span className="text-sm font-medium truncate max-w-[200px]">{aeListFile.name}</span>
                </div>
              ) : (
                <>
                  <Upload className="w-5 h-5 mr-2 text-slate-400" />
                  <span className="text-sm text-slate-500">Choose CSV...</span>
                </>
              )}
              <input type="file" accept=".csv" className="hidden" onChange={(e) => setAeListFile(e.target.files?.[0] || null)} />
           </label>
        </div>
        
        <button 
          onClick={handleProcess}
          disabled={!hasAnyFile || isProcessing || (hasDb && dbStatus.status === 'error')}
          className={`w-full py-3 rounded-lg font-medium text-white shadow-md transition-all ${
            hasAnyFile && !isProcessing && !(hasDb && dbStatus.status === 'error')
             ? 'bg-blue-600 hover:bg-blue-700 hover:shadow-lg transform hover:-translate-y-0.5' 
             : 'bg-slate-300 cursor-not-allowed'
          }`}
        >
          {isProcessing ? 'Processing & Uploading...' : (hasDb ? 'Upload Selected Files' : 'Analyze Data Locally')}
        </button>
        {hasDb && dbStatus.status === 'error' && (
             <div className="text-center text-xs text-red-500 mt-2 flex items-center justify-center gap-1">
                 <AlertTriangle size={12} />
                 Cannot upload: Database connection failed.
             </div>
        )}
      </div>
    </div>
  );
};

export default FileUpload;
