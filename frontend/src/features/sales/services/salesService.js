import { get, post } from '../../../lib/api.js';
export const listSales = (params) => get('/sales', params);
export const getSale = (id) => get(`/sales/${id}`);
export const cancelSale = (id, reason) => post(`/sales/${id}/cancel`, { reason });
export const addPayment = (id, body) => post(`/sales/${id}/payments`, body);
export const getSettings = () => get('/settings');
