package cl.usach.bda.backend.dto;

import tools.jackson.databind.JsonNode;

public record ZonaVelocidadReducidaDTO(
        String nombreZona,
        String tipoZona,
        Integer velocidadMaximaKmh,
        JsonNode poligonoGeoJson,
        Boolean activa
) {
}
