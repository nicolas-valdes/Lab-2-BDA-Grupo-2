package cl.usach.bda.backend.repository;

import cl.usach.bda.backend.dto.SectorCiudadRequestDTO;
import cl.usach.bda.backend.entities.SectorCiudadEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Optional;

@Repository
public class SectorCiudadRepository {
    private final JdbcTemplate jdbcTemplate;
    private final RowMapper<SectorCiudadEntity> sectorRowMapper;

    public SectorCiudadRepository(JdbcTemplate jdbcTemplate, ObjectMapper objectMapper) {
        this.jdbcTemplate = jdbcTemplate;
        this.sectorRowMapper = (rs, rowNum) -> SectorCiudadEntity.builder()
                .idSector(rs.getLong("id_sector"))
                .nombreSector(rs.getString("nombre_sector"))
                .comuna(rs.getString("comuna"))
                .poligono(objectMapper.readTree(rs.getString("poligono_geojson")))
                .build();
    }

    public List<SectorCiudadEntity> listar() {
        String sql = """
                SELECT id_sector, nombre_sector, comuna,
                       ST_AsGeoJSON(ST_ForcePolygonCCW(poligono), 17, 0) AS poligono_geojson
                FROM sectores_ciudad
                ORDER BY id_sector
                """;
        return jdbcTemplate.query(sql, sectorRowMapper);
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
                .stream().findFirst().orElse(null);
    }

    public SectorCiudadEntity crear(SectorCiudadRequestDTO solicitud, byte[] poligono) {
        String sql = """
                INSERT INTO sectores_ciudad (nombre_sector, comuna, poligono)
                VALUES (?, ?, ST_GeomFromEWKB(?))
                RETURNING id_sector, nombre_sector, comuna,
                          ST_AsGeoJSON(ST_ForcePolygonCCW(poligono), 17, 0) AS poligono_geojson
                """;
        return jdbcTemplate.queryForObject(sql, sectorRowMapper, solicitud.nombreSector(), solicitud.comuna(), poligono);
    }

    public Optional<SectorCiudadEntity> actualizar(Long id, SectorCiudadRequestDTO solicitud, byte[] poligono) {
        String sql = """
                UPDATE sectores_ciudad
                SET nombre_sector = ?, comuna = ?, poligono = ST_GeomFromEWKB(?)
                WHERE id_sector = ?
                RETURNING id_sector, nombre_sector, comuna,
                          ST_AsGeoJSON(ST_ForcePolygonCCW(poligono), 17, 0) AS poligono_geojson
                """;
        return jdbcTemplate.query(sql, sectorRowMapper, solicitud.nombreSector(), solicitud.comuna(), poligono, id)
                .stream().findFirst();
    }

    public boolean eliminar(Long id) {
        String sql = """
                DELETE FROM sectores_ciudad
                WHERE id_sector = ?
                """;
        return jdbcTemplate.update(sql, id) > 0;
    }
}
