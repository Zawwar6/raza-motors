import { get } from '../../../lib/api.js';
export const getDashboard = (params) => get('/reports/dashboard', params);
