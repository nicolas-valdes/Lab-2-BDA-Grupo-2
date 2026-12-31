import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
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
import MapIcon from '@mui/icons-material/Map';
import viajeService from '../../services/viajeService';
import mapaService from '../../services/mapaService';
import MapaGeoespacial from '../../components/mapa/MapaGeoespacial';
import { getErrorMessage } from '../../http-common';
import {
  CENTRO_SANTIAGO,
  formatearDistancia,
  obtenerPuntosTrayectoria,
} from '../../utils/geo';
import { formatearFechaHora } from '../../utils/formato';

const moneda = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 2,
});

const columnas = [
  'Viaje',
  'Vehículo',
  'Origen',
  'Destino',
  'Inicio',
  'Fin',
  'Minutos',
  'Distancia',
  'Costo',
  'Estado',
  'Acciones',
];

export default function HistorialPage() {
  const [viajes, setViajes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  const [capasMapa, setCapasMapa] = useState(null);

  const [pagina, setPagina] = useState(0);
  const [filasPorPagina, setFilasPorPagina] = useState(10);

  const [viajeRuta, setViajeRuta] = useState(null);
  const [trayectoria, setTrayectoria] = useState(null);
  const [cargandoRuta, setCargandoRuta] = useState(false);
  const [errorRuta, setErrorRuta] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function cargar() {
      setCargando(true);
      setError('');

      try {
        const data = await viajeService.getHistorial(50, controller.signal);
        if (!controller.signal.aborted) {
          setViajes(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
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

  useEffect(() => {
    const controller = new AbortController();

    async function cargarCapas() {
      try {
        const capas = await mapaService.getCapas(controller.signal);
        if (!controller.signal.aborted) {
          setCapasMapa({
            areasOperacion: capas?.areasOperacion ?? null,
            zonasVelocidadReducida: capas?.zonasVelocidadReducida ?? null,
          });
        }
      } catch {
        if (!controller.signal.aborted) {
          setCapasMapa(null);
        }
      }
    }

    cargarCapas();
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (!viajeRuta) return undefined;

    const controller = new AbortController();

    async function cargarTrayectoria() {
      setCargandoRuta(true);
      setTrayectoria(null);
      setErrorRuta('');

      try {
        const data = await viajeService.getTrayectoria(
          viajeRuta.idViaje,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setTrayectoria(data ?? null);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setErrorRuta(getErrorMessage(err));
        }
      } finally {
        if (!controller.signal.aborted) {
          setCargandoRuta(false);
        }
      }
    }

    cargarTrayectoria();
    return () => controller.abort();
  }, [viajeRuta]);

  const totalPaginas = Math.max(
    1,
    Math.ceil(viajes.length / filasPorPagina),
  );
  const paginaActual = Math.min(pagina, totalPaginas - 1);
  const viajesPaginados = viajes.slice(
    paginaActual * filasPorPagina,
    (paginaActual + 1) * filasPorPagina,
  );

  const cambiarPagina = (evento, nuevaPagina) => {
    setPagina(nuevaPagina);
  };

  const cambiarFilasPorPagina = (evento) => {
    const valor = Number.parseInt(evento.target.value, 10);
    setFilasPorPagina(Number.isNaN(valor) ? 10 : valor);
    setPagina(0);
  };

  const abrirRuta = (viaje) => {
    setViajeRuta(viaje);
  };

  const cerrarRuta = () => {
    setViajeRuta(null);
    setTrayectoria(null);
    setErrorRuta('');
  };

  const puntosTrayectoria = obtenerPuntosTrayectoria(trayectoria);
  const tieneTrayectoriaValida = puntosTrayectoria.length >= 2;
  const centroRuta = puntosTrayectoria[0] ?? CENTRO_SANTIAGO;
  const capasDialogo = {
    areasOperacion: capasMapa?.areasOperacion ?? null,
    zonasVelocidadReducida: capasMapa?.zonasVelocidadReducida ?? null,
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
            Mi historial
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            Últimos 50 viajes.
          </Typography>
        </Box>

        <Button
          startIcon={<RefreshIcon />}
          variant="outlined"
          disabled={cargando}
          onClick={() => setRevision((valor) => valor + 1)}
        >
          Actualizar
        </Button>
      </Box>

      {cargando && <LinearProgress aria-label="Cargando historial" />}
      {error && <Alert severity="error">{error}</Alert>}

      {!cargando && !error && viajes.length === 0 && (
        <Alert severity="info">Todavía no tienes viajes registrados.</Alert>
      )}

      {!cargando && !error && viajes.length > 0 && (
        <>
          <TableContainer
            component={Paper}
            variant="outlined"
            sx={{ borderRadius: 3 }}
          >
            <Table sx={{ minWidth: 1250 }} aria-label="Historial de viajes">
              <TableHead sx={{ bgcolor: 'action.hover' }}>
                <TableRow>
                  {columnas.map((columna) => (
                    <TableCell key={columna} sx={{ fontWeight: 700 }}>
                      {columna}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>

              <TableBody>
                {viajesPaginados.map((viaje) => (
                  <TableRow key={viaje.idViaje} hover>
                    <TableCell>#{viaje.idViaje}</TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {viaje.codigoVehiculo}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {viaje.tipoVehiculo}
                      </Typography>
                    </TableCell>
                    <TableCell>{viaje.estacionOrigen}</TableCell>
                    <TableCell>{viaje.estacionDestino ?? '—'}</TableCell>
                    <TableCell>
                      {formatearFechaHora(viaje.fechaInicio)}
                    </TableCell>
                    <TableCell>
                      {formatearFechaHora(viaje.fechaFin)}
                    </TableCell>
                    <TableCell>{viaje.minutosViaje ?? '—'}</TableCell>
                    <TableCell>
                      {formatearDistancia(viaje.distanciaMetros)}
                    </TableCell>
                    <TableCell>
                      {viaje.costo == null ? '—' : moneda.format(viaje.costo)}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={viaje.estadoViaje}
                        color={
                          viaje.estadoViaje === 'Activo'
                            ? 'primary'
                            : viaje.estadoViaje === 'Finalizado'
                              ? 'success'
                              : 'default'
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<MapIcon />}
                        onClick={() => abrirRuta(viaje)}
                        disabled={viaje.estadoViaje !== 'Finalizado'}
                      >
                        Ver ruta
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          <TablePagination
            component="div"
            count={viajes.length}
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

      <Dialog
        open={Boolean(viajeRuta)}
        onClose={cerrarRuta}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>
          {viajeRuta
            ? `Ruta del viaje #${viajeRuta.idViaje}`
            : 'Ruta del viaje'}
        </DialogTitle>

        <DialogContent dividers>
          {cargandoRuta && (
            <LinearProgress aria-label="Cargando trayectoria del viaje" />
          )}

          {errorRuta && (
            <Alert severity="error" sx={{ my: 1 }}>
              {errorRuta}
            </Alert>
          )}

          {!cargandoRuta && !errorRuta && tieneTrayectoriaValida && (
            <Box sx={{ pt: 1 }}>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mb: 1 }}
              >
                {viajeRuta?.estacionOrigen} →{' '}
                {viajeRuta?.estacionDestino ?? '—'} ·{' '}
                {formatearDistancia(viajeRuta?.distanciaMetros)}
              </Typography>

              <MapaGeoespacial
                centro={centroRuta}
                zoom={14}
                altura={420}
                capasGeoJson={capasDialogo}
                trayectoria={trayectoria}
              />
            </Box>
          )}

          {!cargandoRuta && !errorRuta && !tieneTrayectoriaValida && viajeRuta && (
            <Alert severity="info" sx={{ my: 1 }}>
              No hay trayectoria disponible para este viaje.
            </Alert>
          )}
        </DialogContent>

        <DialogActions>
          <Button onClick={cerrarRuta}>Cerrar</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
