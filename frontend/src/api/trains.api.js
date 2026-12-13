import api, { unwrap } from './axios';

export const getTrains        = ()         => api.get('/trains').then(unwrap);
export const getTrainCounts   = ()         => api.get('/trains/counts').then(unwrap);
export const getTrainCapacity = ()         => api.get('/trains/capacity').then(unwrap);
export const createTrain      = (data)     => api.post('/trains', data).then(unwrap);
export const updateTrain      = (id, data) => api.put(`/trains/${id}`, data).then(unwrap);
export const deleteTrain      = (id)       => api.delete(`/trains/${id}`); // Super Admin
