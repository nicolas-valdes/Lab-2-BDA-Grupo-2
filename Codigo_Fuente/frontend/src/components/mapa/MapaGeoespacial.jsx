import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Box,
  Button,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import LayersIcon from '@mui/icons-material/Layers';
import {
  CENTRO_SANTIAGO,
  formatearDistancia,
  obtenerPuntosTrayectoria,
} from '../../utils/geo';

const COLOR_PRIMARIO = '#0f766e';
const COLOR_SECUNDARIO = '#f59e0b';
const COLOR_RADIO = '#16a34a';

const ESTILO_AREA_OPERACION = {
  color: COLOR_PRIMARIO,
  weight: 2,
  fillColor: COLOR_PRIMARIO,
  fillOpacity: 0.08,
};

const ESTILO_ZONA_REDUCIDA = {
  color: COLOR_SECUNDARIO,
  weight: 2,
  fillColor: COLOR_SECUNDARIO,
  fillOpacity: 0.25,
};

const ESTILO_CORREDOR_DEFECTO = {
  color: COLOR_SECUNDARIO,
  weight: 2,
  fillColor: COLOR_SECUNDARIO,
  fillOpacity: 0.25,
};

const MARCADORES_VACIOS = [];

function normalizarLatLng(valor) {
  if (!valor) {
    return null;
  }

  let latitud;
  let longitud;

  if (Array.isArray(valor) && valor.length >= 2) {
    latitud = Number(valor[0]);
    longitud = Number(valor[1]);
  } else if (
    typeof valor === 'object' &&
    Number.isFinite(Number(valor.lat)) &&
    Number.isFinite(Number(valor.lng))
  ) {
    latitud = Number(valor.lat);
    longitud = Number(valor.lng);
  } else {
    return null;
  }

  if (
    !Number.isFinite(latitud) ||
    !Number.isFinite(longitud) ||
    latitud < -90 ||
    latitud > 90 ||
    longitud < -180 ||
    longitud > 180
  ) {
    return null;
  }

  return [latitud, longitud];
}

function valorTexto(valor) {
  if (valor === null || valor === undefined || valor === '') {
    return '—';
  }

  return String(valor);
}

function crearPopupElemento(titulo, filas = []) {
  const contenedor = document.createElement('div');
  contenedor.style.minWidth = '190px';

  const encabezado = document.createElement('strong');
  encabezado.textContent = titulo;
  encabezado.style.display = 'block';
  encabezado.style.marginBottom = '6px';
  contenedor.appendChild(encabezado);

  filas.forEach(([etiqueta, valor]) => {
    const linea = document.createElement('div');
    linea.style.fontSize = '0.82rem';
    linea.style.lineHeight = '1.5';

    const etiquetaNodo = document.createElement('span');
    etiquetaNodo.textContent = `${etiqueta}: `;
    etiquetaNodo.style.color = '#60756e';

    const valorNodo = document.createElement('span');
    valorNodo.textContent = valorTexto(valor);

    linea.append(etiquetaNodo, valorNodo);
    contenedor.appendChild(linea);
  });

  return contenedor;
}

function crearPopupEstacionPorDefecto(feature) {
  const propiedades = feature?.properties ?? {};
  const bateria =
    propiedades.bateriaPromedio === null ||
    propiedades.bateriaPromedio === undefined
      ? '—'
      : `${propiedades.bateriaPromedio}%`;

  return crearPopupElemento(
    propiedades.nombreEstacion ?? 'Estación',
    [
      ['Dirección', propiedades.direccion],
      ['Bicicletas disponibles', propiedades.bicicletasDisponibles],
      ['Scooters disponibles', propiedades.scootersDisponibles],
      ['Batería promedio', bateria],
      ['Capacidad', propiedades.capacidad],
    ],
  );
}

function crearPopupSectorPorDefecto(feature) {
  const propiedades = feature?.properties ?? {};

  return crearPopupElemento(
    propiedades.nombreSector ?? 'Corredor de mayor uso',
    [
      ['Comuna', propiedades.comuna],
      ['Viajes', propiedades.totalViajes],
      ['Usuarios únicos', propiedades.usuariosUnicos],
      [
        'Distancia del corredor',
        formatearDistancia(propiedades.distanciaCorredorMetros),
      ],
      ['Estaciones en el sector', propiedades.estacionesActualesSector],
      ['Índice de prioridad', propiedades.indicePrioridad],
    ],
  );
}

/**
 * Mapa geoespacial reutilizable basado en Leaflet + OpenStreetMap.
 *
 * @param {object} props
 * @param {[number, number]} [props.centro] Centro Leaflet [lat, lng].
 * @param {number} [props.zoom] Zoom inicial.
 * @param {number} [props.altura] Altura del contenedor en píxeles.
 * @param {{ estaciones?: object, areasOperacion?: object, zonasVelocidadReducida?: object, corredores?: object }} [props.capasGeoJson] Capas GeoJSON.
 * @param {object | Array<number[]> | null} [props.trayectoria] GeoJSON LineString o arreglo [lat, lng].
 * @param {[number, number] | null} [props.marcadorSeleccion] Marcador opcional [lat, lng].
 * @param {Array<{ posicion: [number, number], etiqueta?: string, color?: string, radio?: number, borde?: string }>} [props.marcadores] Marcadores adicionales con color y tooltip.
 * @param {{ centro: [number, number], metros?: number } | null} [props.radioAnclaje] Círculo de anclaje virtual.
 * @param {(latLng: { lat: number, lng: number }) => void} [props.onClickMapa] Callback al hacer clic en el mapa.
 * @param {(feature: object) => object} [props.estiloSector] Estilo Leaflet personalizado para corredores/sectores.
 * @param {(feature: object) => string | HTMLElement | null} [props.renderPopupEstacion] Popup personalizado para estaciones.
 * @param {(feature: object) => string | HTMLElement | null} [props.renderPopupSector] Popup personalizado para corredores/sectores.
 */
export default function MapaGeoespacial({
  centro = CENTRO_SANTIAGO,
  zoom = 13,
  altura = 420,
  capasGeoJson = {},
  trayectoria = null,
  marcadorSeleccion = null,
  marcadores = MARCADORES_VACIOS,
  radioAnclaje = null,
  onClickMapa,
  estiloSector,
  renderPopupEstacion,
  renderPopupSector,
}) {
  const contenedorRef = useRef(null);
  const mapaRef = useRef(null);
  const gruposRef = useRef(null);

  const onClickMapaRef = useRef(onClickMapa);
  const renderPopupEstacionRef = useRef(renderPopupEstacion);
  const renderPopupSectorRef = useRef(renderPopupSector);

  const [mostrarLeyenda, setMostrarLeyenda] = useState(true);

  const centroValido = normalizarLatLng(centro) ?? CENTRO_SANTIAGO;
  const latCentro = centroValido[0];
  const lngCentro = centroValido[1];
  const zoomValido = Number.isFinite(Number(zoom)) ? Number(zoom) : 13;

  const capas = capasGeoJson ?? {};
  const { estaciones, areasOperacion, zonasVelocidadReducida, corredores } = capas;
  const modoTrazado = Boolean(onClickMapa);

  const posicionSeleccion = normalizarLatLng(marcadorSeleccion);
  const marcadorLat = posicionSeleccion?.[0] ?? null;
  const marcadorLng = posicionSeleccion?.[1] ?? null;

  const centroRadio = normalizarLatLng(radioAnclaje?.centro);
  const radioLat = centroRadio?.[0] ?? null;
  const radioLng = centroRadio?.[1] ?? null;
  const radioMetrosNumero = Number(radioAnclaje?.metros ?? 30);
  const radioMetros =
    centroRadio && Number.isFinite(radioMetrosNumero) && radioMetrosNumero > 0
      ? radioMetrosNumero
      : null;

  const tieneTrayectoria = obtenerPuntosTrayectoria(trayectoria).length > 0;

  useEffect(() => {
    onClickMapaRef.current = onClickMapa;
  }, [onClickMapa]);

  useEffect(() => {
    renderPopupEstacionRef.current = renderPopupEstacion;
  }, [renderPopupEstacion]);

  useEffect(() => {
    renderPopupSectorRef.current = renderPopupSector;
  }, [renderPopupSector]);

  useEffect(() => {
    const contenedor = contenedorRef.current;

    if (!contenedor || mapaRef.current) {
      return undefined;
    }

    const mapa = L.map(contenedor, {
      center: [latCentro, lngCentro],
      zoom: zoomValido,
      zoomControl: true,
    });

    mapaRef.current = mapa;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(mapa);

    gruposRef.current = {
      areasOperacion: L.layerGroup().addTo(mapa),
      zonasVelocidadReducida: L.layerGroup().addTo(mapa),
      corredores: L.layerGroup().addTo(mapa),
      trayectoria: L.layerGroup().addTo(mapa),
      radioAnclaje: L.layerGroup().addTo(mapa),
      estaciones: L.layerGroup().addTo(mapa),
      marcadores: L.layerGroup().addTo(mapa),
      marcadorSeleccion: L.layerGroup().addTo(mapa),
    };

    mapa.on('click', (evento) => {
      onClickMapaRef.current?.(evento.latlng);
    });

    let observador = null;

    if (typeof ResizeObserver !== 'undefined') {
      observador = new ResizeObserver(() => {
        mapa.invalidateSize();
      });
      observador.observe(contenedor);
    }

    return () => {
      observador?.disconnect();
      mapa.off();
      mapa.remove();
      mapaRef.current = null;
      gruposRef.current = null;
    };
    // El mapa se crea una sola vez; los cambios de centro/zoom y capas se
    // aplican en efectos separados para no destruirlo en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const mapa = mapaRef.current;

    if (!mapa) {
      return;
    }

    mapa.setView([latCentro, lngCentro], zoomValido);
  }, [latCentro, lngCentro, zoomValido]);

  useEffect(() => {
    const mapa = mapaRef.current;

    if (mapa) {
      mapa.getContainer().style.cursor = onClickMapa ? 'crosshair' : '';
    }
  }, [onClickMapa]);

  useEffect(() => {
    const grupo = gruposRef.current?.areasOperacion;

    if (!grupo) {
      return;
    }

    grupo.clearLayers();

    if (!areasOperacion || typeof areasOperacion !== 'object') {
      return;
    }

    L.geoJSON(areasOperacion, {
      filter: (feature) => feature?.properties?.activa !== false,
      style: {
        ...ESTILO_AREA_OPERACION,
        interactive: !modoTrazado,
      },
      onEachFeature: (feature, layer) => {
        if (modoTrazado) {
          return;
        }

        const propiedades = feature?.properties ?? {};
        layer.bindTooltip(propiedades.nombreZona ?? 'Área de operación', {
          sticky: true,
        });
        layer.bindPopup(
          crearPopupElemento(propiedades.nombreZona ?? 'Área de operación', [
            ['Descripción', propiedades.descripcion],
          ]),
        );
      },
    }).addTo(grupo);
  }, [areasOperacion, modoTrazado]);

  useEffect(() => {
    const grupo = gruposRef.current?.zonasVelocidadReducida;

    if (!grupo) {
      return;
    }

    grupo.clearLayers();

    if (!zonasVelocidadReducida || typeof zonasVelocidadReducida !== 'object') {
      return;
    }

    L.geoJSON(zonasVelocidadReducida, {
      filter: (feature) => feature?.properties?.activa !== false,
      style: {
        ...ESTILO_ZONA_REDUCIDA,
        interactive: !modoTrazado,
      },
      onEachFeature: (feature, layer) => {
        if (modoTrazado) {
          return;
        }

        const propiedades = feature?.properties ?? {};
        const velocidad = valorTexto(propiedades.velocidadMaximaKmh);

        layer.bindTooltip(
          propiedades.nombreZona ?? 'Zona de velocidad reducida',
          { sticky: true },
        );
        layer.bindPopup(
          crearPopupElemento(
            propiedades.nombreZona ?? 'Zona de velocidad reducida',
            [
              ['Tipo', propiedades.tipoZona],
              [
                'Límite de velocidad',
                velocidad === '—' ? '—' : `${velocidad} km/h`,
              ],
            ],
          ),
        );
      },
    }).addTo(grupo);
  }, [zonasVelocidadReducida, modoTrazado]);

  useEffect(() => {
    const grupo = gruposRef.current?.corredores;

    if (!grupo) {
      return;
    }

    grupo.clearLayers();

    if (!corredores || typeof corredores !== 'object') {
      return;
    }

    L.geoJSON(corredores, {
      style: (feature) => {
        const estiloPersonalizado = estiloSector?.(feature);
        return {
          ...(estiloPersonalizado ?? ESTILO_CORREDOR_DEFECTO),
          interactive: !modoTrazado,
        };
      },
      onEachFeature: (feature, layer) => {
        if (modoTrazado) {
          return;
        }

        const propiedades = feature?.properties ?? {};
        layer.bindTooltip(propiedades.nombreSector ?? 'Corredor de mayor uso', {
          sticky: true,
        });

        const render = renderPopupSectorRef.current;
        const contenido = render
          ? render(feature)
          : crearPopupSectorPorDefecto(feature);

        if (contenido) {
          layer.bindPopup(contenido);
        }
      },
    }).addTo(grupo);
  }, [corredores, estiloSector, modoTrazado]);

  useEffect(() => {
    const grupo = gruposRef.current?.trayectoria;

    if (!grupo) {
      return;
    }

    grupo.clearLayers();

    const puntos = obtenerPuntosTrayectoria(trayectoria);

    if (puntos.length === 0) {
      return;
    }

    if (puntos.length === 1) {
      const puntoUnico = L.circleMarker(puntos[0], {
        radius: 6,
        color: '#ffffff',
        weight: 2,
        fillColor: COLOR_PRIMARIO,
        fillOpacity: 1,
      });
      puntoUnico.bindTooltip('Punto de ruta', {
        direction: 'top',
        offset: [0, -8],
      });
      puntoUnico.addTo(grupo);
      puntoUnico.bringToFront?.();
      return;
    }

    L.polyline(puntos, {
      color: COLOR_PRIMARIO,
      weight: 4,
      opacity: 0.85,
      lineJoin: 'round',
    }).addTo(grupo);

    if (puntos.length <= 25) {
      puntos.slice(1, -1).forEach((punto) => {
        L.circleMarker(punto, {
          radius: 2.5,
          color: '#ffffff',
          weight: 1,
          fillColor: '#ffffff',
          fillOpacity: 0.9,
        }).addTo(grupo);
      });
    }

    const inicio = L.circleMarker(puntos[0], {
      radius: 5,
      color: '#ffffff',
      weight: 2,
      fillColor: COLOR_PRIMARIO,
      fillOpacity: 1,
    });
    inicio.bindTooltip('Inicio de ruta', {
      direction: 'top',
      offset: [0, -8],
    });
    inicio.addTo(grupo);

    const fin = L.circleMarker(puntos[puntos.length - 1], {
      radius: 5,
      color: '#ffffff',
      weight: 2,
      fillColor: COLOR_SECUNDARIO,
      fillOpacity: 1,
    });
    fin.bindTooltip('Fin de ruta', {
      direction: 'top',
      offset: [0, -8],
    });
    fin.addTo(grupo);
    fin.bringToFront?.();
  }, [trayectoria]);

  useEffect(() => {
    const grupo = gruposRef.current?.radioAnclaje;

    if (!grupo) {
      return;
    }

    grupo.clearLayers();

    if (radioLat === null || radioLng === null || radioMetros === null) {
      return;
    }

    const circulo = L.circle([radioLat, radioLng], {
      radius: radioMetros,
      color: COLOR_RADIO,
      weight: 2,
      fillColor: COLOR_RADIO,
      fillOpacity: 0.12,
      dashArray: '4 4',
      interactive: !modoTrazado,
    });

    if (!modoTrazado) {
      circulo.bindTooltip(`Radio de anclaje (${radioMetros} m)`, {
        sticky: true,
      });
    }
    circulo.addTo(grupo);
  }, [radioLat, radioLng, radioMetros, modoTrazado]);

  useEffect(() => {
    const grupo = gruposRef.current?.estaciones;

    if (!grupo) {
      return;
    }

    grupo.clearLayers();

    if (!estaciones || typeof estaciones !== 'object') {
      return;
    }

    L.geoJSON(estaciones, {
      filter: (feature) => feature?.properties?.estacionActiva !== false,
      pointToLayer: (feature, latlng) =>
        L.circleMarker(latlng, {
          radius: 7,
          color: '#ffffff',
          weight: 2,
          fillColor: COLOR_PRIMARIO,
          fillOpacity: 0.95,
        }),
      onEachFeature: (feature, layer) => {
        layer.bindTooltip(
          feature?.properties?.nombreEstacion ?? 'Estación',
          {
            direction: 'top',
            offset: [0, -6],
          },
        );

        const render = renderPopupEstacionRef.current;
        const contenido = render
          ? render(feature)
          : crearPopupEstacionPorDefecto(feature);

        if (contenido) {
          layer.bindPopup(contenido);
        }
      },
    }).addTo(grupo);
  }, [estaciones]);

  useEffect(() => {
    const grupo = gruposRef.current?.marcadores;

    if (!grupo) {
      return;
    }

    grupo.clearLayers();

    if (!Array.isArray(marcadores)) {
      return;
    }

    marcadores.forEach((marcador) => {
      const posicion = normalizarLatLng(marcador?.posicion);

      if (!posicion) {
        return;
      }

      const circulo = L.circleMarker(posicion, {
        radius: marcador?.radio ?? 9,
        color: marcador?.borde ?? '#ffffff',
        weight: 3,
        fillColor: marcador?.color ?? COLOR_SECUNDARIO,
        fillOpacity: 1,
      });

      if (marcador?.etiqueta) {
        circulo.bindTooltip(marcador.etiqueta, {
          direction: 'top',
          offset: [0, -8],
        });
      }

      circulo.addTo(grupo);
      circulo.bringToFront?.();
    });
  }, [marcadores]);

  useEffect(() => {
    const grupo = gruposRef.current?.marcadorSeleccion;

    if (!grupo) {
      return;
    }

    grupo.clearLayers();

    if (marcadorLat === null || marcadorLng === null) {
      return;
    }

    const marcador = L.circleMarker([marcadorLat, marcadorLng], {
      radius: 9,
      color: '#ffffff',
      weight: 3,
      fillColor: COLOR_SECUNDARIO,
      fillOpacity: 1,
    });

    marcador.bindTooltip('Punto seleccionado', {
      direction: 'top',
      offset: [0, -8],
    });
    marcador.addTo(grupo);
    marcador.bringToFront?.();
  }, [marcadorLat, marcadorLng]);

  const tieneAreasOperacion =
    Array.isArray(areasOperacion?.features) &&
    areasOperacion.features.some(
      (feature) => feature?.properties?.activa !== false,
    );
  const tieneZonasVelocidad =
    Array.isArray(zonasVelocidadReducida?.features) &&
    zonasVelocidadReducida.features.some(
      (feature) => feature?.properties?.activa !== false,
    );
  const tieneEstaciones =
    Array.isArray(estaciones?.features) &&
    estaciones.features.some(
      (feature) => feature?.properties?.estacionActiva !== false,
    );
  const tieneCorredores =
    Array.isArray(corredores?.features) && corredores.features.length > 0;

  const itemsLeyenda = [];

  if (tieneAreasOperacion) {
    itemsLeyenda.push({
      etiqueta: 'Área de operación',
      fondo: 'rgba(15, 118, 110, 0.12)',
      borde: `2px solid ${COLOR_PRIMARIO}`,
      forma: 'cuadrado',
    });
  }

  if (tieneZonasVelocidad) {
    itemsLeyenda.push({
      etiqueta: 'Zona de velocidad reducida',
      fondo: 'rgba(245, 158, 11, 0.3)',
      borde: `2px solid ${COLOR_SECUNDARIO}`,
      forma: 'cuadrado',
    });
  }

  if (tieneEstaciones) {
    itemsLeyenda.push({
      etiqueta: 'Estaciones',
      fondo: COLOR_PRIMARIO,
      borde: '2px solid #ffffff',
      forma: 'circulo',
    });
  }

  if (radioMetros !== null) {
    itemsLeyenda.push({
      etiqueta: `Radio de anclaje (${radioMetros} m)`,
      fondo: 'rgba(22, 163, 74, 0.15)',
      borde: `2px dashed ${COLOR_RADIO}`,
      forma: 'circulo',
    });
  }

  if (tieneTrayectoria) {
    itemsLeyenda.push({
      etiqueta: 'Trayectoria GPS',
      fondo: COLOR_PRIMARIO,
      borde: 'none',
      forma: 'linea',
    });
  }

  if (tieneCorredores) {
    itemsLeyenda.push({
      etiqueta: 'Corredores de mayor uso',
      fondo: 'rgba(245, 158, 11, 0.25)',
      borde: `2px solid ${COLOR_SECUNDARIO}`,
      forma: 'cuadrado',
    });
  }

  return (
    <Box
      sx={{
        position: 'relative',
        width: '100%',
        height: altura,
        borderRadius: 2,
        overflow: 'hidden',
        border: '1px solid',
        borderColor: 'divider',
      }}
    >
      <div
        ref={contenedorRef}
        role="application"
        aria-label="Mapa interactivo de Santiago"
        style={{ width: '100%', height: '100%' }}
      />

      <Box
        sx={{
          position: 'absolute',
          top: 12,
          right: 12,
          zIndex: 1100,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          gap: 1,
        }}
      >
        <Button
          size="small"
          variant="contained"
          startIcon={<LayersIcon />}
          onClick={() => setMostrarLeyenda((valor) => !valor)}
          sx={{
            bgcolor: 'background.paper',
            color: 'text.primary',
            boxShadow: 2,
            '&:hover': { bgcolor: 'grey.100' },
          }}
        >
          Leyenda
        </Button>

        {mostrarLeyenda && itemsLeyenda.length > 0 && (
          <Paper elevation={3} sx={{ p: 1.5, borderRadius: 2, minWidth: 190 }}>
            <Typography
              variant="caption"
              sx={{ fontWeight: 700, display: 'block', mb: 1 }}
            >
              Leyenda
            </Typography>

            <Stack spacing={0.75}>
              {itemsLeyenda.map((item) => (
                <Stack
                  key={item.etiqueta}
                  direction="row"
                  spacing={1}
                  alignItems="center"
                >
                  <Box
                    sx={{
                      width: 14,
                      height: item.forma === 'linea' ? 4 : 14,
                      borderRadius: item.forma === 'circulo' ? '50%' : '2px',
                      bgcolor: item.fondo,
                      border: item.borde,
                      flexShrink: 0,
                    }}
                  />
                  <Typography variant="caption">{item.etiqueta}</Typography>
                </Stack>
              ))}
            </Stack>
          </Paper>
        )}
      </Box>
    </Box>
  );
}
