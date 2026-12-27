package cl.usach.bda.backend.service;

import cl.usach.bda.backend.dto.SectorCiudadRequestDTO;
import cl.usach.bda.backend.entities.SectorCiudadEntity;
import cl.usach.bda.backend.repository.SectorCiudadRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.NoSuchElementException;

@Service
public class SectorCiudadService {
    private final SectorCiudadRepository repository;
    private final ObjectMapper objectMapper;

    public SectorCiudadService(SectorCiudadRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    public JsonNode listar() {
        ObjectNode coleccion = objectMapper.createObjectNode();
        coleccion.put("type", "FeatureCollection");
        ArrayNode features = coleccion.putArray("features");
        repository.listar().forEach(sector -> features.add(crearFeature(sector)));
        return coleccion;
    }

    @Transactional
    public JsonNode crear(SectorCiudadRequestDTO solicitud) {
        byte[] poligono = validarPoligono(solicitud.poligonoGeoJson());
        return crearFeature(repository.crear(solicitud, poligono));
    }

    @Transactional
    public JsonNode actualizar(Long id, SectorCiudadRequestDTO solicitud) {
        validarId(id);
        byte[] poligono = validarPoligono(solicitud.poligonoGeoJson());
        return repository.actualizar(id, solicitud, poligono)
                .map(this::crearFeature)
                .orElseThrow(() -> sectorNoEncontrado(id));
    }

    @Transactional
    public void eliminar(Long id) {
        validarId(id);
        if (!repository.eliminar(id)) {
            throw sectorNoEncontrado(id);
        }
    }

    private byte[] validarPoligono(JsonNode geometria) {
        JsonNode coordenadas = geometria.path("coordinates");
        if (!geometria.isObject() || !"Polygon".equals(geometria.path("type").stringValue(null))
                || geometria.has("crs") || !coordenadas.isArray() || coordenadas.isEmpty()) {
            throw new IllegalArgumentException("poligonoGeoJson debe ser un Polygon GeoJSON no vacío en WGS 84.");
        }

        for (JsonNode anillo : coordenadas) {
            validarAnillo(anillo);
        }

        byte[] poligono = repository.obtenerPoligonoValido(geometria.toString());
        if (poligono == null) {
            throw new IllegalArgumentException("El polígono del sector no es válido según PostGIS.");
        }
        return poligono;
    }

    private static void validarAnillo(JsonNode anillo) {
        if (!anillo.isArray() || anillo.size() < 4) {
            throw new IllegalArgumentException("Cada anillo del polígono debe tener al menos cuatro posiciones.");
        }
        for (JsonNode posicion : anillo) {
            if (!posicion.isArray() || posicion.size() != 2
                    || !esCoordenadaValida(posicion.get(0), 180) || !esCoordenadaValida(posicion.get(1), 90)) {
                throw new IllegalArgumentException("Cada posición debe contener longitud y latitud numéricas en rango.");
            }
        }
        JsonNode inicio = anillo.get(0);
        JsonNode fin = anillo.get(anillo.size() - 1);
        if (inicio.get(0).doubleValue() != fin.get(0).doubleValue()
                || inicio.get(1).doubleValue() != fin.get(1).doubleValue()) {
            throw new IllegalArgumentException("Cada anillo del polígono debe estar cerrado.");
        }
    }

    private static boolean esCoordenadaValida(JsonNode coordenada, int limite) {
        return coordenada.isNumber() && Math.abs(coordenada.doubleValue()) <= limite;
    }

    private static void validarId(Long id) {
        if (id <= 0) {
            throw new IllegalArgumentException("El ID del sector debe ser mayor que cero.");
        }
    }

    private static NoSuchElementException sectorNoEncontrado(Long id) {
        return new NoSuchElementException("Sector de ciudad con ID " + id + " no encontrado.");
    }

    private ObjectNode crearFeature(SectorCiudadEntity sector) {
        ObjectNode feature = objectMapper.createObjectNode();
        feature.put("type", "Feature");
        feature.put("id", sector.getIdSector());
        feature.set("geometry", sector.getPoligono());
        ObjectNode propiedades = feature.putObject("properties");
        propiedades.put("idSector", sector.getIdSector());
        propiedades.put("nombreSector", sector.getNombreSector());
        propiedades.put("comuna", sector.getComuna());
        return feature;
    }
}
