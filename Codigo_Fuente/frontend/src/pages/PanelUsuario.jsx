import { useEffect, useState } from 'react';
import estacionService from '../services/estacionService';
import mapaService from '../services/mapaService';
import MapaGeoespacial from '../components/mapa/MapaGeoespacial';
import { CENTRO_SANTIAGO } from '../utils/geo';
import { getErrorMessage } from '../http-common';
import {
  Alert,
  Box,
  Button,
  InputAdornment,
  LinearProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import './PanelUsuario.css';

const CAPAS_VACIAS = {
  estaciones: null,
  areasOperacion: null,
  zonasVelocidadReducida: null,
};

function PanelUsuario() {
  const [estacionesDisponibles, setEstacionesDisponibles] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [busqueda, setBusqueda] = useState('');

  const [capasMapa, setCapasMapa] = useState(null);
  const [cargandoMapa, setCargandoMapa] = useState(true);
  const [avisoMapa, setAvisoMapa] = useState('');

  const [pagina, setPagina] = useState(0);
  const [filasPorPagina, setFilasPorPagina] = useState(10);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function cargarEstacionesDisponibles() {
      setCargando(true);
      setError(null);

      try {
        const { data } = await estacionService.getDisponibilidad();

        if (!controller.signal.aborted) {
          setEstacionesDisponibles(Array.isArray(data) ? data : []);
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

    cargarEstacionesDisponibles();
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    const controller = new AbortController();

    async function cargarCapasMapa() {
      setCargandoMapa(true);
      setAvisoMapa('');

      try {
        const capas = await mapaService.getCapas(controller.signal);

        if (controller.signal.aborted) return;

        setCapasMapa({
          estaciones: capas?.estaciones ?? null,
          areasOperacion: capas?.areasOperacion ?? null,
          zonasVelocidadReducida: capas?.zonasVelocidadReducida ?? null,
        });
      } catch {
        if (controller.signal.aborted) return;

        try {
          const estacionesGeoJson = await mapaService.getEstacionesGeoJson(
            controller.signal,
          );

          if (controller.signal.aborted) return;

          setCapasMapa({
            ...CAPAS_VACIAS,
            estaciones: estacionesGeoJson,
          });
          setAvisoMapa(
            'No se pudieron cargar todas las capas del mapa. Se muestran solo las estaciones disponibles.',
          );
        } catch {
          if (controller.signal.aborted) return;

          setCapasMapa(null);
          setAvisoMapa(
            'No se pudo cargar la información del mapa en este momento. La tabla de estaciones sigue disponible.',
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setCargandoMapa(false);
        }
      }
    }

    cargarCapasMapa();
    return () => controller.abort();
  }, [revision]);

  const estacionesFiltradas = estacionesDisponibles.filter((estacion) =>
    estacion.nombreEstacion
      .toLowerCase()
      .includes(busqueda.trim().toLowerCase()),
  );

  const totalBicicletas = estacionesDisponibles.reduce(
    (total, estacion) => total + estacion.cantidadBicicletas,
    0,
  );

  const totalScooters = estacionesDisponibles.reduce(
    (total, estacion) => total + estacion.cantidadScooters,
    0,
  );

  const resumen = [
    {
      titulo: 'Estaciones con disponibilidad',
      valor: estacionesDisponibles.length,
    },
    {
      titulo: 'Bicicletas disponibles',
      valor: totalBicicletas,
    },
    {
      titulo: 'Scooters disponibles',
      valor: totalScooters,
    },
  ];

  const totalPaginas = Math.max(
    1,
    Math.ceil(estacionesFiltradas.length / filasPorPagina),
  );
  const paginaActual = Math.min(pagina, totalPaginas - 1);
  const estacionesPaginadas = estacionesFiltradas.slice(
    paginaActual * filasPorPagina,
    (paginaActual + 1) * filasPorPagina,
  );

  const actualizarDatos = () => {
    setRevision((valor) => valor + 1);
  };

  const cambiarBusqueda = (event) => {
    setBusqueda(event.target.value);
    setPagina(0);
  };

  const cambiarPagina = (evento, nuevaPagina) => {
    setPagina(nuevaPagina);
  };

  const cambiarFilasPorPagina = (evento) => {
    const valor = Number.parseInt(evento.target.value, 10);
    setFilasPorPagina(Number.isNaN(valor) ? 10 : valor);
    setPagina(0);
  };

  const actualizando = cargando || cargandoMapa;

  return (
    <div className="panel-usuario">
      <header className="panel-usuario__encabezado">
        <p className="panel-usuario__marca">
          Bici &amp; Scoot · Portal de usuario
        </p>

        <h1>Encuentra tu próxima estación</h1>

        <p className="panel-usuario__descripcion">
          Bicicletas y scooters disponibles por estación.
        </p>
      </header>

      <section
        className="panel-usuario__mapa"
        aria-label="Mapa de estaciones, área de operación y zonas de velocidad reducida"
      >
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1,
            flexWrap: 'wrap',
            mb: 1.5,
          }}
        >
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              Mapa de la red
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Estaciones, área de operación y zonas de velocidad reducida.
            </Typography>
          </Box>
        </Box>

        {cargandoMapa && (
          <LinearProgress
            aria-label="Cargando capas del mapa"
            sx={{ mb: 1.5 }}
          />
        )}

        {avisoMapa && (
          <Alert severity="info" sx={{ mb: 1.5 }}>
            {avisoMapa}
          </Alert>
        )}

        <MapaGeoespacial
          centro={CENTRO_SANTIAGO}
          zoom={13}
          altura={420}
          capasGeoJson={capasMapa ?? CAPAS_VACIAS}
        />
      </section>

      {!cargando && !error && (
        <section
          className="panel-usuario__resumen"
          aria-label="Resumen de disponibilidad"
        >
          {resumen.map((dato) => (
            <Paper
              key={dato.titulo}
              variant="outlined"
              className="panel-usuario__tarjeta"
            >
              <p className="panel-usuario__etiqueta">{dato.titulo}</p>
              <p className="panel-usuario__valor">{dato.valor}</p>
            </Paper>
          ))}
        </section>
      )}

      <Box
        className="panel-usuario__acciones"
        sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}
      >
        <TextField
          className="panel-usuario__busqueda"
          label="Buscar estación"
          placeholder="Por ejemplo: Plaza de Armas"
          type="search"
          value={busqueda}
          onChange={cambiarBusqueda}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon color="action" />
                </InputAdornment>
              ),
            },
          }}
        />
        <Button
          variant="outlined"
          startIcon={<RefreshIcon />}
          onClick={actualizarDatos}
          disabled={actualizando}
        >
          {actualizando ? 'Actualizando…' : 'Actualizar'}
        </Button>
      </Box>

      {cargando && (
        <Box role="status" sx={{ my: 3 }}>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ mb: 1 }}
          >
            Cargando estaciones…
          </Typography>

          <LinearProgress aria-label="Cargando estaciones" />
        </Box>
      )}

      {error && (
        <Alert severity="error" sx={{ my: 2 }}>
          {error}
        </Alert>
      )}

      {!cargando && !error && estacionesFiltradas.length === 0 && (
        <Alert severity="info" sx={{ mt: 2 }}>
          {busqueda.trim()
            ? 'No se encontraron estaciones con ese nombre.'
            : 'No hay estaciones disponibles en este momento.'}
        </Alert>
      )}

      {!cargando && !error && estacionesFiltradas.length > 0 && (
        <>
          <TableContainer
            component={Paper}
            className="panel-usuario__tabla"
            sx={{ mt: 2 }}
          >
            <Table aria-label="Disponibilidad de estaciones">
              <TableHead sx={{ bgcolor: 'action.hover' }}>
                <TableRow>
                  <TableCell>ID</TableCell>
                  <TableCell>Estación</TableCell>
                  <TableCell align="right">Bicicletas</TableCell>
                  <TableCell align="right">Scooters</TableCell>
                  <TableCell align="right">Batería promedio (%)</TableCell>
                </TableRow>
              </TableHead>

              <TableBody>
                {estacionesPaginadas.map((estacion) => (
                  <TableRow key={estacion.idEstacion} hover>
                    <TableCell>{estacion.idEstacion}</TableCell>
                    <TableCell>{estacion.nombreEstacion}</TableCell>
                    <TableCell align="right">
                      {estacion.cantidadBicicletas}
                    </TableCell>
                    <TableCell align="right">
                      {estacion.cantidadScooters}
                    </TableCell>
                    <TableCell align="right">
                      {estacion.bateriaPromedio ?? '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          <TablePagination
            component="div"
            count={estacionesFiltradas.length}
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
    </div>
  );
}

export default PanelUsuario;
