import http from '../http-common';

const getAll = () => http.get('/api/billeteras');

const create = (data) => http.post('/api/billeteras', data);

const update = (id, data) => http.put(`/api/billeteras/${id}`, data);

const remove = (id) => http.delete(`/api/billeteras/${id}`);

const getMiBilletera = async (signal) => {
  const { data } = await http.get('/api/billeteras/mi-billetera', {
    params: { limite: 20 },
    signal,
  });
  return data;
};

export default { getAll, create, update, remove, getMiBilletera };