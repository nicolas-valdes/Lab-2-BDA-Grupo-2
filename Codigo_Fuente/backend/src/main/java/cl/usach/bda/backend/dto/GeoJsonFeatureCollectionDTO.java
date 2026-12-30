package cl.usach.bda.backend.dto;
import java.util.List;

public record GeoJsonFeatureCollectionDTO(
        String type,
        List<GeoJsonFeatureDTO> features
) {
    public static GeoJsonFeatureCollectionDTO of(List<GeoJsonFeatureDTO> features) {
        return new GeoJsonFeatureCollectionDTO("FeatureCollection", features);
    }
}