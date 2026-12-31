import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  FormControlLabel,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import viajeService from '../../services/viajeService';
import estacionService from '../../services/estacionService';
import mapaService from '../../services/mapaService';
import MapaGeoespacial from '../../components/mapa/MapaGeoespacial';
import { getErrorMessage } from '../../http-common';
import {
  CENTRO_SANTIAGO,
  construirLineStringGeoJson,
  formatearDistancia,
} from '../../utils/geo';
import {
  calcularRutaPorCalles,
  distanciaMetros,
  generarRutaCruceZonaPorCalles,
  generarRutaRechazoDistancia,
  generarRutaRechazoFueraArea,
  generarRutaValidaPorCalles,
  limpiarPuntosRuta,
  normalizarLatLng,
} from '../../utils/ruteo';
import { formatoCLP, formatearFechaHora } from '../../utils/formato';

const BATERIA_MINIMA = 20;
const CAPAS_VACIAS = {
  estaciones: null,
  areasOperacion: null,
  zonasVelocidadReducida: null,
};

function bateriaInsuficiente(vehiculo) {
  return (
    typeof vehiculo.nivelBateria === 'number' &&
    vehiculo.nivelBateria < BATERIA_MINIMA
  );
}

function descripcionVehiculo(vehiculo) {
  const base = `${vehiculo.tipoVehiculo} ${vehiculo.codigoVehiculo}`;
  if (typeof vehiculo.nivelBateria !== 'number') return base;
  const aviso = bateriaInsuficiente(vehiculo) ? ' (batería baja)' : '';
  return `${base} · batería ${vehiculo.nivelBateria}%${aviso}`;
}

function obtenerCoordenadasEstacion(estacion) {
  if (!estacion) return null;
  return normalizarLatLng([estacion.latitud, estacion.longitud]);
}

function formatearCosto(valor) {
  if (valor === null || valor === undefined || valor === '') {
    return '—';
  }

  const numero = Number(valor);

  if (!Number.isFinite(numero)) {
    return '—';
  }

  return formatoCLP.format(numero);
}

function etiquetaFuenteRuta(fuente) {
  if (fuente === 'osrm') return 'OSRM · calles en línea';
  if (fuente === 'local') return 'Red local · respaldo offline';
  if (fuente === 'libre') return 'Trazado libre';
  return '';
}

export default function MiViajePage() {
  const [viajeActivo, setViajeActivo] = useState(null);
  const [estaciones, setEstaciones] = useState([]);
  const [idEstacionOrigen, setIdEstacionOrigen] = useState('');
  const [vehiculos, setVehiculos] = useState([]);
  const [cargandoVehiculos, setCargandoVehiculos] = useState(false);
  const [errorVehiculos, setErrorVehiculos] = useState('');
  const [idVehiculo, setIdVehiculo] = useState('');
  const [idDestino, setIdDestino] = useState('');
  const [waypoints, setWaypoints] = useState([]);
  const [puntosRuta, setPuntosRuta] = useState([]);
  const [modoMapa, setModoMapa] = useState('marcar');
  const [ajustarACalles, setAjustarACalles] = useState(true);
  const [calculandoRuta, setCalculandoRuta] = useState(false);
  const [fuenteRuta, setFuenteRuta] = useState(null);
  const [notaEscenario, setNotaEscenario] = useState('');
  const [capasMapa, setCapasMapa] = useState(null);
  const [avisoMapa, setAvisoMapa] = useState('');
  const [resumenFinal, setResumenFinal] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [errorCarga, setErrorCarga] = useState('');
  const [errorAccion, setErrorAccion] = useState('');
  const [exito, setExito] = useState('');
  const [revision, setRevision] = useState(0);

  const ruteoControllerRef = useRef(null);

  const abortarCalculoRuta = () => {
    if (ruteoControllerRef.current) {
      ruteoControllerRef.current.abort();
      ruteoControllerRef.current = null;
    }
  };

  useEffect(() => () => abortarCalculoRuta(), []);

  useEffect(() => {
    const controller = new AbortController();

    async function cargar() {
      setCargando(true);
      setErrorCarga('');

      try {
        const [viajes, respuestaEstaciones] = await Promise.all([
          viajeService.getHistorial(50, controller.signal),
          estacionService.getAll(controller.signal),
        ]);

        if (controller.signal.aborted) return;

        setViajeActivo(
          viajes.find((viaje) => viaje.estadoViaje === 'Activo') ?? null,
        );
        setEstaciones(
          respuestaEstaciones.data.filter(
            (estacion) => estacion.estacionActiva,
          ),
        );
      } catch (err) {
        if (!controller.signal.aborted) {
          setErrorCarga(getErrorMessage(err));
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

    async function cargarCapasMapa() {
      try {
        const capas = await mapaService.getCapas(controller.signal);

        if (controller.signal.aborted) return;

        setCapasMapa({
          estaciones: capas?.estaciones ?? null,
          areasOperacion: capas?.areasOperacion ?? null,
          zonasVelocidadReducida: capas?.zonasVelocidadReducida ?? null,
        });
        setAvisoMapa('');
      } catch {
        if (controller.signal.aborted) return;

        setCapasMapa(null);
        setAvisoMapa(
          'No se pudieron cargar las áreas y zonas del mapa; puedes marcar tu ruta manualmente.',
        );
      }
    }

    cargarCapasMapa();
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (!idEstacionOrigen) return undefined;

    const controller = new AbortController();

    async function cargarVehiculos() {
      setCargandoVehiculos(true);
      setErrorVehiculos('');

      try {
        const { data } = await estacionService.getVehiculosDisponibles(
          idEstacionOrigen,
          controller.signal,
        );
        if (!controller.signal.aborted) setVehiculos(data);
      } catch (err) {
        if (!controller.signal.aborted) {
          setVehiculos([]);
          setErrorVehiculos(getErrorMessage(err));
        }
      } finally {
        if (!controller.signal.aborted) {
          setCargandoVehiculos(false);
        }
      }
    }

    cargarVehiculos();
    return () => controller.abort();
  }, [idEstacionOrigen, revision]);

  const vehiculosDisponibles = idEstacionOrigen ? vehiculos : [];

  const estacionOrigen = viajeActivo
    ? (estaciones.find(
        (estacion) => estacion.nombreEstacion === viajeActivo.estacionOrigen,
      ) ??
      estaciones.find(
        (estacion) =>
          estacion.nombreEstacion?.toLowerCase() ===
          viajeActivo.estacionOrigen?.toLowerCase(),
      ) ??
      null)
    : null;

  const estacionDestino = idDestino
    ? (estaciones.find(
        (estacion) => String(estacion.idEstacion) === String(idDestino),
      ) ?? null)
    : null;

  const coordenadasOrigen = useMemo(
    () => obtenerCoordenadasEstacion(estacionOrigen),
    [estacionOrigen],
  );

  const coordenadasDestino = useMemo(
    () => obtenerCoordenadasEstacion(estacionDestino),
    [estacionDestino],
  );

  const tieneZonasVelocidad = useMemo(() => {
    const features = capasMapa?.zonasVelocidadReducida?.features;
    return (
      Array.isArray(features) &&
      features.some((feature) => feature?.properties?.activa !== false)
    );
  }, [capasMapa?.zonasVelocidadReducida]);

  const marcadoresMapa = useMemo(() => {
    const marcadores = [];

    if (coordenadasOrigen) {
      marcadores.push({
        posicion: coordenadasOrigen,
        etiqueta: `Origen: ${viajeActivo?.estacionOrigen ?? estacionOrigen?.nombreEstacion ?? 'Estación'}`,
        color: '#0f766e',
      });
    }

    if (coordenadasDestino) {
      marcadores.push({
        posicion: coordenadasDestino,
        etiqueta: `Destino: ${estacionDestino?.nombreEstacion ?? 'Estación'}`,
        color: '#f59e0b',
      });
    }

    waypoints.forEach((punto, indice) => {
      marcadores.push({
        posicion: punto,
        etiqueta: `Punto ${indice + 1}`,
        color: '#2563eb',
        radio: 6,
      });
    });

    return marcadores;
  }, [
    coordenadasOrigen,
    coordenadasDestino,
    viajeActivo?.estacionOrigen,
    estacionOrigen?.nombreEstacion,
    estacionDestino?.nombreEstacion,
    waypoints,
  ]);

  const recalcularDesdeWaypoints = async (listaWaypoints, usarCalles) => {
    abortarCalculoRuta();

    if (listaWaypoints.length === 0) {
      setPuntosRuta([]);
      setFuenteRuta(null);
      setCalculandoRuta(false);
      return;
    }

    if (!usarCalles) {
      setPuntosRuta(limpiarPuntosRuta(listaWaypoints));
      setFuenteRuta('libre');
      setCalculandoRuta(false);
      return;
    }

    const baseRuteo = coordenadasOrigen
      ? limpiarPuntosRuta([coordenadasOrigen, ...listaWaypoints])
      : limpiarPuntosRuta(listaWaypoints);

    if (baseRuteo.length < 2) {
      setPuntosRuta(baseRuteo);
      setFuenteRuta('libre');
      setCalculandoRuta(false);
      return;
    }

    const controller = new AbortController();
    ruteoControllerRef.current = controller;
    setCalculandoRuta(true);

    try {
      const resultado = await calcularRutaPorCalles(baseRuteo, {
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      setPuntosRuta(resultado.puntos);
      setFuenteRuta(resultado.fuente);
    } catch {
      // Cancelada intencionalmente por otro clic, cambio de destino o desmontaje.
    } finally {
      if (ruteoControllerRef.current === controller) {
        ruteoControllerRef.current = null;
        setCalculandoRuta(false);
      }
    }
  };

  const limpiarRuta = () => {
    abortarCalculoRuta();
    setWaypoints([]);
    setPuntosRuta([]);
    setFuenteRuta(null);
    setNotaEscenario('');
    setCalculandoRuta(false);
  };

  const manejarCambioDestino = (nuevoDestino) => {
    setIdDestino(nuevoDestino);
    setErrorAccion('');
    limpiarRuta();
  };

  const manejarCambioAjusteCalles = (event) => {
    const activo = event.target.checked;
    setAjustarACalles(activo);
    setNotaEscenario('');
    if (waypoints.length > 0) {
      recalcularDesdeWaypoints(waypoints, activo);
    }
  };

  const manejarClickMapa = (latLng) => {
    if (!viajeActivo || enviando || !idDestino || modoMapa !== 'marcar') return;

    const nuevoPunto = normalizarLatLng([latLng.lat, latLng.lng]);
    if (!nuevoPunto) return;

    const ultimo = waypoints[waypoints.length - 1];
    if (ultimo && distanciaMetros(ultimo, nuevoPunto) < 1) {
      return;
    }

    const nuevosWaypoints = [...waypoints, nuevoPunto];
    setWaypoints(nuevosWaypoints);
    setNotaEscenario('');
    setErrorAccion('');
    recalcularDesdeWaypoints(nuevosWaypoints, ajustarACalles);
  };

  const deshacerUltimoPunto = () => {
    if (waypoints.length === 0) {
      limpiarRuta();
      return;
    }

    const nuevosWaypoints = waypoints.slice(0, -1);
    setWaypoints(nuevosWaypoints);
    setNotaEscenario('');
    recalcularDesdeWaypoints(nuevosWaypoints, ajustarACalles);
  };

  const ejecutarSimulacion = async (nombreEscenario, generador) => {
    if (!coordenadasOrigen || !coordenadasDestino) {
      setErrorAccion(
        'Selecciona una estación de destino válida para calcular la ruta.',
      );
      return;
    }

    abortarCalculoRuta();
    const controller = new AbortController();
    ruteoControllerRef.current = controller;

    setCalculandoRuta(true);
    setErrorAccion('');
    setNotaEscenario('');

    try {
      const resultado = await generador(controller.signal);

      if (controller.signal.aborted) return;

      if (!resultado || !Array.isArray(resultado.puntos) || resultado.puntos.length < 2) {
        setErrorAccion('No fue posible generar la ruta para este escenario.');
        return;
      }

      setWaypoints([]);
      setPuntosRuta(resultado.puntos);
      setFuenteRuta(resultado.fuente);
      setNotaEscenario(
        resultado.nombreZona
          ? `${nombreEscenario} (${resultado.nombreZona})`
          : nombreEscenario,
      );
    } catch {
      // Cancelada por el usuario al cambiar de acción o destino.
    } finally {
      if (ruteoControllerRef.current === controller) {
        ruteoControllerRef.current = null;
        setCalculandoRuta(false);
      }
    }
  };

  const simularLlegadaValida = () =>
    ejecutarSimulacion('Ruta válida por calles (<30 m del destino)', (signal) =>
      generarRutaValidaPorCalles(coordenadasOrigen, coordenadasDestino, {
        signal,
      }),
    );

  const simularCruceZona = () => {
    if (!tieneZonasVelocidad) {
      setErrorAccion(
        'No hay zonas de velocidad reducida activas para simular el cruce.',
      );
      return;
    }

    ejecutarSimulacion('Cruce por zona de velocidad reducida', (signal) =>
      generarRutaCruceZonaPorCalles(
        coordenadasOrigen,
        coordenadasDestino,
        capasMapa?.zonasVelocidadReducida,
        { signal },
      ),
    );
  };

  const simularRechazoDistancia = () =>
    ejecutarSimulacion(
      'Rechazo esperado (>30 m): finaliza ~160 m antes del destino dentro del área',
      (signal) =>
        generarRutaRechazoDistancia(
          coordenadasOrigen,
          coordenadasDestino,
          capasMapa?.areasOperacion,
          { signal },
        ),
    );

  const simularRechazoFueraArea = () =>
    ejecutarSimulacion(
      'Rechazo esperado (fuera de área): finaliza fuera del polígono de operación',
      (signal) =>
        generarRutaRechazoFueraArea(
          coordenadasOrigen,
          coordenadasDestino,
          capasMapa?.areasOperacion,
          { signal },
        ),
    );

  async function manejarViaje(event) {
    event.preventDefault();
    if (enviando || cargando || errorCarga || calculandoRuta) return;

    const identificador = Number(viajeActivo ? idDestino : idVehiculo);

    if (!Number.isSafeInteger(identificador) || identificador <= 0) {
      setErrorAccion(
        viajeActivo
          ? 'Selecciona una estación de destino.'
          : 'Selecciona un vehículo disponible.',
      );
      return;
    }

    if (viajeActivo && puntosRuta.length < 2) {
      setErrorAccion(
        'Marca al menos 2 puntos en el mapa para registrar tu trayectoria, o usa una ruta de prueba.',
      );
      return;
    }

    setEnviando(true);
    setErrorAccion('');
    setExito('');

    try {
      if (viajeActivo) {
        const trayectoriaGeoJson = construirLineStringGeoJson(puntosRuta);
        const data = await viajeService.finalizar(
          viajeActivo.idViaje,
          identificador,
          trayectoriaGeoJson,
        );

        setResumenFinal({
          idViaje: viajeActivo.idViaje,
          minutosViaje: data?.minutosViaje ?? null,
          distanciaMetros: data?.distanciaMetros ?? null,
          costo: data?.costo ?? null,
          advertenciasGeneradas: Array.isArray(data?.advertenciasGeneradas)
            ? data.advertenciasGeneradas
            : [],
        });
        limpiarRuta();
      } else {
        const resultado = await viajeService.iniciar(identificador);
        setResumenFinal(null);
        setExito(`El viaje #${resultado.idViaje} comenzó correctamente.`);
      }

      setIdEstacionOrigen('');
      setIdVehiculo('');
      setIdDestino('');
      setCargando(true);
      setRevision((valor) => valor + 1);
    } catch (err) {
      // En rechazo (ej. 409 fuera de área o >30 m) mantenemos el mapa, zoom y ruta intactos.
      setErrorAccion(getErrorMessage(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Box sx={{ maxWidth: 1000 }}>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
            Mi viaje
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            Inicio y fin de tu viaje.
          </Typography>
        </Box>

        <Button
          variant="outlined"
          startIcon={<RefreshIcon />}
          disabled={cargando || enviando}
          onClick={() => {
            setErrorAccion('');
            setExito('');
            setRevision((valor) => valor + 1);
          }}
        >
          Actualizar
        </Button>
      </Box>

      <Stack spacing={2}>
        {resumenFinal && (
          <Paper
            variant="outlined"
            sx={{
              p: 3,
              borderRadius: 3,
              borderColor: '#b8dfd2',
              bgcolor: '#f5fbf8',
            }}
          >
            <Alert severity="success" sx={{ mb: 2 }}>
              El viaje #{resumenFinal.idViaje} finalizó correctamente.
            </Alert>

            <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
              Resumen del viaje
            </Typography>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: 'repeat(3, 1fr)',
                },
                gap: 2,
              }}
            >
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Minutos
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 700 }}>
                  {resumenFinal.minutosViaje ?? '—'}
                </Typography>
              </Box>

              <Box>
                <Typography variant="body2" color="text.secondary">
                  Distancia real recorrida
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 700 }}>
                  {formatearDistancia(resumenFinal.distanciaMetros)}
                </Typography>
              </Box>

              <Box>
                <Typography variant="body2" color="text.secondary">
                  Costo
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 700 }}>
                  {formatearCosto(resumenFinal.costo)}
                </Typography>
              </Box>
            </Box>

            {resumenFinal.advertenciasGeneradas.length > 0 && (
              <Alert severity="warning" sx={{ mt: 2 }}>
                <Typography
                  variant="subtitle2"
                  sx={{ fontWeight: 700, mb: 0.5 }}
                >
                  Advertencias por zonas de velocidad reducida
                </Typography>
                <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                  {resumenFinal.advertenciasGeneradas.map(
                    (advertencia, indice) => (
                      <li
                        key={
                          advertencia.idAdvertencia ??
                          `${advertencia.nombreZona ?? 'advertencia'}-${indice}`
                        }
                      >
                        <Typography variant="body2">
                          {advertencia.mensaje ??
                            `${advertencia.nombreZona ?? 'Zona'} (máx. ${advertencia.velocidadMaximaKmh ?? '—'} km/h)`}
                        </Typography>
                      </li>
                    ),
                  )}
                </Box>
              </Alert>
            )}
          </Paper>
        )}

        {exito && <Alert severity="success">{exito}</Alert>}
        {errorCarga && <Alert severity="error">{errorCarga}</Alert>}
        {errorAccion && <Alert severity="error">{errorAccion}</Alert>}
        {cargando && <LinearProgress aria-label="Consultando tu viaje" />}

        {!cargando && !errorCarga && (
          <Paper variant="outlined" sx={{ p: 3, borderRadius: 3 }}>
            <Box component="form" onSubmit={manejarViaje} aria-busy={enviando}>
              <Stack spacing={3}>
                {viajeActivo ? (
                  <>
                    <Box>
                      <Chip label="Viaje en curso" color="primary" />
                      <Typography variant="h5" sx={{ mt: 2, fontWeight: 700 }}>
                        Viaje #{viajeActivo.idViaje}
                      </Typography>
                      <Typography sx={{ mt: 1 }}>
                        {viajeActivo.tipoVehiculo}: {viajeActivo.codigoVehiculo}
                      </Typography>
                      <Typography color="text.secondary">
                        Origen: {viajeActivo.estacionOrigen}
                      </Typography>
                      <Typography color="text.secondary">
                        Inicio: {formatearFechaHora(viajeActivo.fechaInicio)}
                      </Typography>
                    </Box>

                    <TextField
                      select
                      label="Estación de destino"
                      value={idDestino}
                      onChange={(event) =>
                        manejarCambioDestino(event.target.value)
                      }
                      disabled={enviando || estaciones.length === 0}
                      required
                      fullWidth
                    >
                      {estaciones.map((estacion) => (
                        <MenuItem
                          key={estacion.idEstacion}
                          value={String(estacion.idEstacion)}
                        >
                          {estacion.nombreEstacion}
                        </MenuItem>
                      ))}
                    </TextField>

                    {estaciones.length === 0 && (
                      <Alert severity="info">
                        No hay estaciones activas para finalizar el viaje.
                      </Alert>
                    )}

                    {!coordenadasOrigen && (
                      <Alert severity="info">
                        No se pudieron obtener las coordenadas de la estación de
                        origen; puedes marcar tu ruta manualmente en el mapa.
                      </Alert>
                    )}

                    <Box>
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 1,
                        }}
                      >
                        <Typography variant="h6" sx={{ fontWeight: 700 }}>
                          Trazado GPS de tu ruta
                        </Typography>

                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 2,
                            flexWrap: 'wrap',
                          }}
                        >
                          <ToggleButtonGroup
                            value={modoMapa}
                            exclusive
                            size="small"
                            aria-label="Modo de interacción con el mapa"
                            disabled={enviando || !idDestino}
                            onChange={(_, nuevoModo) => {
                              if (nuevoModo) setModoMapa(nuevoModo);
                            }}
                          >
                            <ToggleButton value="explorar">
                              Explorar mapa
                            </ToggleButton>
                            <ToggleButton value="marcar">
                              Marcar puntos
                            </ToggleButton>
                          </ToggleButtonGroup>

                          <FormControlLabel
                            control={
                              <Switch
                                checked={ajustarACalles}
                                onChange={manejarCambioAjusteCalles}
                                disabled={enviando || !idDestino}
                                color="primary"
                              />
                            }
                            label="Ajustar ruta a calles"
                          />
                        </Box>
                      </Box>

                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ mt: 0.5, mb: 1.5 }}
                      >
                        {!idDestino
                          ? 'Selecciona una estación de destino para trazar o calcular tu ruta.'
                          : modoMapa === 'explorar'
                            ? 'Modo explorar: puedes mover el mapa y consultar estaciones o zonas sin agregar puntos.'
                            : ajustarACalles
                              ? 'Haz clic en el mapa para agregar puntos intermedios y calcular el recorrido por calles, o usa una ruta de prueba.'
                              : 'Modo libre activado: cada clic agrega el punto exacto sin ajustarlo a calles.'}
                      </Typography>

                      {!idDestino && estaciones.length > 0 && (
                        <Alert severity="info" sx={{ mb: 1.5 }}>
                          Selecciona una estación de destino para habilitar el
                          trazado en el mapa y las rutas de prueba.
                        </Alert>
                      )}

                      {avisoMapa && (
                        <Alert severity="info" sx={{ mb: 1.5 }}>
                          {avisoMapa}
                        </Alert>
                      )}

                      {calculandoRuta && (
                        <LinearProgress
                          aria-label="Calculando ruta por calles"
                          sx={{ mb: 1 }}
                        />
                      )}

                      <MapaGeoespacial
                        centro={
                          coordenadasDestino ??
                          coordenadasOrigen ??
                          CENTRO_SANTIAGO
                        }
                        zoom={coordenadasDestino ? 15 : 14}
                        altura={420}
                        capasGeoJson={capasMapa ?? CAPAS_VACIAS}
                        trayectoria={puntosRuta}
                        marcadores={marcadoresMapa}
                        radioAnclaje={
                          coordenadasDestino
                            ? { centro: coordenadasDestino, metros: 30 }
                            : null
                        }
                        onClickMapa={
                          idDestino && modoMapa === 'marcar'
                            ? manejarClickMapa
                            : undefined
                        }
                      />

                      <Box
                        sx={{
                          display: 'flex',
                          gap: 1,
                          flexWrap: 'wrap',
                          mt: 1.5,
                        }}
                      >
                        <Button
                          variant="contained"
                          size="small"
                          onClick={simularLlegadaValida}
                          disabled={
                            enviando ||
                            calculandoRuta ||
                            !coordenadasOrigen ||
                            !coordenadasDestino
                          }
                        >
                          {'Ruta válida (<30 m)'}
                        </Button>

                        <Button
                          variant="contained"
                          size="small"
                          color="secondary"
                          onClick={simularCruceZona}
                          disabled={
                            enviando ||
                            calculandoRuta ||
                            !coordenadasOrigen ||
                            !coordenadasDestino ||
                            !tieneZonasVelocidad
                          }
                        >
                          Cruce zona reducida
                        </Button>

                        <Button
                          variant="outlined"
                          size="small"
                          color="warning"
                          onClick={simularRechazoDistancia}
                          disabled={
                            enviando ||
                            calculandoRuta ||
                            !coordenadasOrigen ||
                            !coordenadasDestino
                          }
                        >
                          {'Rechazo (>30 m)'}
                        </Button>

                        <Button
                          variant="outlined"
                          size="small"
                          color="error"
                          onClick={simularRechazoFueraArea}
                          disabled={
                            enviando ||
                            calculandoRuta ||
                            !coordenadasOrigen ||
                            !coordenadasDestino
                          }
                        >
                          Rechazo (fuera de área)
                        </Button>

                        <Button
                          variant="outlined"
                          size="small"
                          onClick={deshacerUltimoPunto}
                          disabled={
                            enviando ||
                            calculandoRuta ||
                            waypoints.length === 0
                          }
                        >
                          Deshacer último punto
                        </Button>

                        <Button
                          variant="outlined"
                          size="small"
                          onClick={limpiarRuta}
                          disabled={
                            enviando ||
                            (waypoints.length === 0 && puntosRuta.length === 0)
                          }
                        >
                          Limpiar ruta
                        </Button>
                      </Box>

                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1,
                          flexWrap: 'wrap',
                          mt: 1.25,
                        }}
                      >
                        <Typography variant="body2" color="text.secondary">
                          Vértices de ruta: {puntosRuta.length}
                          {waypoints.length > 0
                            ? ` (${waypoints.length} ${waypoints.length === 1 ? 'clic' : 'clics'})`
                            : ''}
                          .{' '}
                          {puntosRuta.length < 2
                            ? 'Marca al menos 2 puntos o elige una ruta de prueba.'
                            : 'Ruta lista para enviar.'}
                        </Typography>

                        {fuenteRuta && (
                          <Chip
                            size="small"
                            variant="outlined"
                            color={
                              fuenteRuta === 'osrm' ? 'primary' : 'default'
                            }
                            label={etiquetaFuenteRuta(fuenteRuta)}
                          />
                        )}
                      </Box>

                      {notaEscenario && (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: 'block', mt: 0.5 }}
                        >
                          Escenario cargado: {notaEscenario}
                        </Typography>
                      )}
                    </Box>
                  </>
                ) : (
                  <>
                    <Typography variant="h5" sx={{ fontWeight: 700 }}>
                      Nuevo viaje
                    </Typography>
                    <TextField
                      select
                      label="Estación de origen"
                      value={idEstacionOrigen}
                      onChange={(event) => {
                        setIdEstacionOrigen(event.target.value);
                        setIdVehiculo('');
                      }}
                      disabled={enviando || estaciones.length === 0}
                      required
                      fullWidth
                    >
                      {estaciones.map((estacion) => (
                        <MenuItem
                          key={estacion.idEstacion}
                          value={String(estacion.idEstacion)}
                        >
                          {estacion.nombreEstacion}
                        </MenuItem>
                      ))}
                    </TextField>

                    {estaciones.length === 0 && (
                      <Alert severity="info">
                        No hay estaciones activas para iniciar un viaje.
                      </Alert>
                    )}

                    <TextField
                      select
                      label="Vehículo"
                      value={idVehiculo}
                      onChange={(event) => setIdVehiculo(event.target.value)}
                      disabled={
                        enviando ||
                        !idEstacionOrigen ||
                        cargandoVehiculos ||
                        vehiculosDisponibles.length === 0
                      }
                      required
                      fullWidth
                    >
                      {vehiculosDisponibles.map((vehiculo) => (
                        <MenuItem
                          key={vehiculo.idVehiculo}
                          value={String(vehiculo.idVehiculo)}
                        >
                          {descripcionVehiculo(vehiculo)}
                        </MenuItem>
                      ))}
                    </TextField>

                    {cargandoVehiculos && (
                      <LinearProgress aria-label="Consultando vehículos disponibles" />
                    )}
                    {errorVehiculos && (
                      <Alert severity="error">{errorVehiculos}</Alert>
                    )}
                    {idEstacionOrigen &&
                      !cargandoVehiculos &&
                      !errorVehiculos &&
                      vehiculosDisponibles.length === 0 && (
                        <Alert severity="info">
                          No hay vehículos disponibles en esta estación.
                        </Alert>
                      )}
                  </>
                )}

                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  disabled={
                    enviando ||
                    calculandoRuta ||
                    (viajeActivo ? !idDestino : !idVehiculo)
                  }
                >
                  {enviando
                    ? 'Procesando…'
                    : viajeActivo
                      ? 'Finalizar viaje'
                      : 'Iniciar viaje'}
                </Button>
              </Stack>
            </Box>
          </Paper>
        )}
      </Stack>
    </Box>
  );
}
