package cl.usach.bda.backend.controller;

import cl.usach.bda.backend.dto.SectorCiudadRequestDTO;
import cl.usach.bda.backend.service.SectorCiudadService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/sectores-ciudad")
public class SectorCiudadController {
    private static final String GEOJSON = "application/geo+json";

    private final SectorCiudadService service;

    public SectorCiudadController(SectorCiudadService service) {
        this.service = service;
    }

    @GetMapping(produces = GEOJSON)
    public JsonNode listar() {
        return service.listar();
    }

    @PostMapping(produces = GEOJSON)
    @ResponseStatus(HttpStatus.CREATED)
    public JsonNode crear(@Valid @RequestBody SectorCiudadRequestDTO solicitud) {
        return service.crear(solicitud);
    }

    @PutMapping(value = "/{id}", produces = GEOJSON)
    public JsonNode actualizar(@PathVariable Long id, @Valid @RequestBody SectorCiudadRequestDTO solicitud) {
        return service.actualizar(id, solicitud);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void eliminar(@PathVariable Long id) {
        service.eliminar(id);
    }
}
