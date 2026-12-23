import http from '../http-common';

const getAll = () => http.get('/api/tipos-vehiculos');

const create = (data) => http.post('/api/tipos-vehiculos', data);

const update = (id, data) => http.put(`/api/tipos-vehiculos/${id}`, data);

const remove = (id) => http.delete(`/api/tipos-vehiculos/${id}`);

export default { getAll, create, update, remove };