import http from '../http-common';

const getAll = () => http.get('/api/ordenes-rebalanceo');

export default { getAll };
