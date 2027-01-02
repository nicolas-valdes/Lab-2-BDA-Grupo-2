# UNIVERSIDAD DE SANTIAGO DE CHILE
**FACULTAD DE INGENIERÍA — DEPARTAMENTO DE INGENIERÍA INFORMÁTICA**  
**TALLER DE BASE DE DATOS DIURNO 2-2026 — Laboratorio 2**

- **Ayudante:** Fernando Solís
- **Profesor:** Matías Calderón
- **Entrega:** **28 de Diciembre de 2026 (hasta las 12:00 hrs)**

---

# Enunciado Laboratorio 2 (Exclusivo Grupo 2)
**Implementación de Sistemas de Información con Arquitectura Multi-Capa, Bases de Datos Avanzadas y Seguridad JWT**

## 1. Identificación del Curso
- **Asignatura:** Programación de Aplicaciones / Bases de Datos Avanzada
- **Nivel:** Pregrado / Ingeniería
- **Unidad Temática:** Integración de API REST, SQL Avanzado y Seguridad.

## 2. Actualización de requerimientos técnicos
Para esta versión del laboratorio, se deben considerar los siguientes ajustes:
- **Motor de Base de Datos:** PostgreSQL con la extensión **PostGIS** habilitada.
- **Indexación Espacial:** Es obligatorio el uso de índices **GIST** para columnas espaciales para optimizar consultas de proximidad y contención.
- **Capa de Servicios:** La API debe ser capaz de procesar y retornar formatos geoespaciales como **GeoJSON**.

## 3. Objetivos de Aprendizaje
1. Diseñar esquemas de bases de datos relacionales normalizados, con uso de datos geoespaciales.
2. Implementar lógica de servidor persistente mediante procedimientos almacenados y disparadores.
3. Desarrollar una capa de servicios (API) que garantice la integridad y seguridad de los datos.
4. Gestionar la autenticación y autorización de usuarios mediante el estándar JSON Web Tokens (JWT).
5. Documentar técnicamente procesos de despliegue y consumo de servicios.

## 4. Requerimientos Técnicos (Arquitectura)
- **Motor de Base de Datos:** PostgreSQL.
- **Backend:** Desarrollo de una API REST utilizando lenguajes de programación de propósito general (ej. Python, JavaScript/TypeScript, Go, Java, C#). Independiente del lenguaje **no se permite el uso de ORMs**. *(En consecuencia, Django queda descartado)*.
- **Frontend:** Interfaz web funcional que consuma los recursos de la API (React, Vue, Angular o Vanilla JS).
- **Seguridad:** Implementación obligatoria de middleware de autenticación. Las rutas deben estar protegidas según el rol del usuario (RBAC).

---

## Dominio Asignado — Grupo 2: Sistema de Arriendo de Bicicletas y Scooters Compartidos

Cada grupo debe modelar la base de datos y construir los endpoints de la API para resolver las siguientes **6 tareas específicas**:

- **Contexto:** Una aplicación para gestionar estaciones de anclaje, vehículos (bicicletas y scooters eléctricos), usuarios, billeteras de saldo, viajes y tarifas.
- **Componente Espacial:** Ubicación de las estaciones (`POINT`), trayectorias GPS de los viajes (`LINESTRING`), polígono del área de operación y zonas de velocidad reducida.
- **Tarea PostGIS:** Implementar un Trigger que impida finalizar un viaje si la ubicación del vehículo se encuentra fuera del área de operación o a más de 30 metros de una estación (anclaje virtual).
- **Procedimiento Almacenado:** Al finalizar un viaje, calcular la distancia real recorrida a partir de la trayectoria GPS (`ST_Length` sobre `geography`) y almacenarla junto al cobro del viaje.
- **Zonas de Velocidad Reducida:** ¿Cómo detectaría los viajes cuya trayectoria intersecta (`ST_Intersects`) una zona de velocidad reducida (ej. parques, paseos peatonales) y registraría una advertencia en la cuenta del usuario?
- **Rebalanceo Inteligente:** El enunciado exige un procedimiento de rebalanceo. Agregue: ¿cómo seleccionaría automáticamente, para una estación con déficit, la estación con exceso más cercana (`ST_Distance`) para minimizar el recorrido del camión de traslado?
- **Vista Materializada:** Un mapa de calor de `"Corredores de Mayor Uso"` que agrupe las trayectorias de los viajes por sector de la ciudad, para planificar nuevas estaciones.

---

## 5. Entregables y Normas de Envío

Para que el proyecto sea considerado como entregado y válido para evaluación, cada grupo deberá proporcionar un repositorio de GitHub (o GitLab/Bitbucket) que contenga la siguiente estructura y elementos:

1. **Código Fuente:** Organizado en carpetas claras para `backend` y `frontend`.
2. **Script de Base de Datos:** Archivo `.sql` con la definición de tablas, relaciones, triggers, procedimientos, vistas materializadas e inserción de datos de prueba (seeders).
3. **`README.md` (Documentación Principal):** Este archivo es el corazón de la entrega. Debe incluir:
   - Arquitectura utilizada y tecnologías.
   - **Manual de Instalación y Despliegue:** Instrucciones paso a paso para ejecutar el proyecto en un entorno local (ej. configuración de variables de entorno, comandos para levantar contenedores Docker o instalar dependencias).
   - Documentación de la API (endpoints principales y ejemplos de JSON).
4. **Carpeta Presentación:** Debe incluir las diapositivas (PDF o PPTX) que se utilizarán para la defensa del proyecto.

### Regla Crítica de Evaluación (Criterio de Aceptación)
**Funcionabilidad del Manual de Instalación:** Es responsabilidad estricta de los alumnos asegurar que el sistema pueda ser desplegado siguiendo exclusivamente las instrucciones detalladas en el archivo `README.md`.

Si al momento de seguir el manual de instalación el sistema no funciona, no compila o presenta errores de configuración insalvables, **el proyecto será calificado automáticamente con la nota mínima**. Se recomienda probar el proceso de instalación desde cero en una máquina limpia antes de la entrega final.

**Método de evaluación:** La nota final de cada laboratorio corresponderá al promedio simple entre la nota de presentación y la nota de código. Sin embargo, para que la nota de presentación sea considerada, **la nota de código debe ser igual o superior a 4,0**. En caso contrario, la nota final corresponderá únicamente a la nota de código, resultando en reprobación de ese laboratorio.

---

## 6. Checklist Maestro de Avance del Proyecto (Grupo 2)

> **Leyenda de estado:**
> - `[x]` Completado y verificado.
> - `[ ]` Pendiente de implementar o integrar en `Lab-2-BDA-Grupo-2`.

### A. Planificación, Reglas y Migración Base (Lab 1 → Lab 2)
- [x] Auditoría completa del código, base de datos y documentación del Laboratorio 1 (`../BDA-Grupo-2`).
- [x] Definición de reglas del proyecto (`AGENTS.md`), contrato técnico compartido (`CONTRATO.md`), plan personal del líder (`PLAN.md`), 4 planes individuales (`planes_equipo/`), bitácora local (`LOG.md`) y enunciado limpio (`ENUNCIADO2.md`).
- [x] Base funcional del Laboratorio 1 implementada en `../BDA-Grupo-2` (12 tablas normalizadas, API REST Java 21 + Spring Boot 4.0.8 con `JdbcTemplate` sin ORM, JWT en cookie `HttpOnly` + RBAC, React 19 + MUI v9, `pg_cron` y Docker Compose).
- [x] **Fase 0 (Migración y limpieza):** Código fuente base migrado desde `../BDA-Grupo-2` hacia `Lab-2-BDA-Grupo-2` (sin archivos de IDE, secretos ni entregables del Lab 1; código muerto real eliminado; MSW y `springdoc-openapi` retirados; `AGENTS.md` visible en Git).
- [x] **Fase 0 (Agente):** Corregir `LEFT JOIN` de estaciones activas en `EstacionRepository.obtenerDisponibilidad()`.
- [x] **Fase 0 (Agente):** Eliminar regla duplicada `/api/viajes/resumen-mensual`, `/api/viajes/mis-viajes` y consolidar reglas `.hasRole("Operador")` en `SecurityConfig.java`.
- [x] **Fase 0 (Agente):** Crear `.env` local en la raíz (`DB_PORT=5432`, ignorado por Git) y `.dockerignore` en `Codigo_Fuente/backend/` y `Codigo_Fuente/frontend/`.
- [x] **Fase 0 (Líder):** Ajustar `docker-compose.yaml`, `.env.example` y `Codigo_Fuente/frontend/vite.config.js`.
- [x] **Fase 0 (Líder + Agente):** Corregir propagación de mensajes de `RAISE EXCEPTION` (`P0001`) en `ViajeService.finalizar` (`FinalizarViajeNegocioException`) y `RebalanceoService.rebalancear` (`RebalanceoNegocioException`).

### A2. Correcciones Heredadas de la Evaluación del Laboratorio 1 (Frontend)
- [ ] **Vehículos:** Habilitar **edición y eliminación** desde el frontend (`FlotaPage.jsx` + `VehiculoFormDialog.jsx` + `vehiculoService.update`/`remove`). *(Servicios y modo edición preservados en migración.)*
- [ ] **Estaciones:** Habilitar **eliminación** desde el frontend (`EstacionesPage.jsx` + `estacionService.remove`). *(Servicio preservado en migración.)*
- [ ] **Tipos de Vehículo y Roles:** Crear vistas **CRUD frontend** usando `EntityCrudPage` (`/operador/tipos-vehiculos` y `/operador/roles`, registradas en `menuItems.js` y `App.jsx`). *(Servicios `create`/`update`/`remove` preservados en migración.)*
- [ ] **Paginación:** Agregar paginación (`TablePagination` de MUI) en `EntityCrudPage.jsx` y en los listados de `Usuario` y `Operador`.

### B. Infraestructura PostGIS, Modelo Espacial e Índices GIST
- [x] Actualizar `Base_De_Datos/Dockerfile` para instalar `postgresql-16-postgis-3` y `postgresql-16-postgis-3-scripts` manteniendo `postgresql-16-cron`.
- [x] Habilitar `CREATE EXTENSION IF NOT EXISTS postgis;` en `Base_De_Datos/DB.sql`.
- [x] **Componente Espacial 1 — Estaciones (`POINT`):** Añadir columna `ubicacion GEOMETRY(Point, 4326)` en `estaciones` (sincronizada con `longitud`/`latitud`) + índice `GIST` (`idx_estaciones_ubicacion_gist`).
- [x] **Componente Espacial 2 — Trayectorias de Viajes (`LINESTRING`):** Añadir `trayectoria GEOMETRY(LineString, 4326)`, `ubicacion_fin GEOMETRY(Point, 4326)` y `distancia_metros DECIMAL(10,2)` en `viajes` + índices `GIST` (`idx_viajes_trayectoria_gist`, `idx_viajes_ubicacion_fin_gist`).
- [x] **Componente Espacial 3 — Área de Operación (`POLYGON`):** Crear tabla `zonas_operacion` con `poligono GEOMETRY(Polygon, 4326)` + índice `GIST` (`idx_zonas_operacion_poligono_gist`).
- [x] **Componente Espacial 4 — Zonas de Velocidad Reducida (`POLYGON`):** Crear tabla `zonas_velocidad_reducida` con `poligono GEOMETRY(Polygon, 4326)` + índice `GIST` (`idx_zonas_velocidad_poligono_gist`) y tabla `advertencias_usuarios`.
- [x] **Componente Espacial 5 — Sectores de la Ciudad (`POLYGON`):** Crear tabla `sectores_ciudad` con `poligono GEOMETRY(Polygon, 4326)` + índice `GIST` (`idx_sectores_ciudad_poligono_gist`) para agrupar el mapa de calor.
- [x] Poblar `DB.sql` con seeders geoespaciales realistas de Santiago/Providencia (estaciones, polígono de operación, parques/paseos de velocidad reducida, sectores urbanos, trayectorias GPS y advertencias iniciales).

### C. Lógica Espacial en PostgreSQL / PostGIS (Las 6 Tareas del Grupo 2)
- [x] **Tarea PostGIS (Trigger Anclaje Virtual y Área de Operación):** Implementar `trigger_validar_fin_viaje_espacial` que impida finalizar un viaje si `ubicacion_fin` está fuera del área de operación (`ST_Contains`) o a más de 30 metros de la estación destino (`ST_DWithin` sobre `geography`).
- [x] **Procedimiento Almacenado (`finalizar_viaje` + `ST_Length`):** Actualizar `finalizar_viaje` para procesar la trayectoria GPS, calcular la distancia real recorrida en metros mediante `ST_Length(trayectoria::geography)` y almacenarla junto al cobro del viaje en una sola transacción.
- [x] **Zonas de Velocidad Reducida (`ST_Intersects`):** Implementar detección automática (`trigger_detectar_zonas_velocidad_reducida`) de viajes cuya trayectoria intersecta (`ST_Intersects`) zonas de velocidad reducida, registrando la advertencia en `advertencias_usuarios`.
- [x] **Rebalanceo Inteligente (`ST_Distance`):** Implementar `fn_sugerir_origen_rebalanceo` y la versión inicial de `rebalancear_flota_inteligente`. Verificar en una base temporal la selección, el traslado, la reserva de una unidad, la distancia en metros y la atomicidad.
- [x] Actualizar el procedimiento inteligente y la recuperación de la orden con `INOUT`. Verificar en PostgreSQL/PostGIS temporal la creación y sustitución de la firma, el ID devuelto por JDBC, el rollback, el aislamiento `READ COMMITTED` y la concurrencia con el inicio de viajes usando `FOR NO KEY UPDATE` en estaciones.
- [x] Verificar la concurrencia de los procedimientos integrados con dos sesiones en una base temporal del PostgreSQL de Docker Compose. Los ocho escenarios cubrieron el inicio y cierre de viajes, ambos rebalanceos, el último cupo y la reserva mínima de un vehículo del mismo tipo.
- [x] **Vista Materializada (`"Corredores de Mayor Uso"`):** Crear `mv_corredores_mayor_uso` agrupando las trayectorias de viajes por `sectores_ciudad`, con índice único, función de refresco concurrente y programación automática con `pg_cron`.

### D. Capa de Servicios Backend (API REST + GeoJSON sin ORM)
- [x] Crear estructura/DTOs GeoJSON RFC 7946 (`Feature` y `FeatureCollection`) compatibles con Spring Boot `4.0.8` y Jackson 3 (`tools.jackson.*`).
- [x] Exponer las lecturas GeoJSON de estaciones (`/api/estaciones/geojson`) y capas del mapa (`/api/mapa/capas`), y las lecturas y CRUD administrativos de áreas de operación (`/api/zonas-operacion`) y zonas de velocidad reducida (`/api/zonas-velocidad-reducida`).
- [x] Implementar el CRUD GeoJSON de sectores (`/api/sectores-ciudad`) para el rol `Operador` y verificarlo en una base temporal con PostgreSQL y PostGIS.
- [x] Verificar en Docker Compose el CRUD de sectores, los refrescos inicial, manual y horario de corredores y la desaparición del sector temporal de la tabla y del reporte tras refrescar.
- [x] Actualizar `POST /api/viajes/{id}/finalizar` para recibir trayectoria/ubicación GPS en GeoJSON, devolver distancia real y propagar rechazos `409` del trigger PostGIS; añadir `GET /api/viajes/{id}/trayectoria`.
- [x] Exponer endpoints de advertencias de velocidad reducida (`GET /api/advertencias/mis-advertencias` para `Usuario` y `GET /api/advertencias` para `Operador`).
- [x] Exponer `GET /api/rebalanceos/sugerencia` para `Operador` y verificar en PostgreSQL y PostGIS que la selección, el cupo y la ruta GeoJSON se calculan sin modificar datos.
- [x] Verificar `GET /api/rebalanceos/sugerencia` en Docker Compose con el esquema espacial y los datos semilla definitivos de BE-1.
- [x] Exponer `POST /api/rebalanceos/inteligente` para `Operador` y verificar en PostgreSQL y PostGIS la orden exacta bajo concurrencia, la respuesta `201`, los rechazos y el rollback si falla la recuperación.
- [x] Verificar `POST /api/rebalanceos/inteligente` en Docker Compose con el esquema y los datos semilla definitivos de BE-1.
- [x] Exponer `distanciaTrasladoMetros` y `esInteligente` como atributos de solo lectura en el CRUD de órdenes de rebalanceo y verificarlo con el rebalanceo manual en una base temporal.
- [x] Verificar las órdenes de rebalanceo con las columnas definitivas de BE-1 en Docker Compose.
- [x] Exponer endpoint GeoJSON del Mapa de Calor `GET /api/reportes/corredores-mayor-uso` (y refresco manual `POST /api/reportes/corredores-mayor-uso/refrescar`) para `Operador`.
- [x] Verificar en el despliegue integrado los permisos de BE-3. Las nueve operaciones comprobadas devolvieron `401` sin sesión y `403` con el rol `Usuario`.
- [ ] Completar la validación integrada de permisos para las demás rutas nuevas según `SecurityConfig.java`.

### E. Interfaz Web Frontend (React 19 + Mapas Interactivos)
- [x] Integrar librería cartográfica (`leaflet`) verificando compatibilidad con `npm ci` en Docker, `npm run lint` (`oxlint`) y `npm run build`.
- [ ] **Vista Usuario — Mapa de Red:** Mostrar en `PanelUsuario` el mapa interactivo con estaciones GeoJSON, polígono del área de operación y zonas de velocidad reducida.
- [ ] **Vista Usuario — Mi Viaje GPS:** Permitir en `MiViajePage` trazar/simular la trayectoria GPS y punto de cierre sobre el mapa (permitiendo probar anclaje válido `≤ 30m`, rechazo `> 30m` y rechazo fuera del área de operación) y visualizar la distancia real recorrida al finalizar.
- [ ] **Vista Usuario — Historial y Advertencias:** Mostrar `distanciaMetros` y visor de ruta en `HistorialPage`, más vista/sección de advertencias registradas por zonas de velocidad reducida.
- [ ] **Vista Operador — Rebalanceo Inteligente:** Integrar en `RebalanceoPage` la sugerencia y ejecución automática con visualización en mapa de la estación con exceso más cercana (`ST_Distance`) y distancia del traslado.
- [ ] **Vista Operador — Mapa de Calor `"Corredores de Mayor Uso"`:** Crear vista `/operador/corredores` renderizando la vista materializada en formato GeoJSON por sector para planificar nuevas estaciones.
- [ ] **Vista Operador — Gestión Espacial:** Permitir selección/visualización de coordenadas en mapa al administrar estaciones/zonas.

### F. Entregables Finales y Validación Crítica
- [ ] Redactar `README.md` definitivo en `Lab-2-BDA-Grupo-2` con arquitectura PostGIS, manual de instalación paso a paso y documentación de endpoints con ejemplos JSON y GeoJSON.
- [ ] **Prueba Crítica de Aceptación:** Ejecutar instalación limpia desde cero (`docker compose down -v && docker compose up -d --build`) siguiendo **únicamente** el `README.md` y validar todos los flujos de `Usuario` y `Operador`.
- [ ] Elaborar y subir las diapositivas de defensa en `Carpeta_Presentacion/`.
