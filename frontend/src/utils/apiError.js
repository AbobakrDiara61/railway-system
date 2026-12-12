// The reason the server sent with an error, or a fallback. The backend puts a
// readable message on every 4xx it raises on purpose (for example a refused
// delete or a missing field).
export const apiError = (error, fallback = 'The request failed') =>
  error?.response?.data?.message || fallback;
