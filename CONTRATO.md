# CONTRATO.md — Fuente Única de Verdad Técnica (Grupo 2 — Laboratorio 2)

> **Archivo compartido en Git (`main`).** Todo integrante del **Grupo 2** (y cualquier agente de IA que colabore en una rama) debe respetar este contrato **al pie de la letra** junto con [`AGENTS.md`](./AGENTS.md).  
> Los planes individuales (`PLAN.md` y `planes_equipo/PLAN_*.md`) **no redefinen** este documento: lo referencian para evitar desfases entre Backend, Base de Datos y Frontend.

- **Proyecto:** Sistema de Arriendo de Bicicletas y Scooters Compartidos (**"Bici & Scoot"**)
- **Entrega:** **28 de diciembre de 2026 hasta las 12:00 hrs**
- **Documentos compartidos en el repo:** [`AGENTS.md`](./AGENTS.md) · [`CONTRATO.md`](./CONTRATO.md) · [`ENUNCIADO2.md`](./ENUNCIADO2.md) · `TBD-Laboratorio 2.docx - TBD-Laboratorio 2.pdf`

---

## 1. Estado Actual de la Base del Repositorio

- **Ya completado y listo en `main`:**
  - Código fuente base migrado desde el Laboratorio 1 (`BDA-Grupo-2`), sin archivos de IDE, secretos ni entregables antiguos.
  - Código muerto real eliminado en Backend (sin perder ninguno de los 40 endpoints CRUD administrativos del Lab 1) y en Frontend (MSW y `@types/*` retirados; `springdoc-openapi` retirado).
  - Fase 0 cerrada y mergeada en `main`: `Base_De_Datos/Dockerfile` con `postgresql-16-cron`, `postgresql-16-postgis-3` y `postgresql-16-postgis-3-scripts`; `Base_De_Datos/DB.sql` con `CREATE EXTENSION IF NOT EXISTS postgis;` y filtro `WHERE estado_viaje = 'Finalizado' AND id_destino IS NOT NULL AND fecha_fin IS NOT NULL` en `mv_demanda_estacion_horaria`; `EstacionRepository.obtenerDisponibilidad()` con `LEFT JOIN`; `SecurityConfig.java` sin reglas duplicadas; `.dockerignore` en `backend/` y `frontend/`; `docker-compose.yaml` (manteniendo `container_name: bda_grupo2_*` por decisión del líder) y `vite.config.js` usando `VITE_PROXY_TARGET`; `.env.example` limpio; propagación de `P0001` en `ViajeService.finalizar` y `RebalanceoService.rebalancear`.
  - PRs #1–#4 de Santiago (`FE-2` parte 1) integrados en `main`: las 4 correcciones del Lab 1 (`FlotaPage` editar/eliminar/paginar, `EstacionesPage` eliminar/paginar, `AuditoriaPage` paginar, CRUDs `/operador/tipos-vehiculos` y `/operador/roles`) y los servicios `rebalanceoService` y `reporteService`.
  - Compilación Backend (`./mvnw clean compile`) y Frontend (`npm ci && npm run lint && npm run build`) verificadas sin errores en base Fase 0 (`oxlint` 0 errores en `main` tras PRs #1–#4).
- **Próximo hito inmediato en `main` (`BE-1` — Líder Técnico):**
  - Publicación del esquema espacial completo en `Base_De_Datos/DB.sql` (columnas PostGIS, 4 tablas nuevas, índices `GIST`, `trigger_sincronizar_ubicacion_estacion` y seeders de Santiago/Providencia enriquecidos para rebalanceo inteligente).
  - Actualización de concurrencia en `rebalancear_flota` (`FOR NO KEY UPDATE` y aislamiento `READ COMMITTED`).
  - DTOs GeoJSON (`GeoJsonFeatureDTO`, `GeoJsonFeatureCollectionDTO`, `MapaCapasDTO`), CRUDs `/api/zonas-operacion` y `/api/zonas-velocidad-reducida`, y endpoints `GET /api/estaciones/geojson` y `GET /api/mapa/capas`.

---

## 2. Reglas de Oro Rápidas (Resumen de `AGENTS.md`)

1. **Cero ORMs:** solo `JdbcTemplate` + `RowMapper` manuales + SQL/PL/pgSQL/PostGIS parametrizado (`?`).
2. **Spring Boot `4.0.8` + Jackson 3:** usar `tools.jackson.core.*` y `tools.jackson.databind.*` (`ObjectMapper`, `JsonNode`, `JsonParser`, `ValueDeserializer`). **Prohibido** importar `com.fasterxml.jackson.databind.*`. Las anotaciones permanecen en `com.fasterxml.jackson.annotation.*`.
3. **SRID único `4326` y orden de ejes `(longitud, latitud)`:**
   - PostGIS (`ST_MakePoint(lon, lat)`, `POINT(lon lat)`) y GeoJSON RFC 7946 (`[lon, lat]`): **primero LONGITUD (`≈ -70.65`), después LATITUD (`≈ -33.44`)**.
   - Leaflet (`center`, `Marker`, `Circle`, `Polyline`): **`[latitud, longitud]`**. La capa nativa GeoJSON de Leaflet sí interpreta `[lon, lat]` automáticamente.
4. **Índices `GIST` obligatorios** en toda columna `GEOMETRY(..., 4326)`.
5. **Casteo `::geography` obligatorio** para distancias/longitudes/radios en **metros reales** (`ST_DWithin`, `ST_Length`, `ST_Distance`). Para `ST_Contains` y `ST_Intersects`, usar `GEOMETRY(..., 4326)` directamente (aprovecha `GIST`).
6. **Concurrencia y errores SQL:** bloquear `estaciones` con **`FOR NO KEY UPDATE`** en orden ascendente de `id_estacion` en `rebalancear_flota`, `rebalancear_flota_inteligente` y `finalizar_viaje` (es compatible con el bloqueo `FOR KEY SHARE` que toma la FK de `INSERT INTO viajes` en `fn_iniciar_viaje`, eliminando el deadlock `40P01` sin modificar `fn_iniciar_viaje`). Estandarizar el nivel de aislamiento en **`READ COMMITTED`** para las operaciones con validación de capacidad (`rebalancear_flota`, `rebalancear_flota_inteligente`, `finalizar_viaje`), rechazando niveles distintos (`current_setting('transaction_isolation') <> 'read committed'`) para evitar sobreocupación al mezclar `SERIALIZABLE` con `READ COMMITTED`. Usar `RAISE EXCEPTION 'Error: <mensaje claro en español>'` (`SQLState = 'P0001'`) y limpiar tanto `"ERROR: "` como `"Error: "` en los servicios antes de responder `409 Conflict` / `400 Bad Request`.
7. **Frontend JS puro + `npm ci`:** solo `.js`/`.jsx` (sin TypeScript), `src/http-common.js` con rutas relativas `/api/...` (`withCredentials: true`), sin JWT en `localStorage`/`sessionStorage`, paleta MUI **"Bici & Scoot"** (`primary: '#0f766e'`, `secondary: '#f59e0b'`, `slotProps`), `npm run lint` (`oxlint`) y `npm run build` limpios. Si se agrega una dependencia en `package.json`, actualizar `package-lock.json` para que `npm ci` funcione en Docker.
8. **Seguridad RBAC:** todo endpoint nuevo debe declararse explícitamente en `SecurityConfig.java`.

---

## 3. Esquema Espacial Oficial (`Base_De_Datos/DB.sql`)

Todas las geometrías usan **`SRID 4326` (WGS 84)** y **índice `USING GIST` obligatorio**.

### 3.1 Columnas Nuevas en Tablas Existentes

| Tabla | Columnas a agregar | Restricciones | Índice `GIST` obligatorio |
|---|---|---|---|
| `estaciones` | `ubicacion GEOMETRY(Point, 4326) NOT NULL` | Sincronizada con `longitud` y `latitud` vía trigger `BEFORE INSERT OR UPDATE` para mantener 100% compatibilidad con el CRUD de Lab 1 | `idx_estaciones_ubicacion_gist` |
| `viajes` | `trayectoria GEOMETRY(LineString, 4326)`, `ubicacion_fin GEOMETRY(Point, 4326)`, `distancia_metros DECIMAL(10,2)` | `CHECK (distancia_metros >= 0)` | `idx_viajes_trayectoria_gist`, `idx_viajes_ubicacion_fin_gist` |
| `ordenes_rebalanceo` | `distancia_traslado_metros DECIMAL(10,2)`, `es_inteligente BOOLEAN NOT NULL DEFAULT FALSE` | `CHECK (distancia_traslado_metros >= 0)` | *(usa `estaciones.ubicacion`)* |

### 3.2 Nuevas Tablas

| Tabla | Columnas y tipos exactos | Restricciones / FK | Índice `GIST` |
|---|---|---|---|
| `zonas_operacion` | `id_zona BIGSERIAL PK`, `nombre_zona VARCHAR(100) UNIQUE NOT NULL`, `descripcion TEXT`, `poligono GEOMETRY(Polygon, 4326) NOT NULL`, `activa BOOLEAN NOT NULL DEFAULT TRUE` | — | `idx_zonas_operacion_poligono_gist` |
| `zonas_velocidad_reducida` | `id_zona_velocidad BIGSERIAL PK`, `nombre_zona VARCHAR(100) UNIQUE NOT NULL`, `tipo_zona VARCHAR(50) NOT NULL`, `velocidad_maxima_kmh INT NOT NULL`, `poligono GEOMETRY(Polygon, 4326) NOT NULL`, `activa BOOLEAN NOT NULL DEFAULT TRUE` | `CHECK (velocidad_maxima_kmh > 0)` | `idx_zonas_velocidad_poligono_gist` |
| `advertencias_usuarios` | `id_advertencia BIGSERIAL PK`, `id_usuario BIGINT NOT NULL`, `id_viaje BIGINT NOT NULL`, `id_zona_velocidad BIGINT NOT NULL`, `mensaje TEXT NOT NULL`, `fecha_advertencia TIMESTAMP NOT NULL DEFAULT NOW()` | `FK (id_usuario) → usuarios`, `FK (id_viaje) → viajes`, `FK (id_zona_velocidad) → zonas_velocidad_reducida`, `UNIQUE (id_viaje, id_zona_velocidad)` | *(tabla relacional)* |
| `sectores_ciudad` | `id_sector BIGSERIAL PK`, `nombre_sector VARCHAR(100) UNIQUE NOT NULL`, `comuna VARCHAR(80) NOT NULL`, `poligono GEOMETRY(Polygon, 4326) NOT NULL` | — | `idx_sectores_ciudad_poligono_gist` |

---

## 4. Firmas SQL Oficiales (Triggers, Funciones, Procedimientos y Vista Materializada)

| Objeto SQL | Responsable | Tipo y Firma Exacta | Comportamiento Esperado |
|---|---|---|---|
| `trigger_sincronizar_ubicacion_estacion` | `BE-1` (Líder) | `BEFORE INSERT OR UPDATE OF latitud, longitud, ubicacion ON estaciones` | Si llegan `latitud`/`longitud` y `ubicacion` es `NULL` o cambiaron las columnas numéricas, construye `ubicacion := ST_SetSRID(ST_MakePoint(NEW.longitud, NEW.latitud), 4326)`. Si solo llega `ubicacion`, sincroniza `longitud := ST_X(ubicacion)` y `latitud := ST_Y(ubicacion)`. |
| `trigger_validar_fin_viaje_espacial` | `BE-2` (Zhino) | `BEFORE UPDATE ON viajes FOR EACH ROW WHEN (OLD.estado_viaje = 'Activo' AND NEW.estado_viaje = 'Finalizado')` | Exige `NEW.ubicacion_fin IS NOT NULL`. (1) Verifica `EXISTS (SELECT 1 FROM zonas_operacion z WHERE z.activa = TRUE AND ST_Contains(z.poligono, NEW.ubicacion_fin))`; si falla: `RAISE EXCEPTION 'Error: No se puede finalizar el viaje fuera del área de operación habilitada.'`. (2) Obtiene `ubicacion` de `NEW.id_destino` y verifica `ST_DWithin(v_ubicacion_estacion::geography, NEW.ubicacion_fin::geography, 30.0)`; si falla: `RAISE EXCEPTION 'Error: El vehículo se encuentra a % metros de la estación de destino (máximo permitido: 30 m para anclaje virtual).', ROUND(ST_Distance(v_ubicacion_estacion::geography, NEW.ubicacion_fin::geography)::NUMERIC, 1)`. |
| `finalizar_viaje` | `BE-2` (Zhino) | `PROCEDURE finalizar_viaje(p_id_viaje BIGINT, p_id_estacion_destino BIGINT, p_trayectoria_geojson TEXT DEFAULT NULL)` | Exige aislamiento `READ COMMITTED` (`current_setting('transaction_isolation') <> 'read committed'`), bloquea estación destino con **`FOR NO KEY UPDATE`** y viaje activo `FOR UPDATE`, valida cupo. Si `p_trayectoria_geojson` no es `NULL`, valida `LineString` 2D (`ST_NDims(v_trayectoria) = 2`), `ST_IsValid` y `>= 2` puntos (`ST_SetSRID(ST_GeomFromGeoJSON(...), 4326)`) y usa `ST_EndPoint(v_trayectoria)` como `v_ubicacion_fin`. Si es `NULL` (retrocompatibilidad), construye `ST_MakeLine(origen.ubicacion, destino.ubicacion)`. Calcula `distancia_metros := ROUND(ST_Length(v_trayectoria::geography)::NUMERIC, 2)`, actualiza `viajes` (dispara ambos triggers espaciales), descuenta `billeteras.saldo`, inserta `'Cobro_viaje'` en `movimientos_billeteras` y ancla el vehículo como `'Disponible'` en una sola transacción atómica. |
| `rebalancear_flota` | Lab 1 (ajuste `BE-1`) | `PROCEDURE rebalancear_flota(p_id_estacion_origen BIGINT, p_id_estacion_destino BIGINT, p_id_operador BIGINT, p_cantidad_vehiculos INT, p_id_tipo_vehiculo BIGINT)` | Mantiene firma de 5 parámetros y comportamiento manual del Lab 1; se actualiza el guard de aislamiento a `current_setting('transaction_isolation') <> 'read committed'` y el bloqueo de `estaciones` (en orden ascendente) a **`FOR NO KEY UPDATE`** para evitar deadlocks `40P01` con `fn_iniciar_viaje` y sobreocupación con `finalizar_viaje`. |
| `trigger_detectar_zonas_velocidad_reducida` | `BE-2` (Zhino) | `AFTER UPDATE ON viajes FOR EACH ROW WHEN (OLD.estado_viaje = 'Activo' AND NEW.estado_viaje = 'Finalizado' AND NEW.trayectoria IS NOT NULL)` | Busca `zonas_velocidad_reducida z` con `z.activa = TRUE AND ST_Intersects(NEW.trayectoria, z.poligono)` e inserta en `advertencias_usuarios` (`ON CONFLICT (id_viaje, id_zona_velocidad) DO NOTHING`) un mensaje claro indicando nombre de la zona, tipo y `velocidad_maxima_kmh`. |
| `fn_sugerir_origen_rebalanceo` | `BE-3` (El Inferencial) | `FUNCTION fn_sugerir_origen_rebalanceo(p_id_estacion_destino BIGINT, p_id_tipo_vehiculo BIGINT, p_cantidad_vehiculos INT) RETURNS TABLE (id_estacion_origen BIGINT, nombre_estacion VARCHAR, disponibles_tipo BIGINT, distancia_metros NUMERIC)` | Selecciona la estación activa (`id_estacion <> p_id_estacion_destino`) con **exceso suficiente para entregar `p_cantidad_vehiculos` y conservar al menos 1 vehículo `'Disponible'` del mismo tipo** (`HAVING COUNT(*) > p_cantidad_vehiculos`), ordenada por `ST_Distance(e_origen.ubicacion::geography, e_destino.ubicacion::geography) ASC, disponibles DESC, id_estacion ASC LIMIT 1`. |
| `rebalancear_flota_inteligente` | `BE-3` (El Inferencial) | `PROCEDURE rebalancear_flota_inteligente(p_id_estacion_destino BIGINT, p_id_operador BIGINT, p_cantidad_vehiculos INT, p_id_tipo_vehiculo BIGINT, INOUT p_id_orden BIGINT DEFAULT NULL)` | Rechaza `current_setting('transaction_isolation') <> 'read committed'`, invoca la selección por `ST_Distance` (`fn_sugerir_origen_rebalanceo`), bloquea origen y destino en **orden ascendente de `id_estacion`** con **`FOR NO KEY UPDATE`**, valida rol `Operador` activo, verifica capacidad destino, bloquea `LIMIT (p_cantidad_vehiculos::BIGINT + 1) FOR UPDATE` en `vehiculos` para garantizar que queda al menos 1 unidad disponible del mismo tipo, calcula `distancia_traslado_metros := ROUND(ST_Distance(origen.ubicacion::geography, destino.ubicacion::geography)::NUMERIC, 2)`, traslada los primeros `p_cantidad_vehiculos`, inserta `ordenes_rebalanceo` (`es_inteligente = TRUE`) asignando `RETURNING id_orden INTO p_id_orden` e inserta `detalles_rebalanceo`. |
| `mv_corredores_mayor_uso` | `BE-3` (El Inferencial) | `MATERIALIZED VIEW mv_corredores_mayor_uso` + `UNIQUE INDEX idx_mv_corredores_id_sector (id_sector)` + `GIST INDEX idx_mv_corredores_mayor_uso_poligono_gist (poligono)` | Agrupa viajes `'Finalizado'` con `trayectoria IS NOT NULL` por `sectores_ciudad` vía `ST_Intersects(s.poligono, v.trayectoria)`. Columnas mínimas: `id_sector`, `nombre_sector`, `comuna`, `total_viajes`, `usuarios_unicos`, `distancia_corredor_metros` (`COALESCE(ROUND(SUM(ST_Length(ST_CollectionExtract(ST_Intersection(s.poligono, v.trayectoria), 2)::geography))::NUMERIC, 2), 0)`), `estaciones_actuales_sector`, `indice_prioridad` (métrica para planificar nuevas estaciones) y `poligono` (`ST_AsGeoJSON(poligono)` al exponer). Ejecutar `SELECT fn_refrescar_corredores_mayor_uso();` al final de la carga semilla en `DB.sql`. |
| `fn_refrescar_corredores_mayor_uso` | `BE-3` (El Inferencial) | `FUNCTION fn_refrescar_corredores_mayor_uso() RETURNS void` + job `pg_cron` (`'0 * * * *'`) | Ejecuta `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_corredores_mayor_uso;`. |

> **Nota sobre firmas de procedimientos en PostgreSQL:** antes de recrear procedimientos con nuevos parámetros con `DEFAULT NULL`, ejecutar `DROP PROCEDURE IF EXISTS finalizar_viaje(BIGINT, BIGINT);` y `DROP PROCEDURE IF EXISTS rebalancear_flota_inteligente(BIGINT, BIGINT, INT, BIGINT);` para evitar ambigüedad por sobrecarga.

---

## 5. Contrato Oficial de Endpoints REST y GeoJSON (RFC 7946)

### 5.1 Formato GeoJSON Estándar
```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "id": 1,
      "geometry": { "type": "Point", "coordinates": [-70.6506, -33.4372] },
      "properties": { "nombreEstacion": "Plaza de Armas" }
    }
  ]
}
```
Formato de error uniforme existente en `GlobalExceptionHandler`:
```json
{ "timestamp": "...", "status": 409, "codigo": "FINALIZAR_VIAJE_RECHAZADO", "mensaje": "El vehículo se encuentra a 185.4 metros de la estación de destino (máximo permitido: 30 m para anclaje virtual)." }
```

### 5.2 Matriz Completa de Nuevos Endpoints (y Endpoints Modificados)

| Método y Ruta | Rol RBAC | Responsable | Entrada (Body / Query) | Respuesta Exitosa | Errores Clave |
|---|---|---|---|---|---|
| `GET /api/estaciones/geojson` | `authenticated()` | `BE-1` | — | `200 OK` — `FeatureCollection` (`Point`) de estaciones activas (incluye las de 0 disponibles). `properties`: `idEstacion`, `nombreEstacion`, `direccion`, `capacidad`, `estacionActiva`, `ocupacion`, `bicicletasDisponibles`, `scootersDisponibles`, `bateriaPromedio`. | `401` |
| `GET /api/mapa/capas` | `authenticated()` | `BE-1` | — | `200 OK` — `{ "estaciones": FeatureCollection, "areasOperacion": FeatureCollection, "zonasVelocidadReducida": FeatureCollection }` | `401` |
| `GET /api/zonas-operacion` | `authenticated()` | `BE-1` | — | `200 OK` — `FeatureCollection` (`Polygon`). `properties`: `idZona`, `nombreZona`, `descripcion`, `activa`. | `401` |
| `POST /api/zonas-operacion`<br>`PUT /api/zonas-operacion/{id}`<br>`DELETE /api/zonas-operacion/{id}` | `hasRole("Operador")` | `BE-1` | `{ "nombreZona", "descripcion", "poligonoGeoJson": { "type": "Polygon", "coordinates": [...] }, "activa" }` | `201` / `200` / `204` | `400`, `403`, `404`, `409` |
| `GET /api/zonas-velocidad-reducida` | `authenticated()` | `BE-1` | — | `200 OK` — `FeatureCollection` (`Polygon`). `properties`: `idZonaVelocidad`, `nombreZona`, `tipoZona`, `velocidadMaximaKmh`, `activa`. | `401` |
| `POST /api/zonas-velocidad-reducida`<br>`PUT /api/zonas-velocidad-reducida/{id}`<br>`DELETE /api/zonas-velocidad-reducida/{id}` | `hasRole("Operador")` | `BE-1` | `{ "nombreZona", "tipoZona", "velocidadMaximaKmh", "poligonoGeoJson": { "type": "Polygon", "coordinates": [...] }, "activa" }` | `201` / `200` / `204` | `400`, `403`, `404`, `409` |
| `POST /api/viajes/{idViaje}/finalizar` *(modificado)* | `hasRole("Usuario")` | `BE-2` | `{ "idEstacionDestino": 2, "trayectoriaGeoJson": { "type": "LineString", "coordinates": [[-70.6506, -33.4372], [-70.6518, -33.4430]] } }` *(`trayectoriaGeoJson` opcional solo para retrocompatibilidad API; el frontend siempre la envía)* | `200 OK` — `{ "idViaje": 9, "minutosViaje": 12, "distanciaMetros": 842.35, "costo": 2760.00, "advertenciasGeneradas": [ { "idAdvertencia", "nombreZona", "velocidadMaximaKmh", "mensaje" } ] }` | `400`, `403`, `404`, `409` con **mensaje exacto** de `P0001` (fuera de área o `> 30 m`) |
| `GET /api/viajes/mis-viajes` *(extendido)* | `hasRole("Usuario")` | `BE-2` | `?limite=50` | `200 OK` — `ViajeHistorialDTO[]` agregando campo `distanciaMetros` (`BigDecimal`, nullable para viajes activos) | `401`, `403` |
| `GET /api/viajes/{id}/trayectoria` | `authenticated()` *(solo dueño o `Operador`)* | `BE-2` | — | `200 OK` — GeoJSON `Feature` (`LineString`). `properties`: `idViaje`, `estacionOrigen`, `estacionDestino`, `distanciaMetros`, `estadoViaje`, `fechaInicio`, `fechaFin`. *(Si `trayectoria IS NULL` en viajes activos/heredados, `geometry` puede venir `null`; el frontend debe comprobar `feature?.geometry` antes de renderizar la ruta.)* | `403` / `404` |
| `GET /api/advertencias/mis-advertencias` | `hasRole("Usuario")` | `BE-2` | — | `200 OK` — `AdvertenciaUsuarioDTO[]`: `{ "idAdvertencia", "idViaje", "idZonaVelocidad", "nombreZona", "tipoZona", "velocidadMaximaKmh", "mensaje", "fechaAdvertencia" }` | `401`, `403` |
| `GET /api/advertencias` | `hasRole("Operador")` | `BE-2` | `?idUsuario=` opcional | `200 OK` — `AdvertenciaUsuarioDTO[]` (incluyendo `idUsuario` y `nombreUsuario` o campo nullable) | `401`, `403` |
| `GET /api/rebalanceos/sugerencia` | `hasRole("Operador")` | `BE-3` | `?idEstacionDestino=2&idTipoVehiculo=2&cantidad=2` | `200 OK` — `{ "idEstacionOrigen", "nombreEstacionOrigen", "idEstacionDestino", "nombreEstacionDestino", "disponiblesTipoOrigen", "cupoLibreDestino", "distanciaMetros", "rutaGeoJson": Feature(LineString) }` | `400`, `403`, `404`, `409` |
| `POST /api/rebalanceos/inteligente` | `hasRole("Operador")` | `BE-3` | `{ "idEstacionDestino": 2, "idTipoVehiculo": 2, "cantidadVehiculos": 2 }` | `201 Created` — `{ "idOrden", "idEstacionOrigen", "nombreEstacionOrigen", "idEstacionDestino", "cantidadVehiculos", "distanciaTrasladoMetros", "esInteligente": true }` | `400`, `403`, `409` con mensaje real `P0001` |
| `GET /api/ordenes-rebalanceo` *(extendido)* | `hasRole("Operador")` | `BE-3` | — | `200 OK` — `OrdenRebalanceoDetalleDTO[]` agregando `distanciaTrasladoMetros` y `esInteligente` | `401`, `403` |
| `GET /api/reportes/corredores-mayor-uso` | `hasRole("Operador")` | `BE-3` | — | `200 OK` — `FeatureCollection` (`Polygon`) desde `mv_corredores_mayor_uso`. `properties`: `idSector`, `nombreSector`, `comuna`, `totalViajes`, `usuariosUnicos`, `distanciaCorredorMetros`, `estacionesActualesSector`, `indicePrioridad` | `401`, `403` |
| `POST /api/reportes/corredores-mayor-uso/refrescar` | `hasRole("Operador")` | `BE-3` | — | `204 No Content` (llama a `fn_refrescar_corredores_mayor_uso()`) | `401`, `403` |
| `GET/POST/PUT/DELETE /api/sectores-ciudad/**` | `hasRole("Operador")` | `BE-3` | `{ "nombreSector", "comuna", "poligonoGeoJson": { "type": "Polygon", "coordinates": [...] } }` | `200` (`FeatureCollection` en GET) / `201` / `200` / `204` | `400`, `403`, `404`, `409` |

> **Regla de retrocompatibilidad:** Los 75 endpoints existentes del Laboratorio 1 siguen operativos. Solo `POST /api/viajes/{id}/finalizar` pasa de `204 No Content` a `200 OK` con resumen JSON (`idViaje`, `minutosViaje`, `distanciaMetros`, `costo`, `advertenciasGeneradas`), y `ViajeHistorialDTO` / `OrdenRebalanceoDetalleDTO` añaden campos nuevos sin eliminar los existentes.

---

## 6. Correcciones Heredadas de la Evaluación del Laboratorio 1 (Frontend)

1. **Vehículos:** habilitar **edición y eliminación** en `FlotaPage.jsx` (conectar `VehiculoFormDialog.jsx` en modo edición + `vehiculoService.update` / `vehiculoService.remove`).
2. **Estaciones:** habilitar **eliminación** en `EstacionesPage.jsx` (`estacionService.remove`).
3. **Tipos de Vehículo y Roles:** crear CRUD frontend en `/operador/tipos-vehiculos` y `/operador/roles` usando `EntityCrudPage` + `tipoVehiculoService` / `rolService` (registrados en `menuItems.js` y `App.jsx`).
4. **Paginación:** agregar `TablePagination` de MUI en `EntityCrudPage.jsx` y en los listados de `Usuario` y `Operador`.

---

## 7. Propiedad Exclusiva de Archivos, Ramas Git y Protocolo Anti-Desfase

| Carril   | Integrante         | Rama Git                                                   | Archivos de su propiedad exclusiva                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------- | ------------------ | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **BE-1** | **Líder Técnico**  | `Jesus-Arquitecto-Postgist` *(o `feat/be1-capas-geojson`)* | `Base_De_Datos/Dockerfile`, bloque base/tablas/índices `GIST`/seeders de `DB.sql`, ajuste de concurrencia en `rebalancear_flota`, `docker-compose.yaml`, `.env.example`, `vite.config.js`, `GeoJsonFeatureDTO`, `GeoJsonFeatureCollectionDTO`, `ZonaOperacion*`, `ZonaVelocidadReducida*`, `EstacionController`/`Service`/`Repository` (`/geojson`), `MapaController` (`/api/mapa/capas`), `FinalizarViajeNegocioException`/`RebalanceoNegocioException` (Fase 0), merges en `SecurityConfig.java` y `README.md`.                                    |
| **BE-2** | **Zhino**          | `feat/zhino-viajes-postgis`                                | Bloque SQL de viajes (`trigger_validar_fin_viaje_espacial`, `finalizar_viaje`, `trigger_detectar_zonas_velocidad_reducida`), `ViajeEntity`, `FinalizarViajeRequestDTO`, `FinalizarViajeResponseDTO`, `ViajeHistorialDTO`, `ViajeRepository`, `ViajeService`, `ViajeController`, `AdvertenciaUsuario*` (Entity/DTO/Repository/Service/Controller).                                                                                                                                                                                                    |
| **BE-3** | **El Inferencial** | `feat/nico-rebalanceo-corredores`                          | Bloque SQL de operación (`fn_sugerir_origen_rebalanceo`, `rebalancear_flota_inteligente`, `mv_corredores_mayor_uso`, `fn_refrescar_corredores_mayor_uso`, job `pg_cron`), `RebalanceoInteligenteRequestDTO`, `RebalanceoInteligenteResponseDTO`, `SugerenciaRebalanceoDTO`, `OrdenRebalanceoDetalleDTO`, `OrdenRebalanceoRepository`, `RebalanceoRepository`, `RebalanceoService`, `RebalanceoController`, `CorredorSectorDTO`, `ReporteRepository`, `ReporteService`, `ReporteController`, `SectorCiudad*` (Entity/Repository/Service/Controller).  |
| **FE-1** | **Cristóbal**      | `feat/cristobal-mapa-usuario`                              | `package.json`/`package-lock.json` (`leaflet`), `src/utils/geo.js`, `src/components/mapa/MapaGeoespacial.jsx`, `src/services/mapaService.js`, `src/services/advertenciaService.js`, `src/services/viajeService.js`, `src/components/common/EntityCrudPage.jsx` (paginación), `src/pages/PanelUsuario.jsx`, `src/pages/usuario/MiViajePage.jsx`, `src/pages/usuario/HistorialPage.jsx`, `src/pages/usuario/BilleteraPage.jsx` (paginación), `src/pages/usuario/AdvertenciasPage.jsx`. *(Rutas en `App.jsx` y `menuItems.js`: solo bloque `Usuario`.)* |
| **FE-2** | **Santiago**       | `feat/santiago-operador-espacial`                          | `src/services/rebalanceoService.js`, `src/services/reporteService.js`, `src/pages/operador/RebalanceoPage.jsx`, `src/pages/operador/CorredoresPage.jsx`, `src/components/operador/EstacionFormDialog.jsx`, `src/pages/operador/EstacionesPage.jsx`, `src/pages/operador/FlotaPage.jsx`, `src/components/operador/VehiculoFormDialog.jsx`, `src/pages/operador/AuditoriaPage.jsx` (paginación), `src/pages/operador/TiposVehiculosPage.jsx`, `src/pages/operador/RolesPage.jsx`. *(Rutas en `App.jsx` y `menuItems.js`: solo bloque `Operador`.)*     |

### Protocolo Anti-Desfase (Obligatorio)
1. **Nunca pushear directo a `main`.** Todo cambio entra por Pull Request hacia `main` revisado por el Líder (`BE-1`).
2. **Cambio de contrato = 1 solo lugar:** Si alguien necesita cambiar un nombre de columna, firma SQL, ruta o campo JSON, **avisa al Líder antes**; el Líder actualiza **`CONTRATO.md` en `main`**, y los otros 4 ejecutan `git fetch origin && git merge origin/main` (o `rebase`) en sus ramas.
3. **Archivos compartidos sensibles (`DB.sql`, `SecurityConfig.java`, `App.jsx`, `menuItems.js`):**
   - En `DB.sql`, cada backend agrega su lógica en su sección demarcada con comentario `-- === [BE-1] ===`, `-- === [BE-2] Zhino ===`, `-- === [BE-3] El Inferencial ===`.
   - En `SecurityConfig.java`, cada backend agrega sus líneas al bloque correspondiente (sin reordenar las existentes).
   - En `App.jsx` y `menuItems.js`, Cristóbal solo toca el bloque `Usuario` y Santiago solo toca el bloque `Operador`.
4. **Orden de merge final:** `Fase 0 + FE-2 parte 1 (ya en main)` → `BE-1` → `FE-1 (Cristóbal)` *(desbloquea a Santiago con `MapaGeoespacial.jsx`)* → `BE-2 (Zhino)` → `BE-3 (Nico)` → `FE-2 parte 2 (Santiago)`.
