package cl.usach.bda.backend.dto;

public record MapaCapasDTO(
    GeoJsonFeatureCollectionDTO estaciones,
    GeoJsonFeatureCollectionDTO areasOperacion,
    GeoJsonFeatureCollectionDTO zonasVelocidadReducida
) {}
