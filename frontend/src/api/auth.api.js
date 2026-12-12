import api, { unwrap } from './axios';

export const login           = (credentials) => api.post('/auth/login', credentials).then(unwrap);
export const register        = (data)        => api.post('/auth/register', data).then(unwrap);
export const logout          = ()            => api.post('/auth/logout');
export const isAuthenticated = ()            => api.get('/auth/is-authenticated').then(unwrap);
export const updateProfile   = (data)        => api.put('/auth/profile', data).then(unwrap);
export const changePassword  = (data)        => api.put('/auth/change-password', data);
export const generateOtp     = ()            => api.post('/auth/generate-otp');
export const verifyOtp       = (code)        => api.post('/auth/verify-otp', { code });
export const deleteAccount   = ()            => api.delete('/auth/delete-account');
export const forgotPassword  = (email)       => api.post('/auth/forgot-password', { email });
export const resetPassword   = (data)        => api.post('/auth/reset-password', data);
