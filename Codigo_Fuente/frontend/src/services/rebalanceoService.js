import http from '../http-common';

const ejecutar = (payload) => http.post('/api/rebalanceos', payload);

const sugerir = (idEstacionDestino, idTipoVehiculo, cantidad) =>
  http.get('/api/rebalanceos/sugerencia', {
    params: { idEstacionDestino, idTipoVehiculo, cantidad },
  });

const ejecutarInteligente = (payload) =>
  http.post('/api/rebalanceos/inteligente', payload);

export default {
  ejecutar,
  sugerir,
  ejecutarInteligente,
};