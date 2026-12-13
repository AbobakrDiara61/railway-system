import api from './axios';

// Smart Route Planner. These endpoints return their fields at the top level
// (see docs/contracts.md), so the whole body is returned. `signal` lets a page
// cancel a request that a newer one replaced.
export const getRecommendations = (params, signal) => api.get('/routes/recommend', { params, signal }).then((r) => r.data);
export const getDelayHeatmap    = (params, signal) => api.get('/routes/delay-heatmap', { params, signal }).then((r) => r.data);
export const getModelInfo       = (signal)         => api.get('/ai/model-info', { signal }).then((r) => r.data);
