import { get, post, put } from '../../../lib/api.js';
export const listGodowns = () => get('/godowns');
export const createGodown = (body) => post('/godowns', body);
export const updateGodown = (id, body) => put(`/godowns/${id}`, body);
export const godownInventory = (params) => get('/godowns/inventory', params);
