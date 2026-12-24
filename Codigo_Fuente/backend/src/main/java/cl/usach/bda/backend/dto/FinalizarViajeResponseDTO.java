package cl.usach.bda.backend.dto;

import java.math.BigDecimal;
import java.util.List;

public record FinalizarViajeResponseDTO(
        Long idViaje,
        Integer minutosViaje,
        BigDecimal distanciaMetros,
        BigDecimal costo,
        List<AdvertenciaUsuarioDTO> advertenciasGeneradas
) {
}
