import http from '../http-common';

const getDemandaEstacionHoraria = () =>
  http.get('/api/reportes/demanda-estacion-horaria');

const getCorredoresMayorUso = () =>
  http.get('/api/reportes/corredores-mayor-uso');

const refrescarCorredoresMayorUso = () =>
  http.post('/api/reportes/corredores-mayor-uso/refrescar');

export default {
  getDemandaEstacionHoraria,
  getCorredoresMayorUso,
  refrescarCorredoresMayorUso,
};