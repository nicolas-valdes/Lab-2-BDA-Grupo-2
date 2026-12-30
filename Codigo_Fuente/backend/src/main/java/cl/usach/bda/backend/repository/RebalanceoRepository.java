package cl.usach.bda.backend.repository;

import cl.usach.bda.backend.dto.RebalanceoInteligenteRequestDTO;
import cl.usach.bda.backend.dto.RebalanceoInteligenteResponseDTO;
import cl.usach.bda.backend.dto.RebalanceoRequestDTO;
import cl.usach.bda.backend.dto.SugerenciaRebalanceoDTO;
import org.springframework.dao.DataRetrievalFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.PreparedStatementCallback;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

@Repository
public class RebalanceoRepository {
    private final JdbcTemplate jdbcTemplate;
    private final RowMapper<ConsultaSugerencia> consultaSugerenciaMapper;

    public RebalanceoRepository(JdbcTemplate jdbcTemplate, ObjectMapper objectMapper) {
        this.jdbcTemplate = jdbcTemplate;
        this.consultaSugerenciaMapper = (rs, rowNum) -> {
            Long idOrigen = rs.getObject("id_estacion_origen", Long.class);
            long cupoLibre = rs.getLong("cupo_libre_destino");
            SugerenciaRebalanceoDTO sugerencia = idOrigen == null ? null : new SugerenciaRebalanceoDTO(
                    idOrigen,
                    rs.getString("nombre_estacion_origen"),
                    rs.getLong("id_estacion_destino"),
                    rs.getString("nombre_estacion_destino"),
                    rs.getLong("disponibles_tipo"),
                    cupoLibre,
                    rs.getBigDecimal("distancia_metros"),
                    objectMapper.readTree(rs.getString("ruta_geojson"))
            );
            return new ConsultaSugerencia(rs.getBoolean("destino_existe"), rs.getBoolean("tipo_existe"),
                    rs.getBoolean("destino_activo"), cupoLibre, sugerencia);
        };
    }

    public record ConsultaSugerencia(
            boolean destinoExiste,
            boolean tipoExiste,
            boolean destinoActivo,
            long cupoLibreDestino,
            SugerenciaRebalanceoDTO sugerencia
    ) {
    }

    public ConsultaSugerencia consultarSugerencia(long idEstacionDestino, long idTipoVehiculo, int cantidad) {
        String sql = """
                WITH solicitud AS (
                    SELECT CAST(? AS BIGINT) AS id_destino, CAST(? AS BIGINT) AS id_tipo,
                           CAST(? AS INT) AS cantidad
                ), contexto AS (
                    SELECT d.id_estacion AS id_estacion_destino,
                           d.nombre_estacion AS nombre_estacion_destino,
                           d.ubicacion AS ubicacion_destino,
                           d.id_estacion IS NOT NULL AS destino_existe,
                           t.id_tipo_vehiculo IS NOT NULL AS tipo_existe,
                           COALESCE(d.estacion_activa, FALSE) AS destino_activo,
                           GREATEST(0, d.capacidad - (
                               SELECT COUNT(*) FROM vehiculos v WHERE v.id_estacion = d.id_estacion
                           )) AS cupo_libre_destino,
                           s.id_tipo, s.cantidad
                    FROM solicitud s
                    LEFT JOIN estaciones d ON d.id_estacion = s.id_destino
                    LEFT JOIN tipos_vehiculos t ON t.id_tipo_vehiculo = s.id_tipo
                ), destino_elegible AS MATERIALIZED (
                    SELECT id_estacion_destino, id_tipo, cantidad
                    FROM contexto
                    WHERE destino_activo AND tipo_existe AND cupo_libre_destino >= cantidad
                ), sugerencia AS (
                    SELECT f.*
                    FROM destino_elegible e
                    CROSS JOIN LATERAL fn_sugerir_origen_rebalanceo(e.id_estacion_destino, e.id_tipo, e.cantidad) f
                )
                SELECT c.destino_existe, c.tipo_existe, c.destino_activo, c.cupo_libre_destino,
                       c.id_estacion_destino, c.nombre_estacion_destino,
                       s.id_estacion_origen, s.nombre_estacion AS nombre_estacion_origen,
                       s.disponibles_tipo, s.distancia_metros,
                       CASE WHEN o.id_estacion IS NOT NULL THEN jsonb_build_object(
                           'type', 'Feature',
                           'geometry', ST_AsGeoJSON(ST_MakeLine(o.ubicacion, c.ubicacion_destino))::jsonb,
                           'properties', '{}'::jsonb
                       ) END AS ruta_geojson
                FROM contexto c
                LEFT JOIN sugerencia s ON TRUE
                LEFT JOIN estaciones o ON o.id_estacion = s.id_estacion_origen
                """;
        return jdbcTemplate.queryForObject(sql, consultaSugerenciaMapper, idEstacionDestino, idTipoVehiculo, cantidad);
    }

    // Tarea 4: Llama al procedimiento rebalancear_flota.
    public void rebalancear(RebalanceoRequestDTO solicitud, Long idOperador) {
        jdbcTemplate.execute("CALL rebalancear_flota(?, ?, ?, ?, ?)",
                (PreparedStatementCallback<Void>) statement -> {
                    statement.setLong(1, solicitud.idEstacionOrigen());
                    statement.setLong(2, solicitud.idEstacionDestino());
                    statement.setLong(3, idOperador);
                    statement.setInt(4, solicitud.cantidadVehiculos());
                    statement.setLong(5, solicitud.idTipoVehiculo());
                    statement.execute();
                    return null;
                });
    }

    public long ejecutarRebalanceoInteligente(RebalanceoInteligenteRequestDTO solicitud, Long idOperador) {
        String sql = """
                CALL rebalancear_flota_inteligente(?, ?, ?, ?, CAST(NULL AS BIGINT))
                """;
        Long idOrden = jdbcTemplate.queryForObject(sql, (rs, rowNum) -> rs.getObject("p_id_orden", Long.class),
                solicitud.idEstacionDestino(), idOperador, solicitud.cantidadVehiculos(), solicitud.idTipoVehiculo());
        if (idOrden == null) {
            throw new DataRetrievalFailureException("El rebalanceo inteligente no devolvió el ID de la orden.");
        }
        return idOrden;
    }

    // Se ejecuta justo después del CALL en la misma transacción JDBC.
    public RebalanceoInteligenteResponseDTO obtenerOrdenInteligenteCreada(
            long idOrden, RebalanceoInteligenteRequestDTO solicitud, Long idOperador) {
        String sql = """
                SELECT o.id_orden, o.id_estacion_origen, e.nombre_estacion, o.id_estacion_destino,
                       o.cantidad_vehiculos, o.distancia_traslado_metros, o.es_inteligente
                FROM ordenes_rebalanceo o
                JOIN estaciones e ON e.id_estacion = o.id_estacion_origen
                WHERE o.id_orden = ?
                  AND o.id_operador = ?
                  AND o.id_estacion_destino = ?
                  AND o.cantidad_vehiculos = ?
                  AND o.es_inteligente = TRUE
                """;
        return jdbcTemplate.queryForObject(sql, (rs, rowNum) -> new RebalanceoInteligenteResponseDTO(
                rs.getLong("id_orden"),
                rs.getLong("id_estacion_origen"),
                rs.getString("nombre_estacion"),
                rs.getLong("id_estacion_destino"),
                rs.getInt("cantidad_vehiculos"),
                rs.getBigDecimal("distancia_traslado_metros"),
                rs.getBoolean("es_inteligente")
        ), idOrden, idOperador, solicitud.idEstacionDestino(), solicitud.cantidadVehiculos());
    }
}
