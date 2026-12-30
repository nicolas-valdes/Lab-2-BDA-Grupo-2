package cl.usach.bda.backend.repository;

import cl.usach.bda.backend.dto.ZonaVelocidadReducidaDTO;
import cl.usach.bda.backend.entities.ZonaVelocidadReducidaEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Optional;

@Repository
public class ZonaVelocidadReducidaRepository {
    private final JdbcTemplate jdbcTemplate;
    private final RowMapper<ZonaVelocidadReducidaEntity> zonaVelocidadRowMapper;

    public ZonaVelocidadReducidaRepository(JdbcTemplate jdbcTemplate, ObjectMapper objectMapper) {
        this.jdbcTemplate = jdbcTemplate;
        this.zonaVelocidadRowMapper = (rs, rowNum) ->
                ZonaVelocidadReducidaEntity.builder()
                        .idZonaVelocidad(rs.getLong("id_zona_velocidad"))
                        .nombreZona(rs.getString("nombre_zona"))
                        .tipoZona(rs.getString("tipo_zona"))
                        .velocidadMaximaKmh(rs.getObject("velocidad_maxima_kmh", Integer.class))
                        .poligonoGeoJson(objectMapper.readTree(rs.getString("poligono_geojson")))
                        .activa(rs.getBoolean("activa"))
                        .build();
    }

    public List<ZonaVelocidadReducidaEntity> findAll() {
        String sql = """
                SELECT id_zona_velocidad, nombre_zona, tipo_zona, velocidad_maxima_kmh,
                       ST_AsGeoJSON(ST_ForcePolygonCCW(poligono)) AS poligono_geojson,
                       activa
                FROM zonas_velocidad_reducida
                ORDER BY id_zona_velocidad
                """;
        return jdbcTemplate.query(sql, zonaVelocidadRowMapper);
    }

    public List<ZonaVelocidadReducidaEntity> findActivas() {
        String sql = """
                SELECT id_zona_velocidad, nombre_zona, tipo_zona, velocidad_maxima_kmh,
                       ST_AsGeoJSON(ST_ForcePolygonCCW(poligono)) AS poligono_geojson,
                       activa
                FROM zonas_velocidad_reducida
                WHERE activa = TRUE
                ORDER BY id_zona_velocidad
                """;
        return jdbcTemplate.query(sql, zonaVelocidadRowMapper);
    }

    public byte[] obtenerPoligonoValido(String poligonoGeoJson) {
        String sql = """
                WITH entrada AS (
                    SELECT ST_SetSRID(ST_GeomFromGeoJSON(?), 4326) AS poligono
                )
                SELECT ST_AsEWKB(poligono)
                FROM entrada
                WHERE ST_GeometryType(poligono) = 'ST_Polygon'
                  AND ST_SRID(poligono) = 4326
                  AND ST_NDims(poligono) = 2
                  AND NOT ST_IsEmpty(poligono)
                  AND ST_IsValid(poligono)
                """;
        return jdbcTemplate.query(sql, (rs, rowNum) -> rs.getBytes(1), poligonoGeoJson)
                .stream()
                .findFirst()
                .orElse(null);
    }

    public ZonaVelocidadReducidaEntity save(ZonaVelocidadReducidaDTO zona, byte[] poligonoValido) {
        String sql = """
                INSERT INTO zonas_velocidad_reducida (nombre_zona, tipo_zona, velocidad_maxima_kmh, poligono, activa)
                VALUES (?, ?, ?, ST_SetSRID(ST_GeomFromEWKB(?), 4326), COALESCE(?, TRUE))
                RETURNING id_zona_velocidad, nombre_zona, tipo_zona, velocidad_maxima_kmh,
                          ST_AsGeoJSON(ST_ForcePolygonCCW(poligono)) AS poligono_geojson,
                          activa
                """;
        return jdbcTemplate.queryForObject(sql, zonaVelocidadRowMapper,
                zona.nombreZona(),
                zona.tipoZona(),
                zona.velocidadMaximaKmh(),
                poligonoValido,
                zona.activa()
        );
    }

    public Optional<ZonaVelocidadReducidaEntity> update(Long idZonaVelocidad, ZonaVelocidadReducidaDTO zona, byte[] poligonoValido) {
        String sql = """
                UPDATE zonas_velocidad_reducida
                SET nombre_zona = ?,
                    tipo_zona = ?,
                    velocidad_maxima_kmh = ?,
                    poligono = COALESCE(ST_SetSRID(ST_GeomFromEWKB(?), 4326), poligono),
                    activa = COALESCE(?, activa)
                WHERE id_zona_velocidad = ?
                RETURNING id_zona_velocidad, nombre_zona, tipo_zona, velocidad_maxima_kmh,
                          ST_AsGeoJSON(ST_ForcePolygonCCW(poligono)) AS poligono_geojson,
                          activa
                """;
        return jdbcTemplate.query(sql, zonaVelocidadRowMapper,
                zona.nombreZona(),
                zona.tipoZona(),
                zona.velocidadMaximaKmh(),
                poligonoValido,
                zona.activa(),
                idZonaVelocidad
        ).stream().findFirst();
    }

    public boolean deleteById(Long idZonaVelocidad) {
        String sql = "DELETE FROM zonas_velocidad_reducida WHERE id_zona_velocidad = ?";
        int filasAfectadas = jdbcTemplate.update(sql, idZonaVelocidad);
        return filasAfectadas > 0;
    }
}
