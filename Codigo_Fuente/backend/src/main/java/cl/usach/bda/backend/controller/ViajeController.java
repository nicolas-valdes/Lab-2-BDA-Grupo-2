package cl.usach.bda.backend.controller;

import cl.usach.bda.backend.dto.FinalizarViajeRequestDTO;
import cl.usach.bda.backend.dto.IniciarViajeRequestDTO;
import cl.usach.bda.backend.dto.IniciarViajeResponseDTO;
import cl.usach.bda.backend.dto.ResumenMensualDTO;
import cl.usach.bda.backend.dto.ViajeHistorialDTO;
import cl.usach.bda.backend.entities.ViajeEntity;
import cl.usach.bda.backend.service.ViajeService;
import cl.usach.bda.backend.dto.FinalizarViajeResponseDTO;
import jakarta.validation.Valid;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/viajes")
public class ViajeController {
    private final ViajeService service;

    public ViajeController(ViajeService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<List<ViajeEntity>> listarViajes() {
        return ResponseEntity.ok(service.listarViajes());
    }

    @GetMapping("/{id}")
    public ResponseEntity<ViajeEntity> obtenerPorId(@PathVariable("id") Long id) {
        return ResponseEntity.ok(service.obtenerViajePorId(id));
    }

    @PostMapping("/administracion")
    public ResponseEntity<ViajeEntity> crear(
            @RequestBody ViajeEntity viaje) {

        ViajeEntity creado = service.guardarViaje(viaje);
        return ResponseEntity.status(HttpStatus.CREATED).body(creado);
    }

    @PutMapping("/{id}")
    public ResponseEntity<ViajeEntity> actualizar(
            @PathVariable("id") Long id,
            @RequestBody ViajeEntity viaje) {
        return ResponseEntity.ok(service.actualizarViaje(id, viaje));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable("id") Long id) {
        service.eliminarViaje(id);
        return ResponseEntity.noContent().build();
    }

    // Tarea 3: Finaliza un viaje propio y devuelve el resumen con distancia real y advertencias.
    @PostMapping("/{idViaje}/finalizar")
    public FinalizarViajeResponseDTO finalizar(@PathVariable("idViaje") Long idViaje,
                                               @Valid @RequestBody FinalizarViajeRequestDTO solicitud,
                                               @AuthenticationPrincipal Long idUsuario) {
        return service.finalizar(idViaje, solicitud.idEstacionDestino(),
                solicitud.trayectoriaGeoJson(), idUsuario);
    }

    @GetMapping(value = "/{idViaje}/trayectoria", produces = MediaType.APPLICATION_JSON_VALUE)
    public String trayectoria(@PathVariable("idViaje") Long idViaje,
                              Authentication authentication,
                              @AuthenticationPrincipal Long idUsuario) {
        boolean esOperador = authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_Operador".equals(a.getAuthority()));
        return service.obtenerTrayectoria(idViaje, idUsuario, esOperador);
    }

    // Tarea 10: Resumen mensual del usuario autenticado.
    @GetMapping("/resumen-mensual")
    public ResumenMensualDTO resumenMensual(@RequestParam(name = "anio", required = false) Integer anio,
                                            @RequestParam(name = "mes", required = false) Integer mes,
                                            @AuthenticationPrincipal Long idUsuario) {
        return service.resumenMensual(idUsuario, anio, mes);
    }

    // Tarea 2: Inicia un viaje del usuario autenticado en el vehículo indicado.
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public IniciarViajeResponseDTO iniciar(@Valid @RequestBody IniciarViajeRequestDTO solicitud,
                                           @AuthenticationPrincipal Long idUsuario) {
        return new IniciarViajeResponseDTO(service.iniciar(solicitud.idVehiculo(), idUsuario));
    }

    // Tarea 2: Historial de viajes del usuario autenticado.
    @GetMapping("/mis-viajes")
    public List<ViajeHistorialDTO> misViajes(@RequestParam(name = "limite", required = false) Integer limite,
                                             @AuthenticationPrincipal Long idUsuario) {
        return service.historial(idUsuario, limite);
    }
}
