import api from './axios';

// Smart Route Planner — these endpoints return their fields at the top level
// (see docs/contracts.md), so the whole body is returned.
export const recommendRoutes = (params) => api.get('/routes/recommend', { params }).then(r => r.data);
export const getDelayHeatmap = (params) => api.get('/routes/delay-heatmap', { params }).then(r => r.data);
