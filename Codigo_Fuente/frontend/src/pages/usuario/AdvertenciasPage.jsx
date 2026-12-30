import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  LinearProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Typography,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import advertenciaService from '../../services/advertenciaService';
import { getErrorMessage } from '../../http-common';
import { formatearFechaHora } from '../../utils/formato';

function obtenerFechaMasReciente(advertencias) {
  let resultado = null;

  advertencias.forEach((advertencia) => {
    const tiempo = new Date(advertencia.fechaAdvertencia).getTime();

    if (!Number.isFinite(tiempo)) return;

    if (!resultado || tiempo > resultado.tiempo) {
      resultado = {
        tiempo,
        fecha: advertencia.fechaAdvertencia,
      };
    }
  });

  return resultado?.fecha ?? null;
}

export default function AdvertenciasPage() {
  const [advertencias, setAdvertencias] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  const [pagina, setPagina] = useState(0);
  const [filasPorPagina, setFilasPorPagina] = useState(10);

  useEffect(() => {
    const controller = new AbortController();

    async function cargar() {
      setCargando(true);
      setError('');

      try {
        const data = await advertenciaService.getMisAdvertencias(
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setAdvertencias(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setAdvertencias([]);
          setError(getErrorMessage(err));
        }
      } finally {
        if (!controller.signal.aborted) {
          setCargando(false);
        }
      }
    }

    cargar();
    return () => controller.abort();
  }, [revision]);

  const totalPaginas = Math.max(
    1,
    Math.ceil(advertencias.length / filasPorPagina),
  );
  const paginaActual = Math.min(pagina, totalPaginas - 1);
  const advertenciasPaginadas = advertencias.slice(
    paginaActual * filasPorPagina,
    (paginaActual + 1) * filasPorPagina,
  );

  const ultimaFecha = obtenerFechaMasReciente(advertencias);

  const cambiarPagina = (evento, nuevaPagina) => {
    setPagina(nuevaPagina);
  };

  const cambiarFilasPorPagina = (evento) => {
    const valor = Number.parseInt(evento.target.value, 10);
    setFilasPorPagina(Number.isNaN(valor) ? 10 : valor);
    setPagina(0);
  };

  const tarjetas = [
    {
      titulo: 'Total de advertencias',
      valor: advertencias.length,
      color: 'primary.main',
    },
    {
      titulo: 'Última advertencia',
      valor: ultimaFecha ? formatearFechaHora(ultimaFecha) : '—',
      color: 'secondary.main',
    },
  ];

  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
            Mis advertencias
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            Advertencias registradas por zonas de velocidad reducida.
          </Typography>
        </Box>

        <Button
          variant="outlined"
          startIcon={<RefreshIcon />}
          disabled={cargando}
          onClick={() => setRevision((valor) => valor + 1)}
        >
          Actualizar
        </Button>
      </Box>

      {cargando && <LinearProgress aria-label="Cargando advertencias" />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {!cargando && !error && (
        <>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
              gap: 2,
              mb: 3,
            }}
          >
            {tarjetas.map((tarjeta) => (
              <Paper
                key={tarjeta.titulo}
                variant="outlined"
                sx={{
                  p: 3,
                  borderRadius: 3,
                  borderTop: '4px solid',
                  borderTopColor: tarjeta.color,
                }}
              >
                <Typography color="text.secondary">
                  {tarjeta.titulo}
                </Typography>
                <Typography
                  variant="h4"
                  sx={{
                    mt: 2,
                    fontWeight: 700,
                    color: tarjeta.color,
                    overflowWrap: 'anywhere',
                  }}
                >
                  {tarjeta.valor}
                </Typography>
              </Paper>
            ))}
          </Box>

          {advertencias.length === 0 ? (
            <Alert severity="info">
              No tienes advertencias registradas.
            </Alert>
          ) : (
            <>
              <TableContainer
                component={Paper}
                variant="outlined"
                sx={{ borderRadius: 3 }}
              >
                <Table
                  sx={{ minWidth: 900 }}
                  aria-label="Advertencias por zonas de velocidad reducida"
                >
                  <TableHead sx={{ bgcolor: 'action.hover' }}>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700 }}>Viaje</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Zona</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Tipo</TableCell>
                      <TableCell sx={{ fontWeight: 700 }} align="right">
                        Velocidad máxima (km/h)
                      </TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Mensaje</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Fecha</TableCell>
                    </TableRow>
                  </TableHead>

                  <TableBody>
                    {advertenciasPaginadas.map((advertencia) => (
                      <TableRow key={advertencia.idAdvertencia} hover>
                        <TableCell>#{advertencia.idViaje}</TableCell>
                        <TableCell>{advertencia.nombreZona ?? '—'}</TableCell>
                        <TableCell>{advertencia.tipoZona ?? '—'}</TableCell>
                        <TableCell align="right">
                          {advertencia.velocidadMaximaKmh ?? '—'}
                        </TableCell>
                        <TableCell>
                          {advertencia.mensaje ?? '—'}
                        </TableCell>
                        <TableCell>
                          {formatearFechaHora(advertencia.fechaAdvertencia)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>

              <TablePagination
                component="div"
                count={advertencias.length}
                page={paginaActual}
                onPageChange={cambiarPagina}
                rowsPerPage={filasPorPagina}
                onRowsPerPageChange={cambiarFilasPorPagina}
                rowsPerPageOptions={[5, 10, 25]}
                labelRowsPerPage="Filas por página:"
                labelDisplayedRows={({ from, to, count }) =>
                  `${from}–${to} de ${count !== -1 ? count : `más de ${to}`}`
                }
                getItemAriaLabel={(tipo) => {
                  if (tipo === 'first') return 'Primera página';
                  if (tipo === 'last') return 'Última página';
                  if (tipo === 'next') return 'Página siguiente';
                  if (tipo === 'previous') return 'Página anterior';
                  return tipo;
                }}
                sx={{ mt: 1 }}
              />
            </>
          )}
        </>
      )}
    </Box>
  );
}
