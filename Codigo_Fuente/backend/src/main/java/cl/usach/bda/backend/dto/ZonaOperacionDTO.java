package cl.usach.bda.backend.dto;
import tools.jackson.databind.JsonNode;

public record ZonaOperacionDTO(
    String nombreZona,
    String descripcion,
    JsonNode poligonoGeoJson,
    Boolean activa
) {}
