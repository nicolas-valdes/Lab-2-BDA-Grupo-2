package cl.usach.bda.backend.repository;

import cl.usach.bda.backend.dto.DemandaEstacionHorariaDTO;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.List;

@Repository
public class ReporteRepository {

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;

    public ReporteRepository(JdbcTemplate jdbcTemplate, ObjectMapper objectMapper) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
    }

    private static final RowMapper<DemandaEstacionHorariaDTO> DEMANDA_ESTACION_HORARIA_ROW_MAPPER = (rs, rowNum) ->
            DemandaEstacionHorariaDTO.builder()
                    .idEstacion(rs.getLong("id_estacion"))
                    .nombreEstacion(rs.getString("nombre_estacion"))
                    .franjaHoraria(rs.getInt("franja_horaria"))
                    .viajesIniciados(rs.getLong("viajes_iniciados"))
                    .viajesFinalizados(rs.getLong("viajes_finalizados"))
                    .build();

    // Tarea 7: Lee la vista materializada mv_demanda_estacion_horaria.
    public List<DemandaEstacionHorariaDTO> obtenerDemandaEstacionHoraria() {
        String sql = """
                SELECT id_estacion, nombre_estacion, franja_horaria,
                       viajes_iniciados, viajes_finalizados
                FROM mv_demanda_estacion_horaria
                ORDER BY id_estacion ASC, franja_horaria ASC
                """;
        return jdbcTemplate.query(sql, DEMANDA_ESTACION_HORARIA_ROW_MAPPER);
    }

    public JsonNode obtenerCorredoresMayorUso() {
        String sql = """
                SELECT jsonb_build_object(
                    'type', 'FeatureCollection',
                    'features', COALESCE(jsonb_agg(jsonb_build_object(
                        'type', 'Feature',
                        'id', c.id_sector,
                        'geometry', ST_AsGeoJSON(ST_ForcePolygonCCW(c.poligono), 17, 0)::jsonb,
                        'properties', jsonb_build_object(
                            'idSector', c.id_sector,
                            'nombreSector', c.nombre_sector,
                            'comuna', c.comuna,
                            'totalViajes', c.total_viajes,
                            'usuariosUnicos', c.usuarios_unicos,
                            'distanciaCorredorMetros', c.distancia_corredor_metros,
                            'estacionesActualesSector', c.estaciones_actuales_sector,
                            'indicePrioridad', c.indice_prioridad
                        )
                    ) ORDER BY c.id_sector), '[]'::jsonb)
                )::text AS geojson
                FROM mv_corredores_mayor_uso c
                """;
        return jdbcTemplate.queryForObject(sql, (rs, rowNum) -> objectMapper.readTree(rs.getString("geojson")));
    }

    public void refrescarCorredoresMayorUso() {
        jdbcTemplate.execute("SELECT fn_refrescar_corredores_mayor_uso()");
    }
}
