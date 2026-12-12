import api, { unwrap } from './axios';

export const createBooking       = (data) => api.post('/bookings', data).then(unwrap);
export const getMyBookingHistory = ()     => api.get('/bookings/history/user').then(unwrap);
export const getAllBookings      = ()     => api.get('/bookings/history').then(unwrap); // admin
export const getBookingById      = (id)   => api.get(`/bookings/${id}`).then(unwrap);   // one row per seat
export const cancelBooking       = (id)   => api.put(`/bookings/${id}/cancel`);
