import api, { unwrap } from './axios';

export const getCarriages   = ()     => api.get('/carriages').then(unwrap);
export const createCarriage = (data) => api.post('/carriages', data).then(unwrap);
export const updateCarriage = (id, data) => api.put(`/carriages/${id}`, data).then(unwrap);
export const deleteCarriage = (id)   => api.delete(`/carriages/${id}`);
