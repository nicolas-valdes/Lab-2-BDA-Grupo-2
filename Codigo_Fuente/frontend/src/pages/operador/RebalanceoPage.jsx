import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  MenuItem,
  Paper,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import RefreshIcon from '@mui/icons-material/Refresh';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import SearchIcon from '@mui/icons-material/Search';
import MapaGeoespacial from '../../components/mapa/MapaGeoespacial';
import estacionService from '../../services/estacionService';
import mapaService from '../../services/mapaService';
import rebalanceoService from '../../services/rebalanceoService';
import ordenRebalanceoService from '../../services/ordenRebalanceoService';
import usuarioService from '../../services/usuarioService';
import tipoVehiculoService from '../../services/tipoVehiculoService';
import { formatearFechaHora } from '../../utils/formato';
import {
  formatearDistancia,
  obtenerPuntosTrayectoria,
} from '../../utils/geo';
import { getErrorMessage } from '../../http-common';

function idDe(objeto) {
  const id = objeto.idEstacion ?? objeto.id_estacion;
  return id === null || id === undefined ? null : String(id);
}

function normalizarDisponibilidad(item) {
  const id = idDe(item);

  return {
    id,
    nombre:
      item.nombreEstacion ??
      item.nombre_estacion ??
      `Estación #${id}`,
    cantidadBicicletas: Number(
      item.cantidadBicicletas ?? item.cantidad_bicicletas ?? 0
    ),
    cantidadScooters: Number(
      item.cantidadScooters ?? item.cantidad_scooters ?? 0
    ),
  };
}

function normalizarEstacion(estacion, disponibilidad) {
  const id = idDe(estacion);
  const capacidad = estacion.capacidad ?? null;
  const ocupacion =
    estacion.ocupacion ??
    estacion.ocupacionActual ??
    estacion.vehiculosAsignados ??
    null;
  const activa =
    estacion.estacionActiva ?? estacion.estacion_activa ?? null;
  const bicicletas =
    estacion.cantidadBicicletas ?? disponibilidad?.cantidadBicicletas ?? null;
  const scooters =
    estacion.cantidadScooters ?? disponibilidad?.cantidadScooters ?? null;

  return {
    id,
    nombre:
      estacion.nombreEstacion ??
      estacion.nombre_estacion ??
      `Estación #${id}`,
    latitud: estacion.latitud ?? null,
    longitud: estacion.longitud ?? null,
    capacidad: capacidad === null ? null : Number(capacidad),
    ocupacion: ocupacion === null ? null : Number(ocupacion),
    activa:
      activa === null
        ? null
        : activa === true || activa === 'true',
    disponibles:
      bicicletas !== null && scooters !== null ? bicicletas + scooters : null,
    bicicletas,
    scooters,
  };
}

function disponiblesPorTipo(estacion, tipo) {
  if (!tipo) return estacion.disponibles;
  if (tipo.nombreTipoVehiculo === 'Bicicleta') return estacion.bicicletas;
  if (tipo.nombreTipoVehiculo === 'Scooter') return estacion.scooters;
  return null;
}

function nombreVehiculos(tipo) {
  return tipo ? `${tipo.nombreTipoVehiculo.toLowerCase()}s` : 'vehículos';
}

function tiposTrasladados(orden) {
  const partes = [];
  const bicicletas = Number(orden.cantidadBicicletas ?? 0);
  const scooters = Number(orden.cantidadScooters ?? 0);

  if (bicicletas > 0) {
    partes.push(`${bicicletas} ${bicicletas === 1 ? 'bicicleta' : 'bicicletas'}`);
  }
  if (scooters > 0) {
    partes.push(`${scooters} ${scooters === 1 ? 'scooter' : 'scooters'}`);
  }

  return partes.length > 0 ? partes.join(' · ') : '—';
}

function desdeDisponibilidad(item) {
  return {
    id: item.id,
    nombre: item.nombre,
    latitud: null,
    longitud: null,
    capacidad: null,
    ocupacion: null,
    activa: null,
    disponibles:
      item.cantidadBicicletas + item.cantidadScooters,
    bicicletas: item.cantidadBicicletas,
    scooters: item.cantidadScooters,
  };
}

function normalizarSugerencia(data) {
  if (!data || typeof data !== 'object') return null;

  return {
    idEstacionOrigen: data.idEstacionOrigen ?? data.id_estacion_origen ?? null,
    nombreEstacionOrigen:
      data.nombreEstacionOrigen ?? data.nombre_estacion_origen ?? '—',
    idEstacionDestino:
      data.idEstacionDestino ?? data.id_estacion_destino ?? null,
    nombreEstacionDestino:
      data.nombreEstacionDestino ?? data.nombre_estacion_destino ?? '—',
    disponiblesTipoOrigen:
      data.disponiblesTipoOrigen ?? data.disponibles_tipo_origen ?? null,
    cupoLibreDestino:
      data.cupoLibreDestino ?? data.cupo_libre_destino ?? null,
    distanciaMetros: data.distanciaMetros ?? data.distancia_metros ?? null,
    rutaGeoJson: data.rutaGeoJson ?? data.ruta_geojson ?? null,
  };
}

function posicionDeEstacion(estacion) {
  if (!estacion) return null;
  const lat = Number(estacion.latitud);
  const lng = Number(estacion.longitud);
  if (
    estacion.latitud === null ||
    estacion.latitud === undefined ||
    estacion.longitud === null ||
    estacion.longitud === undefined ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return null;
  }
  return [lat, lng];
}

export default function RebalanceoPage() {
  const { usuario } = useOutletContext() ?? {};
  const idOperador = usuario?.idUsuario ?? null;

  const [estaciones, setEstaciones] = useState([]);
  const [capasMapa, setCapasMapa] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [exito, setExito] = useState('');

  const [modo, setModo] = useState('manual');

  const [origenId, setOrigenId] = useState('');
  const [destinoId, setDestinoId] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [tipos, setTipos] = useState([]);
  const [tipoId, setTipoId] = useState('');
  const [enviando, setEnviando] = useState(false);

  const [buscandoSugerencia, setBuscandoSugerencia] = useState(false);
  const [sugerencia, setSugerencia] = useState(null);
  const [ejecutandoInteligente, setEjecutandoInteligente] = useState(false);

  const [ordenes, setOrdenes] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [cargandoOrdenes, setCargandoOrdenes] = useState(true);
  const [errorOrdenes, setErrorOrdenes] = useState('');

  const [paginaOrdenes, setPaginaOrdenes] = useState(0);
  const [filasOrdenes, setFilasOrdenes] = useState(10);
  const montadoRef = useRef(true);

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  const cargar = useCallback(async (signal) => {
    setCargando(true);
    setError('');
    setAviso('');

    const [resEstaciones, resDisponibilidad, resCapas] =
      await Promise.allSettled([
        estacionService.getAll(signal),
        estacionService.getDisponibilidad(),
        mapaService.getCapas(signal),
      ]);

    if (!montadoRef.current || signal?.aborted) {
      return;
    }

    if (resCapas.status === 'fulfilled' && resCapas.value) {
      setCapasMapa(resCapas.value);
    }

    try {
      const disponibilidad =
        resDisponibilidad.status === 'fulfilled' &&
        Array.isArray(resDisponibilidad.value.data)
          ? resDisponibilidad.value.data.map(normalizarDisponibilidad)
          : [];

      const mapa = new Map(
        disponibilidad.map((item) => [item.id, item])
      );

      if (
        resEstaciones.status === 'fulfilled' &&
        Array.isArray(resEstaciones.value.data)
      ) {
        setEstaciones(
          resEstaciones.value.data.map((estacion) =>
            normalizarEstacion(
              estacion,
              mapa.get(idDe(estacion))
            )
          )
        );

        if (resDisponibilidad.status === 'rejected') {
          setAviso(
            'No se pudo cargar la disponibilidad. Se muestran los datos base de las estaciones.'
          );
        }
      } else if (disponibilidad.length > 0) {
        setEstaciones(disponibilidad.map(desdeDisponibilidad));
        setAviso(
          'Algunos datos de las estaciones no están disponibles. Solo se muestran estaciones con vehículos disponibles.'
        );
      } else {
        const motivo =
          resEstaciones.status === 'rejected'
            ? resEstaciones.reason
            : resDisponibilidad.reason;

        setError(getErrorMessage(motivo));
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      if (montadoRef.current && !signal?.aborted) {
        setCargando(false);
      }
    }
  }, []);

  const cargarOrdenes = useCallback(async () => {
    setCargandoOrdenes(true);
    setErrorOrdenes('');

    try {
      const { data } = await ordenRebalanceoService.getAll();
      if (!montadoRef.current) return;
      setOrdenes(Array.isArray(data) ? data : []);
    } catch (err) {
      if (!montadoRef.current) return;
      setErrorOrdenes(getErrorMessage(err));
    } finally {
      if (montadoRef.current) {
        setCargandoOrdenes(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    cargar(controller.signal);
    return () => {
      controller.abort();
    };
  }, [cargar]);

  useEffect(() => {
    let activo = true;

    cargarOrdenes();

    usuarioService
      .getAll()
      .then(({ data }) => {
        if (activo) {
          setUsuarios(Array.isArray(data) ? data : []);
        }
      })
      .catch(() => {
        if (activo) {
          setUsuarios([]);
        }
      });

    return () => {
      activo = false;
    };
  }, [cargarOrdenes]);

  useEffect(() => {
    let activo = true;

    tipoVehiculoService
      .getAll()
      .then(({ data }) => {
        if (activo) {
          setTipos(Array.isArray(data) ? data : []);
        }
      })
      .catch(() => {
        if (activo) {
          setTipos([]);
        }
      });

    return () => {
      activo = false;
    };
  }, []);

  const ordenesPaginadas = useMemo(() => {
    const inicio = paginaOrdenes * filasOrdenes;
    return ordenes.slice(inicio, inicio + filasOrdenes);
  }, [ordenes, paginaOrdenes, filasOrdenes]);

  const nombreEstacion = (id) =>
    estaciones.find((estacion) => estacion.id === String(id))
      ?.nombre ?? `#${id}`;

  const nombreOperador = (id) =>
    usuarios.find(
      (usuarioItem) => String(usuarioItem.idUsuario) === String(id)
    )?.nombreUsuario ?? `Operador #${id}`;

  const origen = useMemo(
    () => estaciones.find((estacion) => estacion.id === origenId) ?? null,
    [estaciones, origenId]
  );

  const destino = useMemo(
    () => estaciones.find((estacion) => estacion.id === destinoId) ?? null,
    [estaciones, destinoId]
  );

  const tipoElegido =
    tipos.find((tipo) => String(tipo.idTipoVehiculo) === tipoId) ?? null;

  const cupoDestino =
    destino &&
    destino.capacidad !== null &&
    destino.ocupacion !== null
      ? Math.max(0, destino.capacidad - destino.ocupacion)
      : null;

  const capasVisiblesMapa = useMemo(() => {
    if (!capasMapa) return {};
    return {
      estaciones: capasMapa.estaciones,
      areasOperacion: capasMapa.areasOperacion,
    };
  }, [capasMapa]);

  const trayectoriaMapa = useMemo(() => {
    if (modo === 'inteligente' && sugerencia) {
      if (obtenerPuntosTrayectoria(sugerencia.rutaGeoJson).length >= 2) {
        return sugerencia.rutaGeoJson;
      }
      const origenSugerido = estaciones.find(
        (estacion) => estacion.id === String(sugerencia.idEstacionOrigen)
      );
      const posOrigen = posicionDeEstacion(origenSugerido);
      const posDestino = posicionDeEstacion(destino);
      if (posOrigen && posDestino) {
        return [posOrigen, posDestino];
      }
    }

    if (modo === 'manual' && origen && destino) {
      const posOrigen = posicionDeEstacion(origen);
      const posDestino = posicionDeEstacion(destino);
      if (posOrigen && posDestino) {
        return [posOrigen, posDestino];
      }
    }

    return null;
  }, [modo, sugerencia, estaciones, origen, destino]);

  const marcadoresMapa = useMemo(() => {
    const lista = [];

    if (modo === 'inteligente') {
      if (sugerencia) {
        const puntosRuta = obtenerPuntosTrayectoria(sugerencia.rutaGeoJson);
        const origenSugerido = estaciones.find(
          (estacion) => estacion.id === String(sugerencia.idEstacionOrigen)
        );
        const posOrigen =
          posicionDeEstacion(origenSugerido) ?? puntosRuta[0] ?? null;
        const posDestino =
          posicionDeEstacion(destino) ??
          puntosRuta[puntosRuta.length - 1] ??
          null;

        if (posOrigen) {
          lista.push({
            posicion: posOrigen,
            etiqueta: `Origen sugerido: ${sugerencia.nombreEstacionOrigen}`,
            color: '#f59e0b',
            radio: 10,
          });
        }
        if (posDestino) {
          lista.push({
            posicion: posDestino,
            etiqueta: `Destino: ${sugerencia.nombreEstacionDestino}`,
            color: '#0f766e',
            radio: 10,
          });
        }
      } else if (destino) {
        const posDestino = posicionDeEstacion(destino);
        if (posDestino) {
          lista.push({
            posicion: posDestino,
            etiqueta: `Destino con déficit: ${destino.nombre}`,
            color: '#0f766e',
            radio: 10,
          });
        }
      }
    } else {
      const posOrigen = posicionDeEstacion(origen);
      const posDestino = posicionDeEstacion(destino);
      if (posOrigen) {
        lista.push({
          posicion: posOrigen,
          etiqueta: `Origen: ${origen.nombre}`,
          color: '#f59e0b',
          radio: 9,
        });
      }
      if (posDestino) {
        lista.push({
          posicion: posDestino,
          etiqueta: `Destino: ${destino.nombre}`,
          color: '#0f766e',
          radio: 9,
        });
      }
    }

    return lista;
  }, [modo, sugerencia, estaciones, origen, destino]);

  const validarManual = () => {
    if (!idOperador) {
      return 'No se pudo identificar al operador. Inicia sesión nuevamente.';
    }

    if (!origen || !destino) {
      return 'Selecciona la estación de origen y la de destino.';
    }

    if (origen.id === destino.id) {
      return 'Las estaciones de origen y destino deben ser diferentes.';
    }

    if (!tipoElegido) {
      return 'Selecciona el tipo de vehículo a trasladar.';
    }

    const numero = Number(cantidad);

    if (!Number.isInteger(numero) || numero <= 0) {
      return 'La cantidad de vehículos debe ser un entero mayor que cero.';
    }

    const disponiblesOrigen = disponiblesPorTipo(origen, tipoElegido);

    if (disponiblesOrigen !== null && numero > disponiblesOrigen) {
      return `La estación de origen solo tiene ${disponiblesOrigen} ${nombreVehiculos(tipoElegido)} disponibles.`;
    }

    if (destino.activa === false) {
      return 'La estación de destino está inactiva.';
    }

    if (cupoDestino !== null && numero > cupoDestino) {
      return `La estación de destino solo tiene ${cupoDestino} cupos libres.`;
    }

    return '';
  };

  const validarInteligente = () => {
    if (!idOperador) {
      return 'No se pudo identificar al operador. Inicia sesión nuevamente.';
    }

    if (!destino) {
      return 'Selecciona la estación con déficit (destino).';
    }

    if (destino.activa === false) {
      return 'La estación de destino está inactiva.';
    }

    if (!tipoElegido) {
      return 'Selecciona el tipo de vehículo a trasladar.';
    }

    const numero = Number(cantidad);

    if (!Number.isInteger(numero) || numero <= 0) {
      return 'La cantidad de vehículos debe ser un entero mayor que cero.';
    }

    if (cupoDestino !== null && numero > cupoDestino) {
      return `La estación de destino solo tiene ${cupoDestino} cupos libres.`;
    }

    return '';
  };

  const enviarManual = async () => {
    const mensaje = validarManual();

    if (mensaje) {
      setError(mensaje);
      return;
    }

    setEnviando(true);
    setError('');
    setExito('');

    try {
      await rebalanceoService.ejecutar({
        idEstacionOrigen: Number(origen.id),
        idEstacionDestino: Number(destino.id),
        cantidadVehiculos: Number(cantidad),
        idTipoVehiculo: Number(tipoElegido.idTipoVehiculo),
      });

      setExito(
        `Se trasladaron ${cantidad} ${nombreVehiculos(tipoElegido)} de ${origen.nombre} a ${destino.nombre}.`
      );
      setCantidad('1');
      await cargar();
      await cargarOrdenes();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setEnviando(false);
    }
  };

  const buscarSugerencia = async () => {
    const mensaje = validarInteligente();

    if (mensaje) {
      setError(mensaje);
      return;
    }

    setBuscandoSugerencia(true);
    setError('');
    setExito('');
    setSugerencia(null);

    try {
      const { data } = await rebalanceoService.sugerir(
        Number(destino.id),
        Number(tipoElegido.idTipoVehiculo),
        Number(cantidad)
      );

      setSugerencia(normalizarSugerencia(data));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBuscandoSugerencia(false);
    }
  };

  const ejecutarInteligente = async () => {
    const mensaje = validarInteligente();

    if (mensaje) {
      setError(mensaje);
      return;
    }

    setEjecutandoInteligente(true);
    setError('');
    setExito('');

    try {
      const { data } = await rebalanceoService.ejecutarInteligente({
        idEstacionDestino: Number(destino.id),
        idTipoVehiculo: Number(tipoElegido.idTipoVehiculo),
        cantidadVehiculos: Number(cantidad),
      });

      const idOrden = data?.idOrden ?? data?.id_orden;
      const origenNombre =
        data?.nombreEstacionOrigen ??
        data?.nombre_estacion_origen ??
        sugerencia?.nombreEstacionOrigen ??
        'origen óptimo';
      const destinoNombre =
        data?.nombreEstacionDestino ??
        data?.nombre_estacion_destino ??
        destino.nombre;
      const metros =
        data?.distanciaTrasladoMetros ??
        data?.distancia_traslado_metros ??
        sugerencia?.distanciaMetros ??
        null;

      setExito(
        `Rebalanceo inteligente ejecutado${idOrden ? ` (Orden #${idOrden})` : ''}: ${cantidad} ${nombreVehiculos(tipoElegido)} desde ${origenNombre} hacia ${destinoNombre}${metros !== null ? ` (${formatearDistancia(metros)})` : ''}.`
      );
      setSugerencia(null);
      setCantidad('1');
      await cargar();
      await cargarOrdenes();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setEjecutandoInteligente(false);
    }
  };

  const cambiarModo = (_, nuevoModo) => {
    setModo(nuevoModo);
    setError('');
    setExito('');
    setSugerencia(null);
  };

  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 700 }} gutterBottom>
        Rebalanceo
      </Typography>

      <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
        Traslado de vehículos entre estaciones en modo manual o inteligente
        (PostGIS).
      </Typography>

      {!idOperador && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          No se identificó al operador.
        </Alert>
      )}

      {aviso && (
        <Alert
          severity="warning"
          sx={{ mb: 2 }}
          onClose={() => setAviso('')}
        >
          {aviso}
        </Alert>
      )}

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          onClose={() => setError('')}
        >
          {error}
        </Alert>
      )}

      {exito && (
        <Alert
          severity="success"
          sx={{ mb: 2 }}
          onClose={() => setExito('')}
        >
          {exito}
        </Alert>
      )}

      {cargando ? (
        <Box sx={{ py: 6, display: 'flex', justifyContent: 'center' }}>
          <CircularProgress />
        </Box>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              md: '1.15fr 1fr',
            },
            gap: 2,
          }}
        >
          <Paper variant="outlined" sx={{ p: 3 }}>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 2,
                mb: 1,
              }}
            >
              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                Nueva orden
              </Typography>

              <Button
                size="small"
                startIcon={<RefreshIcon />}
                onClick={() => cargar()}
                disabled={cargando}
              >
                Actualizar
              </Button>
            </Box>

            <Tabs
              value={modo}
              onChange={cambiarModo}
              sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
            >
              <Tab
                value="manual"
                label="Manual"
                icon={<SwapHorizIcon fontSize="small" />}
                iconPosition="start"
              />
              <Tab
                value="inteligente"
                label="Inteligente (PostGIS)"
                icon={<AutoFixHighIcon fontSize="small" />}
                iconPosition="start"
              />
            </Tabs>

            <Box sx={{ display: 'grid', gap: 2 }}>
              {modo === 'manual' && (
                <TextField
                  select
                  fullWidth
                  label="Estación de origen"
                  value={origenId}
                  onChange={(event) => setOrigenId(event.target.value)}
                >
                  <MenuItem value="">Selecciona una estación</MenuItem>
                  {estaciones.map((estacion) => (
                    <MenuItem key={estacion.id} value={estacion.id}>
                      {estacion.nombre}
                      {estacion.disponibles !== null
                        ? ` · ${estacion.disponibles} disponibles (${estacion.bicicletas} bicis, ${estacion.scooters} scooters)`
                        : ''}
                    </MenuItem>
                  ))}
                </TextField>
              )}

              <TextField
                select
                fullWidth
                label={
                  modo === 'inteligente'
                    ? 'Estación con déficit (destino)'
                    : 'Estación de destino'
                }
                value={destinoId}
                onChange={(event) => {
                  setDestinoId(event.target.value);
                  setSugerencia(null);
                }}
              >
                <MenuItem value="">Selecciona una estación</MenuItem>
                {estaciones
                  .filter((estacion) =>
                    modo === 'manual' ? estacion.id !== origenId : true
                  )
                  .map((estacion) => (
                    <MenuItem key={estacion.id} value={estacion.id}>
                      {estacion.nombre}
                      {estacion.capacidad !== null
                        ? ` · ${estacion.ocupacion ?? '—'}/${estacion.capacidad} ocupados`
                        : ''}
                    </MenuItem>
                  ))}
              </TextField>

              <TextField
                select
                fullWidth
                label="Tipo de vehículo"
                value={tipoId}
                onChange={(event) => {
                  setTipoId(event.target.value);
                  setSugerencia(null);
                }}
                required
              >
                <MenuItem value="">Selecciona un tipo</MenuItem>
                {tipos.map((tipo) => (
                  <MenuItem
                    key={tipo.idTipoVehiculo}
                    value={String(tipo.idTipoVehiculo)}
                  >
                    {tipo.nombreTipoVehiculo}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                type="number"
                fullWidth
                label={
                  tipoElegido
                    ? `Cantidad de ${nombreVehiculos(tipoElegido)}`
                    : 'Cantidad de vehículos'
                }
                value={cantidad}
                onChange={(event) => {
                  setCantidad(event.target.value);
                  setSugerencia(null);
                }}
                slotProps={{
                  htmlInput: {
                    min: 1,
                    step: 1,
                  },
                }}
              />

              {modo === 'manual' ? (
                <Button
                  variant="contained"
                  size="large"
                  startIcon={<SwapHorizIcon />}
                  onClick={enviarManual}
                  disabled={enviando || !idOperador}
                >
                  {enviando ? 'Ejecutando…' : 'Ejecutar rebalanceo'}
                </Button>
              ) : (
                <Box sx={{ display: 'grid', gap: 1.5 }}>
                  <Button
                    variant="outlined"
                    size="large"
                    startIcon={<SearchIcon />}
                    onClick={buscarSugerencia}
                    disabled={buscandoSugerencia || ejecutandoInteligente || !idOperador}
                  >
                    {buscandoSugerencia
                      ? 'Buscando estación óptima…'
                      : 'Buscar estación óptima'}
                  </Button>

                  {sugerencia && (
                    <Paper
                      variant="outlined"
                      sx={{
                        p: 2,
                        bgcolor: 'rgba(15, 118, 110, 0.05)',
                        borderColor: 'primary.main',
                      }}
                    >
                      <Typography
                        variant="subtitle2"
                        color="primary"
                        sx={{ fontWeight: 700, mb: 1 }}
                      >
                        Estación origen sugerida por PostGIS (más cercana)
                      </Typography>

                      <Box
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                          gap: 1.25,
                        }}
                      >
                        <Box>
                          <Typography variant="caption" color="text.secondary">
                            Origen sugerido
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {sugerencia.nombreEstacionOrigen}
                          </Typography>
                        </Box>

                        <Box>
                          <Typography variant="caption" color="text.secondary">
                            Distancia del traslado
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {formatearDistancia(sugerencia.distanciaMetros)}
                          </Typography>
                        </Box>

                        <Box>
                          <Typography variant="caption" color="text.secondary">
                            Disponibles en origen
                          </Typography>
                          <Typography variant="body2">
                            {sugerencia.disponiblesTipoOrigen ?? '—'}
                          </Typography>
                        </Box>

                        <Box>
                          <Typography variant="caption" color="text.secondary">
                            Cupo libre en destino
                          </Typography>
                          <Typography variant="body2">
                            {sugerencia.cupoLibreDestino ?? cupoDestino ?? '—'}
                          </Typography>
                        </Box>
                      </Box>
                    </Paper>
                  )}

                  <Button
                    variant="contained"
                    size="large"
                    startIcon={<AutoFixHighIcon />}
                    onClick={ejecutarInteligente}
                    disabled={
                      ejecutandoInteligente || buscandoSugerencia || !idOperador
                    }
                  >
                    {ejecutandoInteligente
                      ? 'Ejecutando rebalanceo…'
                      : 'Ejecutar rebalanceo inteligente'}
                  </Button>
                </Box>
              )}
            </Box>
          </Paper>

          <Paper variant="outlined" sx={{ p: 3 }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }} gutterBottom>
              Resumen y mapa de traslado
            </Typography>

            <Box sx={{ display: 'grid', gap: 1.25, mb: 2 }}>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Origen
                </Typography>
                <Typography variant="body2">
                  {modo === 'inteligente'
                    ? sugerencia
                      ? `${sugerencia.nombreEstacionOrigen} · ${sugerencia.disponiblesTipoOrigen ?? '—'} disponibles (${formatearDistancia(sugerencia.distanciaMetros)})`
                      : 'Presiona "Buscar estación óptima" para calcularlo'
                    : origen
                      ? `${origen.nombre} · ${origen.disponibles ?? '—'} disponibles`
                      : 'Sin seleccionar'}
                </Typography>
              </Box>

              <Box>
                <Typography variant="caption" color="text.secondary">
                  Destino
                </Typography>
                <Typography variant="body2">
                  {destino
                    ? `${destino.nombre} · ${destino.ocupacion ?? '—'}/${destino.capacidad ?? '—'} ocupados (cupo libre: ${cupoDestino ?? '—'})`
                    : 'Sin seleccionar'}
                </Typography>
              </Box>

              <Box>
                <Typography variant="caption" color="text.secondary">
                  Operador
                </Typography>
                <Typography variant="body2">
                  {usuario?.nombreUsuario ?? 'No identificado'}
                </Typography>
              </Box>
            </Box>

            <Divider sx={{ my: 2 }} />

            <MapaGeoespacial
              altura={300}
              capasGeoJson={capasVisiblesMapa}
              trayectoria={trayectoriaMapa}
              marcadores={marcadoresMapa}
            />
          </Paper>
        </Box>
      )}

      <Paper variant="outlined" sx={{ mt: 3 }}>
        <Box
          sx={{
            p: 2,
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Historial de órdenes
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Órdenes de rebalanceo manuales e inteligentes registradas.
          </Typography>
        </Box>

        {errorOrdenes && (
          <Alert
            severity="warning"
            sx={{ m: 2 }}
            onClose={() => setErrorOrdenes('')}
          >
            {errorOrdenes}
          </Alert>
        )}

        {cargandoOrdenes ? (
          <Box
            sx={{
              py: 4,
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            <CircularProgress size={28} />
          </Box>
        ) : (
          <>
            <TableContainer>
              <Table sx={{ minWidth: 980 }}>
              <TableHead>
                <TableRow>
                  <TableCell>ID</TableCell>
                  <TableCell>Origen</TableCell>
                  <TableCell>Destino</TableCell>
                  <TableCell align="right">Cantidad</TableCell>
                  <TableCell>Tipo de vehículo</TableCell>
                  <TableCell>Distancia</TableCell>
                  <TableCell>Modo</TableCell>
                  <TableCell>Operador</TableCell>
                  <TableCell>Fecha</TableCell>
                  <TableCell>Estado</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {ordenesPaginadas.map((orden) => {
                  const esInteligente = Boolean(
                    orden.esInteligente ?? orden.es_inteligente
                  );
                  const distanciaMetros =
                    orden.distanciaTrasladoMetros ??
                    orden.distancia_traslado_metros ??
                    null;

                  return (
                    <TableRow key={orden.idOrden} hover>
                      <TableCell>{orden.idOrden}</TableCell>
                      <TableCell>
                        {nombreEstacion(orden.idEstacionOrigen)}
                      </TableCell>
                      <TableCell>
                        {nombreEstacion(orden.idEstacionDestino)}
                      </TableCell>
                      <TableCell align="right">
                        {orden.cantidadVehiculos}
                      </TableCell>
                      <TableCell>{tiposTrasladados(orden)}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        {formatearDistancia(distanciaMetros)}
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          color={esInteligente ? 'primary' : 'default'}
                          variant={esInteligente ? 'filled' : 'outlined'}
                          label={esInteligente ? 'Inteligente' : 'Manual'}
                        />
                      </TableCell>
                      <TableCell>
                        {nombreOperador(orden.idOperador)}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        {formatearFechaHora(orden.fechaOrden)}
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          color={
                            orden.estadoOrden === 'Completada'
                              ? 'success'
                              : 'default'
                          }
                          label={orden.estadoOrden}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}

                {ordenes.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={10}
                      align="center"
                      sx={{ py: 4 }}
                    >
                      <Typography color="text.secondary">
                        No hay órdenes de rebalanceo registradas.
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            </TableContainer>

            <TablePagination
              component="div"
              count={ordenes.length}
              page={paginaOrdenes}
              onPageChange={(_, nuevaPagina) => setPaginaOrdenes(nuevaPagina)}
              rowsPerPage={filasOrdenes}
              onRowsPerPageChange={(event) => {
                setFilasOrdenes(parseInt(event.target.value, 10));
                setPaginaOrdenes(0);
              }}
              rowsPerPageOptions={[5, 10, 25, 50]}
              labelRowsPerPage="Filas por página"
              labelDisplayedRows={({ from, to, count }) =>
                `${from}-${to} de ${count}`
              }
            />
          </>
        )}
      </Paper>
    </Box>
  );
}
