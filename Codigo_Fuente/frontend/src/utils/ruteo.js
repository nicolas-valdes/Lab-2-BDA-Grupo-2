// Motor de ruteo vial para "Bici & Scoot" (Santiago Centro — Providencia).
//
// Combina dos estrategias complementarias:
// 1. Ruteo vial en línea con OSRM público (perfil 'cycling', geometría GeoJSON [lon, lat]).
// 2. Fallback offline determinista mediante Dijkstra sobre una red vial real simplificada
//    de Santiago y Providencia (Alameda, Paseo Ahumada, Monjitas/Merced, Parque Forestal,
//    General Bustamante y Av. Providencia), para garantizar rutas por calles incluso sin internet.

import { aLatLng } from './geo.js';
import {
  ESTACIONES_BASE_RUTEO,
  RUTAS_ESTACIONES_OFFLINE,
} from './rutasEstacionesOffline.js';

const OSRM_BASE_URL = 'https://router.project-osrm.org/route/v1/cycling';
const OSRM_TIMEOUT_MS = 2500;
const METROS_POR_GRADO_LAT = 111320;

// Límites de respaldo del área de operación semilla (DB.sql: zonas_operacion #1).
const LIMITES_OPERACION_RESPALDO = {
  minLat: -33.455,
  maxLat: -33.41,
  minLng: -70.665,
  maxLng: -70.595,
};

// Grafo vial offline en formato Leaflet [latitud, longitud] siguiendo ejes reales.
const NODOS_VIALES_SANTIAGO = {
  plaza_armas: [-33.4372, -70.6506],
  ahumada_agustinas: [-33.4401, -70.6509],
  ahumada_alameda: [-33.4426, -70.6512],
  uchile: [-33.443, -70.6518],
  alameda_santa_rosa: [-33.4422, -70.6458],
  alameda_miraflores: [-33.4414, -70.6439],
  alameda_irene: [-33.4385, -70.6378],
  monjitas_miraflores: [-33.4368, -70.6442],
  parque_forestal: [-33.4348, -70.6432],
  forestal_purisima: [-33.4357, -70.6382],
  merced_irene: [-33.4371, -70.6372],
  baquedano: [-33.4371, -70.6344],
  bustamante_rancagua: [-33.44, -70.6329],
  parque_bustamante: [-33.4427, -70.6315],
  bustamante_irarrazaval: [-33.4485, -70.6302],
  providencia_salvador: [-33.4344, -70.626],
  providencia_montt: [-33.4293, -70.6188],
  providencia_valdivia: [-33.4247, -70.6138],
  los_leones: [-33.4207, -70.6095],
  alameda_brasil_fuera: [-33.4452, -70.6685],
  apoquindo_tobalaba_fuera: [-33.4165, -70.5915],
};

const ARISTAS_VIALES_SANTIAGO = [
  ['plaza_armas', 'ahumada_agustinas'],
  ['ahumada_agustinas', 'ahumada_alameda'],
  ['ahumada_alameda', 'uchile'],
  ['uchile', 'alameda_brasil_fuera'],
  ['ahumada_alameda', 'alameda_santa_rosa'],
  ['alameda_santa_rosa', 'alameda_miraflores'],
  ['alameda_miraflores', 'alameda_irene'],
  ['alameda_irene', 'baquedano'],
  ['plaza_armas', 'monjitas_miraflores'],
  ['alameda_miraflores', 'monjitas_miraflores'],
  ['monjitas_miraflores', 'parque_forestal'],
  ['parque_forestal', 'forestal_purisima'],
  ['monjitas_miraflores', 'merced_irene'],
  ['forestal_purisima', 'merced_irene'],
  ['forestal_purisima', 'baquedano'],
  ['merced_irene', 'baquedano'],
  ['alameda_irene', 'merced_irene'],
  ['baquedano', 'bustamante_rancagua'],
  ['bustamante_rancagua', 'parque_bustamante'],
  ['parque_bustamante', 'bustamante_irarrazaval'],
  ['baquedano', 'providencia_salvador'],
  ['providencia_salvador', 'providencia_montt'],
  ['providencia_montt', 'providencia_valdivia'],
  ['providencia_valdivia', 'los_leones'],
  ['los_leones', 'apoquindo_tobalaba_fuera'],
];

function construirAdyacencia() {
  const mapa = new Map();

  for (const id of Object.keys(NODOS_VIALES_SANTIAGO)) {
    mapa.set(id, []);
  }

  for (const [origen, destino] of ARISTAS_VIALES_SANTIAGO) {
    const peso = distanciaMetros(
      NODOS_VIALES_SANTIAGO[origen],
      NODOS_VIALES_SANTIAGO[destino],
    );
    mapa.get(origen).push({ nodo: destino, peso });
    mapa.get(destino).push({ nodo: origen, peso });
  }

  return mapa;
}

const ADYACENCIA_SANTIAGO = construirAdyacencia();

/**
 * Valida si un par [lat, lng] tiene coordenadas numéricas reales dentro de rango WGS 84.
 *
 * @param { unknown } punto Coordenada candidata en formato [lat, lng].
 * @returns { number[] | null } Par [lat, lng] normalizado o null.
 */
export function normalizarLatLng(punto) {
  if (!Array.isArray(punto) || punto.length < 2) return null;
  if (punto[0] === null || punto[0] === '' || punto[1] === null || punto[1] === '') {
    return null;
  }

  const lat = Number(punto[0]);
  const lng = Number(punto[1]);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }

  return [lat, lng];
}

/**
 * Calcula la distancia aproximada en metros reales entre dos puntos [lat, lng].
 *
 * @param { number[] } origen Punto A en formato [lat, lng].
 * @param { number[] } destino Punto B en formato [lat, lng].
 * @returns { number } Distancia en metros.
 */
export function distanciaMetros(origen, destino) {
  const p1 = normalizarLatLng(origen);
  const p2 = normalizarLatLng(destino);
  if (!p1 || !p2) return Infinity;

  const latMediaRad = (((p1[0] + p2[0]) / 2) * Math.PI) / 180;
  const metrosPorGradoLng = METROS_POR_GRADO_LAT * Math.cos(latMediaRad);
  const dLat = (p2[0] - p1[0]) * METROS_POR_GRADO_LAT;
  const dLng = (p2[1] - p1[1]) * metrosPorGradoLng;

  return Math.hypot(dLat, dLng);
}

/**
 * Filtra coordenadas inválidas y elimina puntos consecutivos prácticamente idénticos,
 * comparando siempre contra el último punto válido conservado.
 *
 * @param { Array<number[]> } puntos Lista de puntos [lat, lng].
 * @returns { Array<number[]> } Lista limpia de puntos [lat, lng].
 */
export function limpiarPuntosRuta(puntos) {
  if (!Array.isArray(puntos)) return [];

  const limpios = [];

  for (const candidato of puntos) {
    const normalizado = normalizarLatLng(candidato);
    if (!normalizado) continue;

    const ultimo = limpios[limpios.length - 1];
    if (
      !ultimo ||
      Math.abs(normalizado[0] - ultimo[0]) > 1e-7 ||
      Math.abs(normalizado[1] - ultimo[1]) > 1e-7
    ) {
      limpios.push(normalizado);
    }
  }

  return limpios;
}

function interpolarTramo(inicio, fin, pasos = 4) {
  const total = Math.max(2, pasos);
  const puntos = [];

  for (let i = 0; i < total; i += 1) {
    const t = i / (total - 1);
    puntos.push([
      inicio[0] + (fin[0] - inicio[0]) * t,
      inicio[1] + (fin[1] - inicio[1]) * t,
    ]);
  }

  return puntos;
}

function nodoMasCercano(punto) {
  let mejorId = null;
  let mejorDistancia = Infinity;

  for (const [id, coord] of Object.entries(NODOS_VIALES_SANTIAGO)) {
    const d = distanciaMetros(punto, coord);
    if (d < mejorDistancia) {
      mejorDistancia = d;
      mejorId = id;
    }
  }

  return { id: mejorId, distancia: mejorDistancia };
}

function dijkstraGrafoLocal(idInicio, idFin) {
  if (!idInicio || !idFin) return [];
  if (idInicio === idFin) return [NODOS_VIALES_SANTIAGO[idInicio]];

  const distancias = new Map();
  const previos = new Map();
  const pendientes = new Set(Object.keys(NODOS_VIALES_SANTIAGO));

  for (const id of pendientes) {
    distancias.set(id, Infinity);
  }
  distancias.set(idInicio, 0);

  while (pendientes.size > 0) {
    let actual = null;
    let menor = Infinity;

    for (const id of pendientes) {
      const d = distancias.get(id);
      if (d < menor) {
        menor = d;
        actual = id;
      }
    }

    if (!actual || actual === idFin) break;
    pendientes.delete(actual);

    for (const vecino of ADYACENCIA_SANTIAGO.get(actual) ?? []) {
      if (!pendientes.has(vecino.nodo)) continue;
      const nueva = menor + vecino.peso;
      if (nueva < distancias.get(vecino.nodo)) {
        distancias.set(vecino.nodo, nueva);
        previos.set(vecino.nodo, actual);
      }
    }
  }

  if (!previos.has(idFin)) {
    return [NODOS_VIALES_SANTIAGO[idInicio], NODOS_VIALES_SANTIAGO[idFin]];
  }

  const camino = [];
  let cursor = idFin;
  while (cursor) {
    camino.unshift(NODOS_VIALES_SANTIAGO[cursor]);
    cursor = previos.get(cursor);
  }

  return camino;
}

function buscarEstacionBaseCercana(punto, maxMetros = 260) {
  let mejor = null;
  let mejorDist = Infinity;

  for (const est of ESTACIONES_BASE_RUTEO) {
    const d = distanciaMetros(punto, est.coord);
    if (d < mejorDist) {
      mejorDist = d;
      mejor = est;
    }
  }

  return mejorDist <= maxMetros ? mejor : null;
}

function obtenerRutaPrecalculada(origen, destino) {
  const estOrigen = buscarEstacionBaseCercana(origen, 260);
  const estDestino = buscarEstacionBaseCercana(destino, 260);

  if (!estOrigen || !estDestino || estOrigen.id === estDestino.id) {
    return null;
  }

  const claveDirecta = `${estOrigen.id}-${estDestino.id}`;
  const claveInversa = `${estDestino.id}-${estOrigen.id}`;
  let polilinea = null;

  if (RUTAS_ESTACIONES_OFFLINE[claveDirecta]) {
    polilinea = RUTAS_ESTACIONES_OFFLINE[claveDirecta].map((p) => [p[0], p[1]]);
  } else if (RUTAS_ESTACIONES_OFFLINE[claveInversa]) {
    polilinea = [...RUTAS_ESTACIONES_OFFLINE[claveInversa]]
      .reverse()
      .map((p) => [p[0], p[1]]);
  }

  if (!polilinea || polilinea.length < 2) {
    return null;
  }

  // Recortar en los vértices más cercanos a origen/destino para evitar retrocesos (ej. anclaje a 10 m o rechazo a 160 m).
  const indiceMasCercano = (lista, objetivo) => {
    let idx = 0;
    let mejor = Infinity;
    for (let i = 0; i < lista.length; i += 1) {
      const d = distanciaMetros(lista[i], objetivo);
      if (d < mejor) {
        mejor = d;
        idx = i;
      }
    }
    return idx;
  };

  const idxInicio = indiceMasCercano(polilinea, origen);
  const idxFin = indiceMasCercano(polilinea, destino);
  if (idxInicio < idxFin) {
    polilinea = polilinea.slice(idxInicio, idxFin + 1);
  }

  if (distanciaMetros(origen, polilinea[0]) > 2) {
    polilinea.unshift(origen);
  }
  if (distanciaMetros(polilinea[polilinea.length - 1], destino) > 2) {
    polilinea.push(destino);
  }

  return limpiarPuntosRuta(polilinea);
}

function calcularTramoLocal(origen, destino) {
  const distanciaDirecta = distanciaMetros(origen, destino);
  if (distanciaDirecta <= 140) {
    return interpolarTramo(origen, destino, 3);
  }

  const precalculada = obtenerRutaPrecalculada(origen, destino);
  if (precalculada && precalculada.length >= 2) {
    return precalculada;
  }

  const entrada = nodoMasCercano(origen);
  const salida = nodoMasCercano(destino);

  // Si los puntos están muy lejos de la red conocida, interpolamos suavemente.
  if (entrada.distancia > 1800 && salida.distancia > 1800) {
    return interpolarTramo(origen, destino, 5);
  }

  const rutaGrafo = dijkstraGrafoLocal(entrada.id, salida.id);
  const densificada = [];

  const secuencia = [origen, ...rutaGrafo, destino];
  for (let i = 0; i < secuencia.length - 1; i += 1) {
    const tramo = interpolarTramo(secuencia[i], secuencia[i + 1], 3);
    if (i > 0) tramo.shift();
    densificada.push(...tramo);
  }

  return limpiarPuntosRuta(densificada);
}

/**
 * Calcula una ruta offline siguiendo ejes viales reales de Santiago/Providencia.
 *
 * @param { Array<number[]> } waypoints Puntos [lat, lng] por donde debe pasar la ruta.
 * @returns { Array<number[]> } Polilínea [lat, lng] con al menos 2 puntos.
 */
export function calcularRutaLocalSantiago(waypoints) {
  const limpios = limpiarPuntosRuta(waypoints);
  if (limpios.length < 2) return limpios;

  const acumulado = [];
  for (let i = 0; i < limpios.length - 1; i += 1) {
    const tramo = calcularTramoLocal(limpios[i], limpios[i + 1]);
    if (i > 0) tramo.shift();
    acumulado.push(...tramo);
  }

  return limpiarPuntosRuta(acumulado);
}

function crearSignalConTimeout(signalExterno, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const abortarDesdeExterno = () => controller.abort();
  if (signalExterno) {
    if (signalExterno.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      signalExterno.addEventListener('abort', abortarDesdeExterno, { once: true });
    }
  }

  const limpiar = () => {
    clearTimeout(timer);
    if (signalExterno) {
      signalExterno.removeEventListener('abort', abortarDesdeExterno);
    }
  };

  return { signal: controller.signal, limpiar };
}

async function consultarOsrm(waypoints, signalExterno) {
  // OSRM exige coordenadas en orden GeoJSON: lon,lat;lon,lat
  const segmentoCoords = waypoints
    .map(([lat, lng]) => `${lng.toFixed(6)},${lat.toFixed(6)}`)
    .join(';');
  const url = `${OSRM_BASE_URL}/${segmentoCoords}?overview=full&geometries=geojson`;

  const { signal, limpiar } = crearSignalConTimeout(signalExterno, OSRM_TIMEOUT_MS);
  try {
    const respuesta = await fetch(url, { signal });
    if (!respuesta.ok) return null;

    const datos = await respuesta.json();
    const coordsGeoJson = datos?.routes?.[0]?.geometry?.coordinates;
    if (!Array.isArray(coordsGeoJson) || coordsGeoJson.length < 2) {
      return null;
    }

    const puntosLatLng = coordsGeoJson.map((c) => aLatLng(c)).filter(Boolean);
    return puntosLatLng.length >= 2 ? puntosLatLng : null;
  } catch (err) {
    if (signalExterno?.aborted) throw err;
    return null;
  } finally {
    limpiar();
  }
}

/**
 * Calcula una ruta por calles reales pasando por los waypoints indicados ([lat, lng]).
 * Intenta primero OSRM ('cycling') y cae automáticamente al grafo vial local de Santiago.
 *
 * @param { Array<number[]> } waypoints Lista de puntos [lat, lng] (mínimo 2).
 * @param {{ signal?: AbortSignal, preservarExtremos?: boolean }} [opciones] Opciones.
 * @returns { Promise<{ puntos: Array<number[]>, fuente: 'osrm' | 'local' }> } Ruta calculada.
 */
export async function calcularRutaPorCalles(waypoints, opciones = {}) {
  const { signal, preservarExtremos = true } = opciones;
  const puntosBase = limpiarPuntosRuta(waypoints);

  if (puntosBase.length < 2) {
    return { puntos: puntosBase, fuente: 'local' };
  }

  let puntosOsrm = await consultarOsrm(puntosBase, signal);
  if (puntosOsrm) {
    if (preservarExtremos) {
      const inicio = puntosBase[0];
      const fin = puntosBase[puntosBase.length - 1];
      if (distanciaMetros(inicio, puntosOsrm[0]) > 3) {
        puntosOsrm = [inicio, ...puntosOsrm];
      }
      if (distanciaMetros( puntosOsrm[puntosOsrm.length - 1], fin) > 3) {
        puntosOsrm = [...puntosOsrm, fin];
      }
    }
    const limpios = limpiarPuntosRuta(puntosOsrm);
    if (limpios.length >= 2) {
      return { puntos: limpios, fuente: 'osrm' };
    }
  }

  return {
    puntos: calcularRutaLocalSantiago(puntosBase),
    fuente: 'local',
  };
}

/**
 * Desplaza un punto una distancia exacta en metros desde destino hacia origen (o en un ángulo fijo).
 */
export function desplazarDesdePunto(centro, referencia, metrosObjetivo) {
  const [latC, lngC] = centro;
  const metrosPorGradoLng =
    METROS_POR_GRADO_LAT * Math.cos((latC * Math.PI) / 180) || METROS_POR_GRADO_LAT;

  if (referencia) {
    const dLat = (referencia[0] - latC) * METROS_POR_GRADO_LAT;
    const dLng = (referencia[1] - lngC) * metrosPorGradoLng;
    const norm = Math.hypot(dLat, dLng);

    if (norm > 5) {
      return [
        latC + ((dLat / norm) * metrosObjetivo) / METROS_POR_GRADO_LAT,
        lngC + ((dLng / norm) * metrosObjetivo) / metrosPorGradoLng,
      ];
    }
  }

  // Dirección noreste a 45° cuando origen y destino coinciden.
  const componente = metrosObjetivo / Math.SQRT2;
  return [
    latC + componente / METROS_POR_GRADO_LAT,
    lngC + componente / metrosPorGradoLng,
  ];
}

function puntoEnAnillo(latLng, anilloGeoJson) {
  if (!Array.isArray(anilloGeoJson) || anilloGeoJson.length < 4) return false;
  const x = latLng[1];
  const y = latLng[0];
  let dentro = false;

  for (let i = 0, j = anilloGeoJson.length - 1; i < anilloGeoJson.length; j = i, i += 1) {
    const xi = Number(anilloGeoJson[i]?.[0]);
    const yi = Number(anilloGeoJson[i]?.[1]);
    const xj = Number(anilloGeoJson[j]?.[0]);
    const yj = Number(anilloGeoJson[j]?.[1]);

    const intersecta =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersecta) dentro = !dentro;
  }

  return dentro;
}

/**
 * Verifica en cliente si un punto [lat, lng] cae dentro de algún polígono activo de operación.
 */
export function estaDentroDeAreaOperacion(puntoLatLng, areasOperacionGeoJson) {
  const features = Array.isArray(areasOperacionGeoJson?.features)
    ? areasOperacionGeoJson.features
    : [];
  const activas = features.filter((f) => f?.properties?.activa !== false);

  if (activas.length === 0) {
    return (
      puntoLatLng[0] >= LIMITES_OPERACION_RESPALDO.minLat &&
      puntoLatLng[0] <= LIMITES_OPERACION_RESPALDO.maxLat &&
      puntoLatLng[1] >= LIMITES_OPERACION_RESPALDO.minLng &&
      puntoLatLng[1] <= LIMITES_OPERACION_RESPALDO.maxLng
    );
  }

  for (const feature of activas) {
    const geom = feature?.geometry;
    if (geom?.type === 'Polygon' && puntoEnAnillo(puntoLatLng, geom.coordinates?.[0])) {
      return true;
    }
    if (geom?.type === 'MultiPolygon') {
      for (const pol of geom.coordinates ?? []) {
        if (puntoEnAnillo(puntoLatLng, pol?.[0])) return true;
      }
    }
  }

  return false;
}

function centroideAnillo(anillo) {
  if (!Array.isArray(anillo) || anillo.length < 4) return null;

  let dobleArea = 0;
  let acumLat = 0;
  let acumLng = 0;

  for (let i = 0; i < anillo.length - 1; i += 1) {
    const lng1 = Number(anillo[i]?.[0]);
    const lat1 = Number(anillo[i]?.[1]);
    const lng2 = Number(anillo[i + 1]?.[0]);
    const lat2 = Number(anillo[i + 1]?.[1]);
    if (
      !Number.isFinite(lng1) ||
      !Number.isFinite(lat1) ||
      !Number.isFinite(lng2) ||
      !Number.isFinite(lat2)
    ) {
      return null;
    }

    const factor = lng1 * lat2 - lng2 * lat1;
    dobleArea += factor;
    acumLng += (lng1 + lng2) * factor;
    acumLat += (lat1 + lat2) * factor;
  }

  if (Math.abs(dobleArea) < 1e-12) return null;
  return [acumLat / (3 * dobleArea), acumLng / (3 * dobleArea)];
}

/**
 * Elige la zona de velocidad reducida activa que genera el menor desvío entre origen y destino.
 */
export function seleccionarMejorZonaReducida(origen, destino, zonasVelocidadGeoJson) {
  const features = Array.isArray(zonasVelocidadGeoJson?.features)
    ? zonasVelocidadGeoJson.features
    : [];

  let mejor = null;
  let menorCosto = Infinity;

  for (const feature of features) {
    if (feature?.properties?.activa === false) continue;

    const geom = feature?.geometry;
    const anillo =
      geom?.type === 'Polygon'
        ? geom.coordinates?.[0]
        : geom?.type === 'MultiPolygon'
          ? geom.coordinates?.[0]?.[0]
          : null;
    const centroide = centroideAnillo(anillo);
    if (!centroide) continue;

    const costo = distanciaMetros(origen, centroide) + distanciaMetros(centroide, destino);
    if (costo < menorCosto) {
      menorCosto = costo;
      mejor = {
        centroide,
        nombreZona: feature?.properties?.nombreZona ?? 'Zona de velocidad reducida',
      };
    }
  }

  return mejor;
}

function extraerLimitesOperacion(areasOperacionGeoJson) {
  const features = Array.isArray(areasOperacionGeoJson?.features)
    ? areasOperacionGeoJson.features.filter((f) => f?.properties?.activa !== false)
    : [];

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const feature of features) {
    const geom = feature?.geometry;
    const anillos =
      geom?.type === 'Polygon'
        ? [geom.coordinates?.[0]]
        : geom?.type === 'MultiPolygon'
          ? (geom.coordinates ?? []).map((p) => p?.[0])
          : [];

    for (const anillo of anillos) {
      for (const par of anillo ?? []) {
        const lng = Number(par?.[0]);
        const lat = Number(par?.[1]);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          minLat = Math.min(minLat, lat);
          maxLat = Math.max(maxLat, lat);
          minLng = Math.min(minLng, lng);
          maxLng = Math.max(maxLng, lng);
        }
      }
    }
  }

  if (!Number.isFinite(minLat)) return LIMITES_OPERACION_RESPALDO;
  return { minLat, maxLat, minLng, maxLng };
}

/**
 * Escenario 1: Ruta válida por calles que termina a ~10 m de la estación destino (<= 30 m).
 */
export async function generarRutaValidaPorCalles(origen, destino, opciones = {}) {
  const puntoAnclaje = desplazarDesdePunto(destino, origen, 10);
  return calcularRutaPorCalles([origen, puntoAnclaje], opciones);
}

/**
 * Escenario 2: Ruta válida por calles que atraviesa la zona de velocidad reducida activa más conveniente
 * y termina a ~10 m de la estación destino (dispara ST_Intersects + anclaje válido <= 30 m).
 */
export async function generarRutaCruceZonaPorCalles(
  origen,
  destino,
  zonasVelocidadGeoJson,
  opciones = {},
) {
  const zona = seleccionarMejorZonaReducida(origen, destino, zonasVelocidadGeoJson);
  if (!zona) return null;

  const puntoAnclaje = desplazarDesdePunto(destino, zona.centroide, 10);
  const resultado = await calcularRutaPorCalles(
    [origen, zona.centroide, puntoAnclaje],
    opciones,
  );

  // Garantizar que el centroide de la zona quede incluido por si OSRM bordeó el parque por fuera.
  const incluyeZona = resultado.puntos.some(
    (p) => distanciaMetros(p, zona.centroide) <= 45,
  );
  if (!incluyeZona) {
    const tramos1 = await calcularRutaPorCalles([origen, zona.centroide], opciones);
    const tramos2 = await calcularRutaPorCalles([zona.centroide, puntoAnclaje], opciones);
    return {
      puntos: limpiarPuntosRuta([...tramos1.puntos, ...tramos2.puntos]),
      fuente: tramos1.fuente === 'osrm' && tramos2.fuente === 'osrm' ? 'osrm' : 'local',
      nombreZona: zona.nombreZona,
    };
  }

  return { ...resultado, nombreZona: zona.nombreZona };
}

/**
 * Escenario 3: Ruta por calles que termina DENTRO del área de operación pero a ~160 m del destino
 * (prueba rechazo 409 de ST_DWithin > 30 m).
 */
export async function generarRutaRechazoDistancia(
  origen,
  destino,
  areasOperacionGeoJson,
  opciones = {},
) {
  const candidatos = [
    desplazarDesdePunto(destino, origen, 160),
    [destino[0] + 160 / METROS_POR_GRADO_LAT, destino[1]],
    [destino[0] - 160 / METROS_POR_GRADO_LAT, destino[1]],
    [destino[0], destino[1] + 160 / (METROS_POR_GRADO_LAT * 0.834)],
    [destino[0], destino[1] - 160 / (METROS_POR_GRADO_LAT * 0.834)],
  ];

  const puntoLejos =
    candidatos.find((p) => estaDentroDeAreaOperacion(p, areasOperacionGeoJson)) ??
    candidatos[0];

  return calcularRutaPorCalles([origen, puntoLejos], opciones);
}

/**
 * Escenario 4: Ruta por calles que termina FUERA del polígono activo de zonas_operacion
 * (prueba rechazo 409 de ST_Contains).
 */
export async function generarRutaRechazoFueraArea(
  origen,
  destino,
  areasOperacionGeoJson,
  opciones = {},
) {
  const limites = extraerLimitesOperacion(areasOperacionGeoJson);
  const margenLat = 380 / METROS_POR_GRADO_LAT;
  const margenLng = 380 / (METROS_POR_GRADO_LAT * 0.834);

  const candidatos = [
    [destino[0], limites.minLng - margenLng],
    [destino[0], limites.maxLng + margenLng],
    [limites.maxLat + margenLat, destino[1]],
    [limites.minLat - margenLat, destino[1]],
  ];

  candidatos.sort((a, b) => distanciaMetros(destino, a) - distanciaMetros(destino, b));
  const puntoFuera =
    candidatos.find((p) => !estaDentroDeAreaOperacion(p, areasOperacionGeoJson)) ??
    candidatos[0];

  return calcularRutaPorCalles([origen, puntoFuera], opciones);
}
