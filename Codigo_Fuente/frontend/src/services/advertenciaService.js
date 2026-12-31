import http from '../http-common';

async function getMisAdvertencias(signal) {
  const { data } = await http.get('/api/advertencias/mis-advertencias', {
    signal,
  });
  return data;
}

export default {
  getMisAdvertencias,
};
