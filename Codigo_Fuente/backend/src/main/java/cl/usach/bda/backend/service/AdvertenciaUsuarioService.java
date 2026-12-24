package cl.usach.bda.backend.service;

import cl.usach.bda.backend.dto.AdvertenciaUsuarioDTO;
import cl.usach.bda.backend.repository.AdvertenciaUsuarioRepository;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class AdvertenciaUsuarioService {
  
    private final AdvertenciaUsuarioRepository repository;

    public AdvertenciaUsuarioService(AdvertenciaUsuarioRepository repository) {
        this.repository = repository;
    }

    public List<AdvertenciaUsuarioDTO> misAdvertencias(Long idUsuario) {
        if (idUsuario == null || idUsuario <= 0) {
            throw new IllegalArgumentException("El identificador de usuario debe ser un entero positivo.");
        }
        return repository.listarPorUsuario(idUsuario);
    }

    public List<AdvertenciaUsuarioDTO> listarTodas(Long idUsuario) {
        if (idUsuario != null && idUsuario <= 0) {
            throw new IllegalArgumentException("El identificador de usuario debe ser un entero positivo.");
        }
        return repository.listarTodas(idUsuario);
    }

    public List<AdvertenciaUsuarioDTO> listarPorViaje(Long idViaje) {
        return repository.listarPorViaje(idViaje);
    }
}
