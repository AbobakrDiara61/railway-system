import api, { unwrap } from './axios';

export const getStations   = ()         => api.get('/stations').then(unwrap);
export const createStation = (data)     => api.post('/stations', data).then(unwrap);
export const updateStation = (id, data) => api.put(`/stations/${id}`, data).then(unwrap);
export const deleteStation = (id)       => api.delete(`/stations/${id}`);
