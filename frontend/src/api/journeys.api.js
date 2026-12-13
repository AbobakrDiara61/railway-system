import api, { unwrap } from './axios';

export const searchJourneys    = (params)   => api.get('/journeys/search', { params }).then(unwrap);
export const getJourneys       = ()         => api.get('/journeys').then(unwrap);
export const getJourneyById    = (id)       => api.get(`/journeys/${id}`).then(unwrap);
export const getJourneySeats   = (id)       => api.get(`/journeys/${id}/seats`).then(unwrap);
export const getJourneyReports = ()         => api.get('/journeys/reports').then(unwrap);
export const createJourney     = (data)     => api.post('/journeys', data).then(unwrap);
export const updateJourney     = (id, data) => api.put(`/journeys/${id}`, data).then(unwrap); // Super Admin
export const deleteJourney     = (id)       => api.delete(`/journeys/${id}`);                 // Super Admin
