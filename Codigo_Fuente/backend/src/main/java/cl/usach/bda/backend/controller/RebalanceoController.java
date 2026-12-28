package cl.usach.bda.backend.controller;

import cl.usach.bda.backend.dto.RebalanceoInteligenteRequestDTO;
import cl.usach.bda.backend.dto.RebalanceoInteligenteResponseDTO;
import cl.usach.bda.backend.dto.RebalanceoRequestDTO;
import cl.usach.bda.backend.dto.SugerenciaRebalanceoDTO;
import cl.usach.bda.backend.service.RebalanceoService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/rebalanceos")
public class RebalanceoController {
    private final RebalanceoService service;

    public RebalanceoController(RebalanceoService service) {
        this.service = service;
    }

    @GetMapping("/sugerencia")
    public SugerenciaRebalanceoDTO sugerir(
            @RequestParam(name = "idEstacionDestino", required = false) String idEstacionDestino,
            @RequestParam(name = "idTipoVehiculo", required = false) String idTipoVehiculo,
            @RequestParam(name = "cantidad", required = false) String cantidad) {
        long destino;
        long tipo;
        int cantidadSolicitada;
        try {
            destino = Long.parseLong(idEstacionDestino);
            tipo = Long.parseLong(idTipoVehiculo);
            cantidadSolicitada = Integer.parseInt(cantidad);
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException(
                    "Los parámetros idEstacionDestino, idTipoVehiculo y cantidad son obligatorios y deben ser enteros positivos.",
                    ex);
        }
        return service.sugerir(destino, tipo, cantidadSolicitada);
    }

    // Tarea 4: Rebalancea la flota; el operador sale del JWT.
    @PostMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void rebalancear(@Valid @RequestBody RebalanceoRequestDTO solicitud,
                            @AuthenticationPrincipal Long idOperador) {
        service.rebalancear(solicitud, idOperador);
    }

    @PostMapping("/inteligente")
    @ResponseStatus(HttpStatus.CREATED)
    public RebalanceoInteligenteResponseDTO rebalancearInteligente(
            @Valid @RequestBody RebalanceoInteligenteRequestDTO solicitud,
            @AuthenticationPrincipal Long idOperador) {
        return service.rebalancearInteligente(solicitud, idOperador);
    }
}
