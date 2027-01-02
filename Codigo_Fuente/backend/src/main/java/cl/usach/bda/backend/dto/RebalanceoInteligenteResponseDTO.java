package cl.usach.bda.backend.dto;

import java.math.BigDecimal;

public record RebalanceoInteligenteResponseDTO(
        Long idOrden,
        Long idEstacionOrigen,
        String nombreEstacionOrigen,
        Long idEstacionDestino,
        Integer cantidadVehiculos,
        BigDecimal distanciaTrasladoMetros,
        Boolean esInteligente
) {
}
