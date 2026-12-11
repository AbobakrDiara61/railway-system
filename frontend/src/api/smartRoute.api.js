import api from './axios';

// Smart Route Planner (backend: routePlanner.service + aiDelay.service)
export const recommendRoutes = (params) => api.get('/routes/recommend', { params });
export const getDelayHeatmap = (params) => api.get('/routes/delay-heatmap', { params });
export const getAiStatus = () => api.get('/ai/status');
