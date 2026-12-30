package cl.usach.bda.backend.service;

import cl.usach.bda.backend.dto.GeoJsonFeatureCollectionDTO;
import cl.usach.bda.backend.dto.GeoJsonFeatureDTO;
import cl.usach.bda.backend.dto.ZonaOperacionDTO;
import cl.usach.bda.backend.entities.ZonaOperacionEntity;
import cl.usach.bda.backend.repository.ZonaOperacionRepository;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

@Service
public class ZonaOperacionService {

    private final ZonaOperacionRepository repository;
    private final ObjectMapper objectMapper;

    public ZonaOperacionService(ZonaOperacionRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    // Métodos auxiliares.

     private void validarDatosBasicos(ZonaOperacionDTO solicitud) {
        if (solicitud == null || solicitud.nombreZona() == null || solicitud.nombreZona().isBlank()) {
            throw new IllegalArgumentException("El nombre de la zona de operación es obligatorio.");
        }
    }

    private byte[] validarPoligono(JsonNode poligonoGeoJson, boolean obligatorio) {
        if (poligonoGeoJson == null || poligonoGeoJson.isNull()) {
            if (obligatorio) {
                throw new IllegalArgumentException("El polígono GeoJSON es obligatorio.");
            }
            return null;
        }
        String json = objectMapper.writeValueAsString(poligonoGeoJson);
        byte[] poligono;
        try {
            poligono = repository.obtenerPoligonoValido(json);
        } catch (DataAccessException ex) {
            throw new IllegalArgumentException("El polígono GeoJSON no tiene un formato válido.", ex);
        }
        if (poligono == null) {
            throw new IllegalArgumentException(
                    "La geometría debe ser un GeoJSON de tipo Polygon 2D válido en SRID 4326.");
        }
        return poligono;
    }

    private GeoJsonFeatureDTO aFeature(ZonaOperacionEntity zona) {
        Map<String, Object> properties = new LinkedHashMap<>();
        properties.put("idZona", zona.getIdZona());
        properties.put("nombreZona", zona.getNombreZona());
        properties.put("descripcion", zona.getDescripcion());
        properties.put("activa", zona.getActiva());
        return GeoJsonFeatureDTO.of(zona.getIdZona(), zona.getPoligonoGeoJson(), properties);
    }

    public GeoJsonFeatureCollectionDTO listar() {
        List<GeoJsonFeatureDTO> features = repository.findAll().stream()
                .map(this::aFeature)
                .toList();
        return GeoJsonFeatureCollectionDTO.of(features);
    }

    public GeoJsonFeatureCollectionDTO listarActivas() {
        List<GeoJsonFeatureDTO> features = repository.findActivas().stream()
                .map(this::aFeature)
                .toList();
        return GeoJsonFeatureCollectionDTO.of(features);
    }

    public GeoJsonFeatureDTO crear(ZonaOperacionDTO solicitud) {
        validarDatosBasicos(solicitud);
        byte[] poligono = validarPoligono(solicitud.poligonoGeoJson(), true);
        ZonaOperacionEntity creada = repository.save(solicitud, poligono);
        return aFeature(creada);
    }

    public GeoJsonFeatureDTO actualizar(Long idZona, ZonaOperacionDTO solicitud) {
        validarDatosBasicos(solicitud);
        byte[] poligono = validarPoligono(solicitud.poligonoGeoJson(), false);
        ZonaOperacionEntity actualizada = repository.update(idZona, solicitud, poligono)
                .orElseThrow(() -> new NoSuchElementException("No existe la zona de operación con id " + idZona + "."));
        return aFeature(actualizada);
    }

    public void eliminar(Long idZona) {
        if (!repository.deleteById(idZona)) {
            throw new NoSuchElementException("No existe la zona de operación con id " + idZona + ".");
        }
    }

}
