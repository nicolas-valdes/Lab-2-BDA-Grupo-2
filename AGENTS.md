# AGENTS.md — Constitución y Reglas Técnicas del Proyecto (Grupo 2 — Laboratorio 2)

Este documento establece las **reglas obligatorias de arquitectura, base de datos, código, seguridad y flujo de trabajo** que el Agente Principal (Jefe), sus subagentes y todos los integrantes del **Grupo 2** deben cumplir estrictamente durante el desarrollo del **Laboratorio 2** de *Taller de Base de Datos / Bases de Datos Avanzada (USACH, 2-2026)*.

---

## 1. Contexto e Identidad del Proyecto

- **Dominio asignado (Grupo 2):** Sistema de Arriendo de Bicicletas y Scooters Compartidos (**"Bici & Scoot"**).
- **Naturaleza de la entrega:** Evolución geoespacial directa del **Laboratorio 1** (`../BDA-Grupo-2`) hacia el **Laboratorio 2** (`Lab-2-BDA-Grupo-2`), añadiendo **PostgreSQL + PostGIS**, **indexación espacial GIST**, **lógica espacial en servidor (Triggers, Procedimientos Almacenados y Vista Materializada)**, **API REST con soporte GeoJSON** y **visualización cartográfica en React**.
- **Actores del sistema (RBAC):**
  - `Usuario`: consulta disponibilidad y mapa de estaciones/zonas, inicia y finaliza sus propios viajes (con validación GPS/PostGIS), revisa su billetera, historial con distancia real, resumen mensual y advertencias por zonas de velocidad reducida.
  - `Operador`: administra estaciones, vehículos, tarifas, usuarios, billeteras, auditorías, ejecuta rebalanceos (manual e inteligente con `ST_Distance`) y analiza reportes (demanda horaria y mapa de calor `"Corredores de Mayor Uso"`).

---

## 2. Reglas Inquebrantables de Evaluación (Riesgo de Reprobación)

1. **PROHIBICIÓN ABSOLUTA DE ORMs:**
   - Está terminantemente prohibido introducir `spring-boot-starter-data-jpa`, Hibernate, Hibernate Spatial, `EntityManager`, MyBatis, jOOQ o cualquier ORM.
   - Todo acceso a datos en el backend debe realizarse **exclusivamente mediante `JdbcTemplate`** (o `NamedParameterJdbcTemplate`), `RowMapper` manuales y sentencias **SQL / PL/pgSQL / PostGIS parametrizadas**.
2. **REGLA CRÍTICA DE DESPLIEGUE DESDE CERO (`README.md`):**
   - El sistema completo (`postgres-db`, `backend`, `frontend`) debe compilar, inicializar su base de datos con seeders y quedar 100% operativo ejecutando **exclusivamente** los pasos descritos en `README.md` sobre una máquina limpia con Docker Compose (`cp .env.example .env && docker compose up -d --build`).
   - Si el manual falla, un contenedor no compila o faltan variables/extensiones, **la nota del proyecto es automáticamente la mínima (1,0)**.
3. **RETROCOMPATIBILIDAD 100% CON EL LABORATORIO 1:**
   - Ningún cambio del Laboratorio 2 puede romper las 10 funcionalidades del Laboratorio 1 (CRUDs de las entidades existentes, login JWT en cookie `HttpOnly` + cifrado opcional RSA-OAEP, RBAC por rol, trigger de validación de inicio de viaje, trigger de auditoría de estado de vehículos, vista materializada de demanda horaria con `pg_cron`, índices B-Tree, disponibilidad de estaciones y resumen mensual).
   - Debes dirigirte al usuario como "Patrón".

---

## 3. Reglas de Base de Datos (`Base_De_Datos/Dockerfile` y `DB.sql`)

### 3.1 Extensiones Obligatorias
- El contenedor `postgres-db` (`FROM postgres:16`) debe instalar y habilitar **ambas** extensiones:
  - **`postgis`** (`postgresql-16-postgis-3` y `postgresql-16-postgis-3-scripts`) → `CREATE EXTENSION IF NOT EXISTS postgis;` al inicio de `DB.sql`.
  - **`pg_cron`** (`postgresql-16-cron`, cargado en `shared_preload_libraries=pg_cron`) → `CREATE EXTENSION IF NOT EXISTS pg_cron;`.

### 3.2 Sistema de Referencia Espacial (SRID) y Orden de Coordenadas
- **SRID único del proyecto:** Todas las columnas espaciales deben declararse explícitamente con **`SRID 4326` (WGS 84)**:
  - `GEOMETRY(Point, 4326)`
  - `GEOMETRY(LineString, 4326)`
  - `GEOMETRY(Polygon, 4326)`
- **REGLA CRÍTICA DE ORDEN DE EJES `(longitud, latitud)`:**
  - Tanto en **PostGIS** (`ST_MakePoint(x, y)`, WKT `POINT(lon lat)`) como en **GeoJSON (RFC 7946)** (`[lon, lat]`), el primer valor es **LONGITUD (`X`)** y el segundo es **LATITUD (`Y`)**.
  - En Santiago de Chile: `longitud ≈ -70.65` y `latitud ≈ -33.44`. **Jamás invertir el orden en funciones PostGIS.**

### 3.3 Indexación Espacial GIST Obligatoria
- **Toda** columna `GEOMETRY` creada en el esquema debe contar obligatoriamente con un índice espacial `GIST` explícito en `DB.sql`:
  ```sql
  CREATE INDEX idx_<tabla>_<columna>_gist ON <tabla> USING GIST (<columna>);
  ```

### 3.4 Uso Correcto de `GEOMETRY` vs `::geography` (Metros Reales)
- En `SRID 4326`, las funciones sobre `geometry` devuelven **grados**, no metros.
- **Para distancias, longitudes y radios en metros reales**, es **obligatorio** castear a `::geography`:
  - Radio de 30 metros (anclaje virtual): `ST_DWithin(estacion.ubicacion::geography, punto_fin::geography, 30.0)`
  - Distancia real recorrida del viaje: `ST_Length(trayectoria::geography)` (retorna metros)
  - Cercanía entre estaciones (rebalanceo inteligente): `ST_Distance(origen.ubicacion::geography, destino.ubicacion::geography)` (retorna metros)
- **Para relaciones topológicas de contención e intersección** (`ST_Contains`, `ST_Intersects`), operar sobre las columnas `GEOMETRY(..., 4326)` directamente para aprovechar al máximo los índices `GIST`.

### 3.5 Transacciones, Concurrencia y Convenciones SQL
- Mantener nomenclatura en **español y `snake_case`** para tablas, columnas, funciones (`fn_*`), procedimientos, triggers (`trigger_*`), vistas materializadas (`mv_*`) e índices (`idx_*`).
- Al bloquear múltiples estaciones en un procedimiento (`FOR UPDATE`), hacerlo siempre en **orden ascendente de `id_estacion`** para prevenir interbloqueos (*deadlocks*).
- Los rechazos de negocio en triggers y procedimientos deben usar `RAISE EXCEPTION 'Error: <mensaje claro en español>'` (`SQLState = 'P0001'`).
- Al final de `DB.sql`, toda tabla con `BIGSERIAL` e inserciones manuales en seeders debe ajustar su secuencia con `setval(pg_get_serial_sequence(...))`, y toda vista materializada debe refrescarse tras poblar los datos semilla.

---

## 4. Reglas de Backend (`Codigo_Fuente/backend` — Java 21 + Spring Boot `4.0.8`)

### 4.1 Compatibilidad Crítica con Spring Boot `4.0.8` y Jackson 3
- El proyecto corre sobre **Java 21** y **Spring Boot `4.0.8`** (`spring-boot-starter-webmvc`).
- **Atención con Jackson 3:** En Spring Boot 4, las clases del motor Jackson viven bajo **`tools.jackson.core.*`** y **`tools.jackson.databind.*`** (ej. `ObjectMapper`, `JsonNode`, `JsonParser`, `ValueDeserializer`), mientras que las anotaciones permanecen en `com.fasterxml.jackson.annotation.*`.
  - **Prohibido** importar `com.fasterxml.jackson.databind.*` o agregar librerías antiguas pensadas para Spring Boot 3 que rompan la compilación Maven.

### 4.2 Arquitectura por Capas y Convenciones Java (`cl.usach.bda.backend`)
- Respetar estrictamente la separación de paquetes existente:
  - `controller/`: Endpoints REST (`/api/...`), validación `@Valid`, lectura del usuario autenticado vía `@AuthenticationPrincipal Long idUsuario` y códigos HTTP semánticos (`200 OK`, `201 Created`, `204 No Content`).
  - `service/`: Reglas de aplicación, `@Transactional`, verificación de pertenencia de recursos y captura de `DataAccessException`. **Siempre extraer y propagar el mensaje de negocio real del `RAISE EXCEPTION` (`SQLState = "P0001"`)** hacia las excepciones de dominio (`409 Conflict` / `400 Bad Request`), sin ocultarlo tras textos genéricos cuando provenga de validaciones PostGIS o de negocio.
  - `repository/`: SQL limpio en *text blocks* `""" ... """` con parámetros `?` (prohibida la concatenación de parámetros en strings SQL). Invocación de procedimientos con `CALL ...` y funciones con `SELECT fn_...`.
  - `entities/`: Clases Lombok (`@Data @NoArgsConstructor @AllArgsConstructor @Builder`) alineadas 1:1 con las tablas.
  - `dto/`: Usar **`record` de Java** para todos los nuevos DTOs de entrada/salida. Jamás exponer `passwordHash` en ninguna respuesta.
  - `exception/`: Mantener el formato uniforme de error JSON `{ "timestamp", "status", "codigo", "mensaje" }` en `GlobalExceptionHandler`.

### 4.3 Estándar GeoJSON en la API REST
- Los endpoints geoespaciales deben aceptar y/o retornar **GeoJSON válido según RFC 7946** (`Feature` o `FeatureCollection` con `"type"`, `"geometry"` y `"properties"`).
- Delegar la serialización y parseo geométrico a PostGIS:
  - Salida: `ST_AsGeoJSON(columna_geom)` desde SQL (o construcción de `FeatureCollection` con `jsonb_build_object` / DTO GeoJSON en Java usando `JsonNode` de `tools.jackson.databind`).
  - Entrada: `ST_SetSRID(ST_GeomFromGeoJSON(?), 4326)` validando estructura no vacía y `ST_IsValid(...)`.

### 4.4 Seguridad JWT y RBAC
- Conservar la autenticación basada en cookie `HttpOnly` llamada `access_token` (`SameSite=Lax`, `Path=/`).
- **Todo nuevo endpoint** debe quedar registrado explícitamente en `SecurityConfig.java` con su regla de autorización (`hasRole("Usuario")`, `hasRole("Operador")` o `authenticated()`).

---

## 5. Reglas de Frontend (`Codigo_Fuente/frontend` — React 19 + Vite 8 + MUI v9)

1. **JavaScript ESM Puro y Calidad de Código:**
   - Usar únicamente archivos `.js` y `.jsx` (**sin TypeScript**).
   - Todo cambio debe pasar sin errores `npm run lint` (`oxlint`) y `npm run build` (`vite build`).
   - Toda dependencia nueva en `package.json` debe instalarse actualizando `package-lock.json` de forma que **`npm ci` dentro de `Codigo_Fuente/frontend/Dockerfile` funcione limpiamente sin flags manuales**.
2. **Cliente HTTP y Autenticación:**
   - Todas las llamadas a la API deben pasar por `src/http-common.js` usando rutas relativas `/api/...` (`withCredentials: true`) y `getErrorMessage(err)` para mostrar mensajes claros del backend/triggers en componentes `<Alert>` de MUI.
   - **Prohibido** almacenar JWT en `localStorage` o `sessionStorage`.
3. **Mapas Interactivos y Coordenadas:**
   - **REGLA ANTI-INVERSIÓN EN MAPAS:** GeoJSON entrega coordenadas en orden `[longitud, latitud]`, mientras que Leaflet (`[lat, lng]`) recibe `[latitud, longitud]` en `center`, `Marker`, `Circle` y `Polyline`.
   - Para renderizar capas GeoJSON devueltas por el backend (`FeatureCollection` de estaciones, área de operación, zonas de velocidad reducida, trayectorias y mapa de calor de corredores), priorizar la capa nativa GeoJSON de Leaflet (que respeta `[lon, lat]` automáticamente) o centralizar cualquier conversión en `src/utils/geo.js`.
4. **Diseño UI y Convenciones:**
   - Mantener la identidad visual **"Bici & Scoot"** definida en `App.jsx` (`primary: '#0f766e'`, `secondary: '#f59e0b'`), usando componentes de Material UI v9 (`slotProps` en lugar de `InputProps` deprecados).
   - Escribir identificadores de dominio, estados (`cargando`, `enviando`, `error`, `exito`) y textos de interfaz en **español**, usando `formatoCLP` y `formatearFechaHora` (`src/utils/formato.js`) y `AbortController` / banderas de limpieza en `useEffect`.

---

## 6. Protocolo Operativo del Agente Jefe, Subagentes y Bitácora

1. **Jerarquía de Agentes:**
   - El **Agente Principal** actúa como **Arquitecto Jefe y Revisor**. Puede desplegar hasta **2 subagentes** en paralelo para análisis o implementación modular, pero tiene la obligación de auditar cada línea producida por ellos contra este `AGENTS.md` antes de integrarla o reportarla al usuario. estos subagentes se desplegaran solo cuando el usuario lo solicite.
1. **Checklist Obligatorio al Completar Cualquier Tarea:**
   - [ ] Verificar que el código respeta `AGENTS.md` (cero ORMs, Jackson 3 `tools.jackson.*`, SRID 4326 `[lon, lat]`, índices `GIST`, `::geography` para metros, `oxlint` / compilación limpia).
   - [ ] **Registrar el cambio en [`LOG.md`](./LOG.md)** añadiendo una nueva entrada numerada con fecha/hora, tarea solicitada, archivos creados/modificados, resumen técnico y verificaciones realizadas.
   - [ ] **Actualizar la checklist de avance en [`ENUNCIADO2.md`](./ENUNCIADO2.md)** marcando únicamente los ítems efectivamente completados y verificados.
   - [ ] Entregar al líder un reporte conciso con enlaces a los archivos tocados y quedar a la espera de la siguiente orden.
