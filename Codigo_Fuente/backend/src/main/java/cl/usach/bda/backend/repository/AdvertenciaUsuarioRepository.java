package cl.usach.bda.backend.repository;

import cl.usach.bda.backend.dto.AdvertenciaUsuarioDTO;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public class AdvertenciaUsuarioRepository {
  
    private final JdbcTemplate jdbcTemplate;

    public AdvertenciaUsuarioRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    private static final String SELECT_BASE = """
            SELECT
                a.id_advertencia,
                a.id_usuario,
                u.nombre_usuario,
                a.id_viaje,
                a.id_zona_velocidad,
                z.nombre_zona,
                z.tipo_zona,
                z.velocidad_maxima_kmh,
                a.mensaje,
                a.fecha_advertencia
            FROM advertencias_usuarios a
            JOIN usuarios u ON u.id_usuario = a.id_usuario
            JOIN zonas_velocidad_reducida z ON z.id_zona_velocidad = a.id_zona_velocidad
            """;

    private static final RowMapper<AdvertenciaUsuarioDTO> ROW_MAPPER = (rs, row) -> new AdvertenciaUsuarioDTO(
            rs.getLong("id_advertencia"),
            rs.getLong("id_usuario"),
            rs.getString("nombre_usuario"),
            rs.getLong("id_viaje"),
            rs.getLong("id_zona_velocidad"),
            rs.getString("nombre_zona"),
            rs.getString("tipo_zona"),
            rs.getObject("velocidad_maxima_kmh", Integer.class),
            rs.getString("mensaje"),
            rs.getObject("fecha_advertencia", LocalDateTime.class));

    public List<AdvertenciaUsuarioDTO> listarPorUsuario(Long idUsuario) {
        String sql = SELECT_BASE + """
                WHERE a.id_usuario = ?
                ORDER BY a.fecha_advertencia DESC, a.id_advertencia DESC
                """;
        return jdbcTemplate.query(sql, ROW_MAPPER, idUsuario);
    }

    public List<AdvertenciaUsuarioDTO> listarTodas(Long idUsuario) {
        String sql = SELECT_BASE + """
                WHERE (?::bigint IS NULL OR a.id_usuario = ?)
                ORDER BY a.fecha_advertencia DESC, a.id_advertencia DESC
                """;
        return jdbcTemplate.query(sql, ROW_MAPPER, idUsuario, idUsuario);
    }

    public List<AdvertenciaUsuarioDTO> listarPorViaje(Long idViaje) {
        String sql = SELECT_BASE + """
                WHERE a.id_viaje = ?
                ORDER BY a.id_advertencia
                """;
        return jdbcTemplate.query(sql, ROW_MAPPER, idViaje);
    }
}
