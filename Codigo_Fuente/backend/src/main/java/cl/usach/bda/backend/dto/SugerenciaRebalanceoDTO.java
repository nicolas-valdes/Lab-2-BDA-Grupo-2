package cl.usach.bda.backend.dto;

import tools.jackson.databind.JsonNode;

import java.math.BigDecimal;

public record SugerenciaRebalanceoDTO(
        Long idEstacionOrigen,
        String nombreEstacionOrigen,
        Long idEstacionDestino,
        String nombreEstacionDestino,
        Long disponiblesTipoOrigen,
        Long cupoLibreDestino,
        BigDecimal distanciaMetros,
        JsonNode rutaGeoJson
) {
}
