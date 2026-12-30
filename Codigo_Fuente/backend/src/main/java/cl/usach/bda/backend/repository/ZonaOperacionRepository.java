package cl.usach.bda.backend.repository;

import cl.usach.bda.backend.dto.ZonaOperacionDTO;
import cl.usach.bda.backend.entities.ZonaOperacionEntity;
import tools.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class ZonaOperacionRepository {
    private final JdbcTemplate jdbcTemplate;
    private final RowMapper<ZonaOperacionEntity> zonaOperacionRowMapper;

    public ZonaOperacionRepository(JdbcTemplate jdbcTemplate, ObjectMapper objectMapper) {
        this.jdbcTemplate = jdbcTemplate;
        this.zonaOperacionRowMapper = (rs, rowNum) ->
                ZonaOperacionEntity.builder()
                        .idZona(rs.getLong("id_zona"))
                        .nombreZona(rs.getString("nombre_zona"))
                        .descripcion(rs.getString("descripcion"))
                        .poligonoGeoJson(objectMapper.readTree(rs.getString("poligono_geojson")))
                        .activa(rs.getBoolean("activa"))
                        .build();
    }

    public List<ZonaOperacionEntity> findAll() {
        String sql = """
                SELECT id_zona, nombre_zona, descripcion,
                       ST_AsGeoJSON(ST_ForcePolygonCCW(poligono)) AS poligono_geojson,
                       activa
                FROM zonas_operacion
                ORDER BY id_zona
                """;
        return jdbcTemplate.query(sql, zonaOperacionRowMapper);
    }

    public List<ZonaOperacionEntity> findActivas() {
        String sql = """
                SELECT id_zona, nombre_zona, descripcion,
                       ST_AsGeoJSON(ST_ForcePolygonCCW(poligono)) AS poligono_geojson,
                       activa
                FROM zonas_operacion
                WHERE activa = TRUE
                ORDER BY id_zona
                """;
        return jdbcTemplate.query(sql, zonaOperacionRowMapper);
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

    public ZonaOperacionEntity save(ZonaOperacionDTO zonaOperacion, byte[]
    poligonoValido) {
        String sql = """
                INSERT INTO zonas_operacion (nombre_zona, descripcion, 
                poligono, activa)
                VALUES (?, ?, ST_SetSRID(ST_GeomFromEWKB(?), 4326),
                COALESCE(?, TRUE))
                RETURNING id_zona, nombre_zona, descripcion, 
                          ST_AsGeoJSON(ST_ForcePolygonCCW(poligono)) AS
                          poligono_geojson,                                  
                          activa                                             
                """;                                                         
        return jdbcTemplate.queryForObject(sql, zonaOperacionRowMapper,      
                zonaOperacion.nombreZona(),                                  
                zonaOperacion.descripcion(),                                 
                poligonoValido,                                              
                zonaOperacion.activa()                                       
        );                                                                   
    }                                                                        
                                                                             
    public Optional<ZonaOperacionEntity> update(Long idZona, ZonaOperacionDTO zonaOperacion, byte[] poligonoValido) {
        String sql = """
                UPDATE zonas_operacion
                SET nombre_zona = ?,
                    descripcion = ?,
                    poligono = COALESCE(ST_SetSRID(ST_GeomFromEWKB(?), 4326), poligono),
                    activa = COALESCE(?, activa)
                WHERE id_zona = ?
                RETURNING id_zona, nombre_zona, descripcion,
                          ST_AsGeoJSON(ST_ForcePolygonCCW(poligono)) AS poligono_geojson,
                          activa
                """;
        return jdbcTemplate.query(sql, zonaOperacionRowMapper,
                zonaOperacion.nombreZona(),
                zonaOperacion.descripcion(),
                poligonoValido,
                zonaOperacion.activa(),
                idZona
        ).stream().findFirst();
    }


    public boolean deleteById(Long idZona) {
        String sql = "DELETE FROM zonas_operacion WHERE id_zona = ?";
        int filasAfectadas = jdbcTemplate.update(sql, idZona);
        return (filasAfectadas > 0);
    }
        
}