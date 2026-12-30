package cl.usach.bda.backend.controller;

import cl.usach.bda.backend.dto.AdvertenciaUsuarioDTO;
import cl.usach.bda.backend.service.AdvertenciaUsuarioService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/advertencias")
public class AdvertenciaUsuarioController {
  
    private final AdvertenciaUsuarioService service;

    public AdvertenciaUsuarioController(AdvertenciaUsuarioService service) {
        this.service = service;
    }

    @GetMapping("/mis-advertencias")
    public List<AdvertenciaUsuarioDTO> misAdvertencias(@AuthenticationPrincipal Long idUsuario) {
        return service.misAdvertencias(idUsuario);
    }

    @GetMapping
    public List<AdvertenciaUsuarioDTO> listar(
            @RequestParam(name = "idUsuario", required = false) Long idUsuario) {
        return service.listarTodas(idUsuario);
    }
}
