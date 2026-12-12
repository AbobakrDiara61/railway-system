import api, { unwrap } from './axios';

export const getUsers       = ()   => api.get('/users').then(unwrap);
export const deleteUserById = (id) => api.delete(`/users/${id}`);
