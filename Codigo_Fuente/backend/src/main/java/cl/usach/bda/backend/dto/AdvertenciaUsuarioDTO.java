package cl.usach.bda.backend.dto;

import java.time.LocalDateTime;

public record AdvertenciaUsuarioDTO(
        Long idAdvertencia,
        Long idUsuario,
        String nombreUsuario,
        Long idViaje,
        Long idZonaVelocidad,
        String nombreZona,
        String tipoZona,
        Integer velocidadMaximaKmh,
        String mensaje,
        LocalDateTime fechaAdvertencia
) {
}
