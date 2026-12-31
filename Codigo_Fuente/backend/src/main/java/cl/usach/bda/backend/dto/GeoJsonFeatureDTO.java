package cl.usach.bda.backend.dto;
import tools.jackson.databind.JsonNode;
import java.util.Map;

public record GeoJsonFeatureDTO( 
        String type,
        Object id,
        JsonNode geometry,
        Map<String, Object> properties
    ){
    public static GeoJsonFeatureDTO of(Object id, JsonNode geometry, 
        Map<String, Object> properties) {
            return new GeoJsonFeatureDTO("Feature", id, geometry,properties);
        }
    }
