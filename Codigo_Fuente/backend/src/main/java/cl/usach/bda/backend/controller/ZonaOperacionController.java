package cl.usach.bda.backend.controller;

import cl.usach.bda.backend.dto.GeoJsonFeatureCollectionDTO;
import cl.usach.bda.backend.dto.GeoJsonFeatureDTO;
import cl.usach.bda.backend.dto.ZonaOperacionDTO;
import cl.usach.bda.backend.service.ZonaOperacionService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/zonas-operacion")
public class ZonaOperacionController {

    private final ZonaOperacionService service;

    public ZonaOperacionController(ZonaOperacionService service) {
        this.service = service;
    }

    // operaciones CRUD para ZonaOperacion
    @GetMapping
    public GeoJsonFeatureCollectionDTO listar() {
        return service.listar();
    }

    @PostMapping
    public ResponseEntity<GeoJsonFeatureDTO> crear(@RequestBody ZonaOperacionDTO solicitud) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.crear(solicitud));
    }

    @PutMapping("/{id}")
    public ResponseEntity<GeoJsonFeatureDTO> actualizar(
            @PathVariable("id") Long id,
            @RequestBody ZonaOperacionDTO solicitud) {
        return ResponseEntity.ok(service.actualizar(id, solicitud));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable("id") Long id) {
        service.eliminar(id);
        return ResponseEntity.noContent().build();
    }
}
