import http from '../http-common';

async function getCapas(signal) {
  const { data } = await http.get('/api/mapa/capas', { signal });
  return data;
}

async function getEstacionesGeoJson(signal) {
  const { data } = await http.get('/api/estaciones/geojson', { signal });
  return data;
}

export default {
  getCapas,
  getEstacionesGeoJson,
};
