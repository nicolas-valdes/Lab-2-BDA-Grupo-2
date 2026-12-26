import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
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
import { formatoCLP, formatearFechaHora } from '../../utils/formato';

const BATERIA_MINIMA = 20;
const METROS_POR_GRADO_LATITUD = 111320;
const CAPAS_VACIAS = {
  estaciones: null,
  areasOperacion: null,
  zonasVelocidadReducida: null,
};

function bateriaInsuficiente(vehiculo) {
  return typeof vehiculo.nivelBateria === 'number'
    && vehiculo.nivelBateria < BATERIA_MINIMA;
}

function descripcionVehiculo(vehiculo) {
  const base = `${vehiculo.tipoVehiculo} ${vehiculo.codigoVehiculo}`;
  if (typeof vehiculo.nivelBateria !== 'number') return base;
  const aviso = bateriaInsuficiente(vehiculo) ? ' (batería baja)' : '';
  return `${base} · batería ${vehiculo.nivelBateria}%${aviso}`;
}

function obtenerCoordenadasEstacion(estacion) {
  if (!estacion) return null;

  const latitud = Number(estacion.latitud);
  const longitud = Number(estacion.longitud);

  if (!Number.isFinite(latitud) || !Number.isFinite(longitud)) {
    return null;
  }

  return [latitud, longitud];
}

function interpolarRuta(inicio, fin, cantidad) {
  const totalPasos = Math.max(2, cantidad);
  const puntos = [];

  for (let indice = 0; indice < totalPasos; indice += 1) {
    const fraccion = indice / (totalPasos - 1);
    puntos.push([
      inicio[0] + (fin[0] - inicio[0]) * fraccion,
      inicio[1] + (fin[1] - inicio[1]) * fraccion,
    ]);
  }

  return puntos;
}

function limpiarPuntosRuta(puntos) {
  return puntos
    .filter((punto, indice) => {
      if (!Array.isArray(punto) || punto.length < 2) return false;

      const latitud = Number(punto[0]);
      const longitud = Number(punto[1]);

      if (!Number.isFinite(latitud) || !Number.isFinite(longitud)) {
        return false;
      }

      if (indice === 0) return true;

      const anterior = puntos[indice - 1];
      return (
        Math.abs(latitud - Number(anterior[0])) > 1e-9 ||
        Math.abs(longitud - Number(anterior[1])) > 1e-9
      );
    })
    .map((punto) => [Number(punto[0]), Number(punto[1])]);
}

function calcularPuntoCercaDestino(origen, destino, metros = 12) {
  const [latOrigen, lngOrigen] = origen;
  const [latDestino, lngDestino] = destino;
  const metrosPorGradoLongitud =
    METROS_POR_GRADO_LATITUD * Math.cos((latDestino * Math.PI) / 180) ||
    METROS_POR_GRADO_LATITUD;
  const deltaLatMetros = (latDestino - latOrigen) * METROS_POR_GRADO_LATITUD;
  const deltaLngMetros = (lngDestino - lngOrigen) * metrosPorGradoLongitud;
  const distancia = Math.hypot(deltaLatMetros, deltaLngMetros);

  if (distancia <= metros * 1.5) {
    // Si el origen está muy cerca del destino, terminamos en un punto a ~11 m
    // al noreste del destino, siempre dentro del radio de 30 m.
    return [
      latDestino + 8 / METROS_POR_GRADO_LATITUD,
      lngDestino + 8 / metrosPorGradoLongitud,
    ];
  }

  const fraccion = (distancia - metros) / distancia;
  return [
    latOrigen + (latDestino - latOrigen) * fraccion,
    lngOrigen + (lngDestino - lngOrigen) * fraccion,
  ];
}

function generarRutaLlegadaValida(origen, destino) {
  const puntoFinal = calcularPuntoCercaDestino(origen, destino);
  return limpiarPuntosRuta(interpolarRuta(origen, puntoFinal, 6));
}

function obtenerCentroideZona(zonasGeoJson) {
  const features = Array.isArray(zonasGeoJson?.features)
    ? zonasGeoJson.features
    : [];

  for (const feature of features) {
    if (feature?.properties?.activa === false) continue;

    const geometria = feature?.geometry;
    let anillo = null;

    if (geometria?.type === 'Polygon') {
      anillo = geometria.coordinates?.[0];
    } else if (geometria?.type === 'MultiPolygon') {
      anillo = geometria.coordinates?.[0]?.[0];
    }

    if (!Array.isArray(anillo) || anillo.length < 4) continue;

    let dobleArea = 0;
    let acumLatitud = 0;
    let acumLongitud = 0;
    let valido = true;

    for (let indice = 0; indice < anillo.length - 1; indice += 1) {
      const longitud1 = Number(anillo[indice]?.[0]);
      const latitud1 = Number(anillo[indice]?.[1]);
      const longitud2 = Number(anillo[indice + 1]?.[0]);
      const latitud2 = Number(anillo[indice + 1]?.[1]);

      if (
        !Number.isFinite(longitud1) ||
        !Number.isFinite(latitud1) ||
        !Number.isFinite(longitud2) ||
        !Number.isFinite(latitud2)
      ) {
        valido = false;
        break;
      }

      const factor = longitud1 * latitud2 - longitud2 * latitud1;
      dobleArea += factor;
      acumLongitud += (longitud1 + longitud2) * factor;
      acumLatitud += (latitud1 + latitud2) * factor;
    }

    if (!valido || Math.abs(dobleArea) < 1e-12) continue;

    return [
      acumLatitud / (3 * dobleArea),
      acumLongitud / (3 * dobleArea),
    ];
  }

  return null;
}

function generarRutaCruceZona(origen, puntoZona, destino) {
  const primerTramo = interpolarRuta(origen, puntoZona, 5);
  const segundoTramo = interpolarRuta(puntoZona, destino, 5);
  return limpiarPuntosRuta([...primerTramo, ...segundoTramo.slice(1)]);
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

export default function MiViajePage() {
  const [viajeActivo, setViajeActivo] = useState(null);
  const [estaciones, setEstaciones] = useState([]);
  const [idEstacionOrigen, setIdEstacionOrigen] = useState('');
  const [vehiculos, setVehiculos] = useState([]);
  const [cargandoVehiculos, setCargandoVehiculos] = useState(false);
  const [errorVehiculos, setErrorVehiculos] = useState('');
  const [idVehiculo, setIdVehiculo] = useState('');
  const [idDestino, setIdDestino] = useState('');
  const [puntosRuta, setPuntosRuta] = useState([]);
  const [capasMapa, setCapasMapa] = useState(null);
  const [avisoMapa, setAvisoMapa] = useState('');
  const [resumenFinal, setResumenFinal] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [errorCarga, setErrorCarga] = useState('');
  const [errorAccion, setErrorAccion] = useState('');
  const [exito, setExito] = useState('');
  const [revision, setRevision] = useState(0);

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

  const centroideZona = useMemo(
    () => obtenerCentroideZona(capasMapa?.zonasVelocidadReducida),
    [capasMapa?.zonasVelocidadReducida],
  );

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

    return marcadores;
  }, [
    coordenadasOrigen,
    coordenadasDestino,
    viajeActivo?.estacionOrigen,
    estacionOrigen?.nombreEstacion,
    estacionDestino?.nombreEstacion,
  ]);

  const manejarClickMapa = (latLng) => {
    if (!viajeActivo || enviando) return;
    setPuntosRuta((puntos) => [...puntos, [latLng.lat, latLng.lng]]);
  };

  const deshacerUltimoPunto = () => {
    setPuntosRuta((puntos) => puntos.slice(0, -1));
  };

  const limpiarRuta = () => {
    setPuntosRuta([]);
  };

  const simularLlegadaValida = () => {
    if (!coordenadasOrigen || !coordenadasDestino) {
      setErrorAccion(
        'Selecciona una estación de destino válida para simular la llegada.',
      );
      return;
    }

    setPuntosRuta(
      generarRutaLlegadaValida(coordenadasOrigen, coordenadasDestino),
    );
    setErrorAccion('');
  };

  const simularCruceZona = () => {
    if (!coordenadasOrigen || !coordenadasDestino) {
      setErrorAccion(
        'Selecciona una estación de destino válida para simular la ruta.',
      );
      return;
    }

    if (!centroideZona) {
      setErrorAccion(
        'No hay zonas de velocidad reducida cargadas para simular el cruce.',
      );
      return;
    }

    setPuntosRuta(
      generarRutaCruceZona(
        coordenadasOrigen,
        centroideZona,
        coordenadasDestino,
      ),
    );
    setErrorAccion('');
  };

  async function manejarViaje(event) {
    event.preventDefault();
    if (enviando || cargando || errorCarga) return;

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
        'Marca al menos 2 puntos en el mapa para registrar tu trayectoria, o usa una simulación.',
      );
      return;
    }

    setEnviando(true);
    setErrorAccion('');
    setExito('');

    try {
      if (viajeActivo) {
        const trayectoriaGeoJson = construirLineStringGeoJson(puntosRuta);
        const { data } = await viajeService.finalizar(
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
        setPuntosRuta([]);
      } else {
        const resultado = await viajeService.iniciar(identificador);
        setResumenFinal(null);
        setExito(`El viaje #${resultado.idViaje} comenzó correctamente.`);
      }

      setIdEstacionOrigen('');
      setIdVehiculo('');
      setIdDestino('');
    } catch (err) {
      setErrorAccion(getErrorMessage(err));
    } finally {
      setCargando(true);
      setEnviando(false);
      setRevision((valor) => valor + 1);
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
                      onChange={(event) => {
                        setIdDestino(event.target.value);
                        setErrorAccion('');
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
                      <Typography variant="h6" sx={{ fontWeight: 700 }}>
                        Trazado GPS de tu ruta
                      </Typography>
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ mt: 0.5, mb: 1.5 }}
                      >
                        Haz clic en el mapa para agregar puntos a tu
                        trayectoria. Marca al menos 2 puntos y termina dentro
                        del círculo verde de 30 m de la estación de destino.
                      </Typography>

                      {avisoMapa && (
                        <Alert severity="info" sx={{ mb: 1.5 }}>
                          {avisoMapa}
                        </Alert>
                      )}

                      <MapaGeoespacial
                        centro={
                          coordenadasDestino ??
                          coordenadasOrigen ??
                          CENTRO_SANTIAGO
                        }
                        zoom={14}
                        altura={420}
                        capasGeoJson={capasMapa ?? CAPAS_VACIAS}
                        trayectoria={puntosRuta}
                        marcadores={marcadoresMapa}
                        radioAnclaje={
                          coordenadasDestino
                            ? { centro: coordenadasDestino, metros: 30 }
                            : null
                        }
                        onClickMapa={manejarClickMapa}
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
                          variant="outlined"
                          size="small"
                          onClick={deshacerUltimoPunto}
                          disabled={enviando || puntosRuta.length === 0}
                        >
                          Deshacer último punto
                        </Button>

                        <Button
                          variant="outlined"
                          size="small"
                          onClick={limpiarRuta}
                          disabled={enviando || puntosRuta.length === 0}
                        >
                          Limpiar ruta
                        </Button>

                        <Button
                          variant="contained"
                          size="small"
                          onClick={simularLlegadaValida}
                          disabled={
                            enviando ||
                            !coordenadasOrigen ||
                            !coordenadasDestino
                          }
                        >
                          {'Simular llegada válida (<30 m)'}
                        </Button>

                        <Button
                          variant="contained"
                          size="small"
                          color="secondary"
                          onClick={simularCruceZona}
                          disabled={
                            enviando ||
                            !coordenadasOrigen ||
                            !coordenadasDestino ||
                            !centroideZona
                          }
                        >
                          Simular cruce por zona reducida
                        </Button>
                      </Box>

                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ mt: 1 }}
                      >
                        Puntos marcados: {puntosRuta.length}.{' '}
                        {puntosRuta.length < 2
                          ? 'Marca al menos 2 puntos o usa una simulación.'
                          : 'Ruta lista para enviar.'}
                      </Typography>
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
