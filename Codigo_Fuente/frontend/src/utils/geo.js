// Utilidades geoespaciales compartidas entre las vistas de Usuario y Operador.
//
// Regla crítica de coordenadas:
// - PostGIS / GeoJSON (RFC 7946) usan [longitud, latitud].
// - Leaflet usa [latitud, longitud].
// Toda conversión manual debe pasar por estos helpers para evitar inversiones.

// Centro de Santiago de Chile en formato Leaflet [latitud, longitud].
export const CENTRO_SANTIAGO = [-33.4372, -70.6506];

function convertirNumeroValido(valor) {
  if (valor === null || valor === undefined) {
    return null;
  }

  if (typeof valor === 'string' && valor.trim() === '') {
    return null;
  }

  const numero = Number(valor);

  return Number.isFinite(numero) ? numero : null;
}

function esLatitudValida(latitud) {
  return latitud !== null && latitud >= -90 && latitud <= 90;
}

function esLongitudValida(longitud) {
  return longitud !== null && longitud >= -180 && longitud <= 180;
}

/**
 * Convierte una coordenada GeoJSON [longitud, latitud] a formato Leaflet [latitud, longitud].
 *
 * @param {number[]} coordGeoJson Coordenada en orden [lon, lat].
 * @returns {number[] | null} Coordenada en orden [lat, lng] o null si es inválida.
 */
export function aLatLng(coordGeoJson) {
  if (!Array.isArray(coordGeoJson) || coordGeoJson.length < 2) {
    return null;
  }

  const longitud = convertirNumeroValido(coordGeoJson[0]);
  const latitud = convertirNumeroValido(coordGeoJson[1]);

  if (!esLatitudValida(latitud) || !esLongitudValida(longitud)) {
    return null;
  }

  return [latitud, longitud];
}

/**
 * Convierte una coordenada Leaflet [latitud, longitud] a formato GeoJSON [longitud, latitud].
 *
 * @param {number[]} latLng Coordenada en orden [lat, lng].
 * @returns {number[] | null} Coordenada en orden [lon, lat] o null si es inválida.
 */
export function aCoordGeoJson(latLng) {
  if (!Array.isArray(latLng) || latLng.length < 2) {
    return null;
  }

  const latitud = convertirNumeroValido(latLng[0]);
  const longitud = convertirNumeroValido(latLng[1]);

  if (!esLatitudValida(latitud) || !esLongitudValida(longitud)) {
    return null;
  }

  return [longitud, latitud];
}

/**
 * Construye un GeoJSON LineString RFC 7946 a partir de puntos Leaflet [lat, lng].
 *
 * @param {Array<number[]>} puntosLatLng Puntos en formato [latitud, longitud].
 * @returns {{ type: 'LineString', coordinates: Array<number[]> }} GeoJSON LineString.
 */
export function construirLineStringGeoJson(puntosLatLng) {
  const coordinates = (Array.isArray(puntosLatLng) ? puntosLatLng : [])
    .map((punto) => aCoordGeoJson(punto))
    .filter(Boolean);

  return {
    type: 'LineString',
    coordinates,
  };
}

/**
 * Extrae una lista de puntos [latitud, longitud] desde:
 * - una trayectoria GeoJSON LineString,
 * - un GeoJSON Feature que envuelva un LineString,
 * - o un arreglo directo de puntos [latitud, longitud].
 *
 * @param {Array<number[]> | object | null | undefined} trayectoria Trayectoria a normalizar.
 * @returns {Array<number[]>} Puntos válidos en formato Leaflet [lat, lng].
 */
export function obtenerPuntosTrayectoria(trayectoria) {
  if (!trayectoria) {
    return [];
  }

  if (Array.isArray(trayectoria)) {
    return trayectoria
      .map((punto) => {
        const coordenada = aCoordGeoJson(punto);
        return coordenada ? aLatLng(coordenada) : null;
      })
      .filter(Boolean);
  }

  const geometria =
    trayectoria.type === 'Feature' ? trayectoria.geometry : trayectoria;

  if (!geometria || geometria.type !== 'LineString') {
    return [];
  }

  const coordenadas = Array.isArray(geometria.coordinates)
    ? geometria.coordinates
    : [];

  return coordenadas.map((coordenada) => aLatLng(coordenada)).filter(Boolean);
}

/**
 * Formatea una distancia en metros de forma legible:
 * - Menor a 1000 m: "450 m".
 * - Mayor o igual a 1000 m: "1,24 km".
 *
 * @param {number | string | null | undefined} metros Distancia en metros.
 * @returns {string} Distancia formateada o "—" si no es válida.
 */
export function formatearDistancia(metros) {
  const valor = convertirNumeroValido(metros);

  if (valor === null) {
    return '—';
  }

  const metrosAbsolutos = Math.max(0, valor);

  if (metrosAbsolutos < 1000) {
    return `${Math.round(metrosAbsolutos)} m`;
  }

  return `${(metrosAbsolutos / 1000).toLocaleString('es-CL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} km`;
}
