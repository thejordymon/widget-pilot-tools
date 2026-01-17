
import Papa from 'papaparse';
import { CSVData, CSVRow } from '../types';

export const readFileAsText = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsText(file);
  });
};

export const parseCSVFile = (file: File): Promise<CSVData> => {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        resolve({
          filename: file.name,
          headers: results.meta.fields || [],
          rows: results.data as CSVRow[]
        });
      },
      error: (error) => reject(error)
    });
  });
};

export const downloadCSV = (rows: any[], headers: string[], filename: string) => {
  const csv = Papa.unparse({
    fields: headers,
    data: rows
  });
  
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
