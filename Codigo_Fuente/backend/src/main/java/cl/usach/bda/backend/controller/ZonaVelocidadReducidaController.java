package cl.usach.bda.backend.controller;

import cl.usach.bda.backend.dto.GeoJsonFeatureCollectionDTO;
import cl.usach.bda.backend.dto.GeoJsonFeatureDTO;
import cl.usach.bda.backend.dto.ZonaVelocidadReducidaDTO;
import cl.usach.bda.backend.service.ZonaVelocidadReducidaService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/zonas-velocidad-reducida")
public class ZonaVelocidadReducidaController {

    private final ZonaVelocidadReducidaService service;

    public ZonaVelocidadReducidaController(ZonaVelocidadReducidaService service) {
        this.service = service;
    }

    @GetMapping
    public GeoJsonFeatureCollectionDTO listar() {
        return service.listar();
    }

    @PostMapping
    public ResponseEntity<GeoJsonFeatureDTO> crear(@RequestBody ZonaVelocidadReducidaDTO solicitud) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.crear(solicitud));
    }

    @PutMapping("/{id}")
    public ResponseEntity<GeoJsonFeatureDTO> actualizar(
            @PathVariable("id") Long id,
            @RequestBody ZonaVelocidadReducidaDTO solicitud) {
        return ResponseEntity.ok(service.actualizar(id, solicitud));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable("id") Long id) {
        service.eliminar(id);
        return ResponseEntity.noContent().build();
    }
}
