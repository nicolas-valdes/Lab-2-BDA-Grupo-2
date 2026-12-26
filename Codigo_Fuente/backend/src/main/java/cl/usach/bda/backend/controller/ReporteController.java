package cl.usach.bda.backend.controller;

import cl.usach.bda.backend.dto.DemandaEstacionHorariaDTO;
import cl.usach.bda.backend.service.ReporteService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

import java.util.List;

@RestController
@RequestMapping("/api/reportes")
public class ReporteController {

    private final ReporteService reporteService;

    public ReporteController(ReporteService reporteService) {
        this.reporteService = reporteService;
    }

    // Tarea 7: Demanda por estación y franja horaria, leída de la vista materializada.
    @GetMapping("/demanda-estacion-horaria")
    public ResponseEntity<List<DemandaEstacionHorariaDTO>> obtenerDemandaEstacionHoraria() {
        return ResponseEntity.ok(reporteService.obtenerDemandaEstacionHoraria());
    }

    @GetMapping(value = "/corredores-mayor-uso", produces = "application/geo+json")
    public ResponseEntity<JsonNode> obtenerCorredoresMayorUso() {
        return ResponseEntity.ok(reporteService.obtenerCorredoresMayorUso());
    }

    @PostMapping("/corredores-mayor-uso/refrescar")
    public ResponseEntity<Void> refrescarCorredoresMayorUso() {
        reporteService.refrescarCorredoresMayorUso();
        return ResponseEntity.noContent().build();
    }
}
