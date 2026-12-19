import { get, post, put, del } from '../../../lib/api.js';

export const searchInventory = (params) => get('/inventory', params);
export const getFilters = () => get('/inventory/filters');
export const getSummary = () => get('/inventory/summary');
export const getLine = (id) => get(`/inventory/${id}`);
export const addLine = (body) => post('/inventory', body);
export const updateLine = (id, body) => put(`/inventory/${id}`, body);
export const deleteLine = (id) => del(`/inventory/${id}`);
export const adjustStock = (body) => post('/inventory/adjust', body);
export const getMovements = (params) => get('/inventory/movements', params);
export const transferStock = (body) => post('/godowns/transfer', body);
export const getPartners = () => get('/partners');
export const getGodowns = () => get('/godowns');
export const getVendors = (params) => get('/vendors', { limit: 200, ...params });
