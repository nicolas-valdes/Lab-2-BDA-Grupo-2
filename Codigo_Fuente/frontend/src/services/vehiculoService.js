import http from '../http-common';

const getAll = () => http.get('/api/vehiculos');

const create = (data) => http.post('/api/vehiculos', data);

const update = (id, data) =>
  http.put(`/api/vehiculos/${id}`, data);

const cambiarEstado = (idVehiculo, estadoVehiculo, motivo) =>
  http.patch(`/api/vehiculos/${idVehiculo}/estado`, {
    estadoVehiculo,
    motivo,
  });

const remove = (id) => http.delete(`/api/vehiculos/${id}`);

export default {
  getAll,
  create,
  update,
  cambiarEstado,
  remove,
};
