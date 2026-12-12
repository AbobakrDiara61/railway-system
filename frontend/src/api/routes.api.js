import api, { unwrap } from './axios';

export const getRoutesWithDetails = ()     => api.get('/routes/details').then(unwrap);
export const createRoute          = (data) => api.post('/routes', data).then(unwrap);
export const deleteRoute          = (id)   => api.delete(`/routes/${id}`);
