package cl.usach.bda.backend.service;

import cl.usach.bda.backend.dto.GeoJsonFeatureCollectionDTO;
import cl.usach.bda.backend.dto.GeoJsonFeatureDTO;
import cl.usach.bda.backend.dto.ZonaVelocidadReducidaDTO;
import cl.usach.bda.backend.entities.ZonaVelocidadReducidaEntity;
import cl.usach.bda.backend.repository.ZonaVelocidadReducidaRepository;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

@Service
public class ZonaVelocidadReducidaService {

    private final ZonaVelocidadReducidaRepository repository;
    private final ObjectMapper objectMapper;

    public ZonaVelocidadReducidaService(ZonaVelocidadReducidaRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    // Métodos auxiliares.

     private void validarDatosBasicos(ZonaVelocidadReducidaDTO solicitud) {
        if (solicitud == null || solicitud.nombreZona() == null || solicitud.nombreZona().isBlank()) {
            throw new IllegalArgumentException("El nombre de la zona de velocidad reducida es obligatorio.");
        }
        if (solicitud.tipoZona() == null || solicitud.tipoZona().isBlank()) {
            throw new IllegalArgumentException("El tipo de zona es obligatorio.");
        }
        if (solicitud.velocidadMaximaKmh() == null || solicitud.velocidadMaximaKmh() <= 0) {
            throw new IllegalArgumentException("La velocidad máxima debe ser mayor que cero.");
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

    private GeoJsonFeatureDTO aFeature(ZonaVelocidadReducidaEntity zona) {
        Map<String, Object> properties = new LinkedHashMap<>();
        properties.put("idZonaVelocidad", zona.getIdZonaVelocidad());
        properties.put("nombreZona", zona.getNombreZona());
        properties.put("tipoZona", zona.getTipoZona());
        properties.put("velocidadMaximaKmh", zona.getVelocidadMaximaKmh());
        properties.put("activa", zona.getActiva());
        return GeoJsonFeatureDTO.of(zona.getIdZonaVelocidad(), zona.getPoligonoGeoJson(), properties);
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

    public GeoJsonFeatureDTO crear(ZonaVelocidadReducidaDTO solicitud) {
        validarDatosBasicos(solicitud);
        byte[] poligono = validarPoligono(solicitud.poligonoGeoJson(), true);
        ZonaVelocidadReducidaEntity creada = repository.save(solicitud, poligono);
        return aFeature(creada);
    }

    public GeoJsonFeatureDTO actualizar(Long idZonaVelocidad, ZonaVelocidadReducidaDTO solicitud) {
        validarDatosBasicos(solicitud);
        byte[] poligono = validarPoligono(solicitud.poligonoGeoJson(), false);
        ZonaVelocidadReducidaEntity actualizada = repository.update(idZonaVelocidad, solicitud, poligono)
                .orElseThrow(() -> new NoSuchElementException(
                        "No existe la zona de velocidad reducida con id " + idZonaVelocidad + "."));
        return aFeature(actualizada);
    }

    public void eliminar(Long idZonaVelocidad) {
        if (!repository.deleteById(idZonaVelocidad)) {
            throw new NoSuchElementException(
                    "No existe la zona de velocidad reducida con id " + idZonaVelocidad + ".");
        }
    }
}
