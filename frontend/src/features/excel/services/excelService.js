import { get, post, blob } from '../../../lib/api.js';

export const previewFile = (file, mapping) => {
  const fd = new FormData();
  fd.append('file', file);
  if (mapping) fd.append('mapping', JSON.stringify(mapping));
  return post('/excel/preview', fd);
};
export const validateRows = (rows) => post('/excel/validate', { rows });
export const importRows = (body) => post('/excel/import', body);
export const getHistory = (params) => get('/excel/import-history', params);
export const getHistoryDetail = (id) => get(`/excel/import-history/${id}`);
export const downloadOriginal = (id) => blob(`/excel/import-history/${id}/original`);
export const downloadTemplate = () => blob('/excel/template');
