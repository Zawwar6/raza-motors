import { get, post, put, del } from '../../../lib/api.js';
export const getProduct = (id) => get(`/products/${id}`);
export const createProduct = (body) => post('/products', body);
export const updateProduct = (id, body) => put(`/products/${id}`, body);
export const deleteProduct = (id) => del(`/products/${id}`);
