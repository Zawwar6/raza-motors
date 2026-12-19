import { get, post, put } from '../../../lib/api.js';
export const listPartners = () => get('/partners');
export const createPartner = (body) => post('/partners', body);
export const updatePartner = (id, body) => put(`/partners/${id}`, body);
export const getPartnerSummary = (id, params) => get(`/partners/${id}/summary`, params);
export const getPartnerSales = (id, params) => get(`/partners/${id}/sales`, params);
