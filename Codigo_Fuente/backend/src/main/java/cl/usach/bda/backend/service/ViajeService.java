package cl.usach.bda.backend.service;

import cl.usach.bda.backend.dto.ResumenMensualDTO;
import cl.usach.bda.backend.dto.ViajeHistorialDTO;
import cl.usach.bda.backend.entities.ViajeEntity;
import cl.usach.bda.backend.exception.FinalizarViajeNegocioException;
import cl.usach.bda.backend.exception.IniciarViajeNegocioException;
import cl.usach.bda.backend.repository.ViajeRepository;
import cl.usach.bda.backend.dto.FinalizarViajeResponseDTO;
import tools.jackson.databind.JsonNode;
import org.springframework.dao.DataAccessException;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.sql.SQLException;
import java.time.YearMonth;
import java.util.List;
import java.util.NoSuchElementException;

@Service
public class ViajeService {

    private final ViajeRepository repository;
    private final AdvertenciaUsuarioService advertenciaService;

    private static final List<String> RECHAZOS_INICIO = List.of(
            "No puede iniciar el viaje", "Nivel de batería insuficiente",
            "El usuario ya tiene un viaje en curso", "Error: El usuario ",
            "Error: El vehículo ", "Error: No hay una tarifa activa");

    private static NoSuchElementException viajeNoEncontrado() {
        return new NoSuchElementException("Viaje no encontrado.");
    }

    public ViajeService(ViajeRepository repository, AdvertenciaUsuarioService advertenciaService) {
        this.repository = repository;
        this.advertenciaService = advertenciaService;
    }

    // Tarea 3: Finaliza un viaje: comprueba que sea del usuario y llama a finalizar_viaje con la trayectoria GPS.
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public FinalizarViajeResponseDTO finalizar(Long idViaje, Long idEstacionDestino,
                                               JsonNode trayectoriaGeoJson, Long idUsuario) {
        if (idUsuario == null || idUsuario <= 0) {
            throw new AuthenticationCredentialsNotFoundException("Se requiere un usuario autenticado.");
        }
        if (idViaje == null || idViaje <= 0 || idEstacionDestino == null || idEstacionDestino <= 0) {
            throw new IllegalArgumentException("Los identificadores deben ser enteros positivos.");
        }
        String trayectoria = null;
        if (trayectoriaGeoJson != null && !trayectoriaGeoJson.isNull()) {
            if (!trayectoriaGeoJson.isObject()) {
                throw new IllegalArgumentException("La trayectoria debe ser un objeto GeoJSON.");
            }
            trayectoria = trayectoriaGeoJson.toString();
        }
        try {
            // Bloquea la estación y luego el viaje, como finalizar_viaje, para evitar interbloqueos.
            if (!repository.bloquearEstacion(idEstacionDestino)) {
                throw new FinalizarViajeNegocioException();
            }
            Long propietario = repository.bloquearYObtenerPropietario(idViaje)
                    .orElseThrow(ViajeService::viajeNoEncontrado);
            if (!idUsuario.equals(propietario)) {
                throw viajeNoEncontrado();
            }
            repository.finalizar(idViaje, idEstacionDestino, trayectoria);
        } catch (DataAccessException exception) {
            for (Throwable cause = exception.getCause(); cause != null; cause = cause.getCause()) {
                if (cause instanceof SQLException sql && "P0001".equals(sql.getSQLState())
                        && sql.getMessage() != null) {
                    String mensaje = mensajePrincipal(sql.getMessage());
                    if (!mensaje.isBlank()) {
                        String limpio = mensaje.startsWith("Error: ")
                                ? mensaje.substring("Error: ".length())
                                : mensaje;
                        throw new FinalizarViajeNegocioException(limpio, exception);
                    }
                }
            }
            throw exception;
        }
        FinalizarViajeResponseDTO resumen = repository.obtenerResumenCierre(idViaje)
                .orElseThrow(ViajeService::viajeNoEncontrado);
        return new FinalizarViajeResponseDTO(
                resumen.idViaje(),
                resumen.minutosViaje(),
                resumen.distanciaMetros(),
                resumen.costo(),
                advertenciaService.listarPorViaje(idViaje));
    }

    public String obtenerTrayectoria(Long idViaje, Long idUsuario, boolean esOperador) {
        if (idViaje == null || idViaje <= 0) {
            throw new IllegalArgumentException("El identificador del viaje debe ser un entero positivo.");
        }
        Long propietario = repository.obtenerPropietario(idViaje)
                .orElseThrow(ViajeService::viajeNoEncontrado);
        if (!esOperador && !propietario.equals(idUsuario)) {
            throw viajeNoEncontrado();
        }
        return repository.obtenerTrayectoriaGeoJson(idViaje)
                .orElseThrow(ViajeService::viajeNoEncontrado);
    }

    @Transactional
    public ViajeEntity guardarViaje(ViajeEntity viaje) {
        return repository.save(viaje);
    }

    public List<ViajeEntity> listarViajes() {
        return repository.findAll();
    }

    public ViajeEntity obtenerViajePorId(Long idViaje) {
        return repository.findById(idViaje)
                .orElseThrow(() -> new NoSuchElementException("Viaje con ID " + idViaje + " no encontrado."));
    }

    @Transactional
    public ViajeEntity actualizarViaje(Long idViaje, ViajeEntity viaje) {
        boolean actualizado = repository.update(idViaje, viaje);
        if (!actualizado) {
            throw new NoSuchElementException("Viaje con ID " + idViaje + " no encontrado para actualizar.");
        }
        return obtenerViajePorId(idViaje);
    }

    @Transactional
    public void eliminarViaje(Long idViaje) {
        boolean eliminado = repository.deleteById(idViaje);
        if (!eliminado) {
            throw new NoSuchElementException("Viaje con ID " + idViaje + " no encontrado para eliminar.");
        }
    }

    // Tarea 10: Valida el período y consulta el resumen mensual calculado en la BD.
    public ResumenMensualDTO resumenMensual(Long idUsuario, Integer anio, Integer mes) {
        if (idUsuario == null || idUsuario <= 0) {
            throw new IllegalArgumentException("El identificador de usuario debe ser un entero positivo.");
        }
        YearMonth actual = YearMonth.now();
        int anioConsulta = anio != null ? anio : actual.getYear();
        int mesConsulta = mes != null ? mes : actual.getMonthValue();
        if (mesConsulta < 1 || mesConsulta > 12) {
            throw new IllegalArgumentException("El mes debe estar entre 1 y 12.");
        }
        if (anioConsulta < 2000 || anioConsulta > 2100) {
            throw new IllegalArgumentException("El año debe estar entre 2000 y 2100.");
        }
        return repository.obtenerResumenMensual(idUsuario, anioConsulta, mesConsulta);
    }

    // Tarea 2: Inicia un viaje con fn_iniciar_viaje y traduce los rechazos de la BD a errores de negocio.
    public Long iniciar(Long idVehiculo, Long idUsuario) {
        if (idUsuario == null || idUsuario <= 0) {
            throw new AuthenticationCredentialsNotFoundException("Se requiere un usuario autenticado.");
        }
        if (idVehiculo == null || idVehiculo <= 0) {
            throw new IllegalArgumentException("El identificador del vehículo debe ser un entero positivo.");
        }
        try {
            return repository.iniciar(idUsuario, idVehiculo);
        } catch (DataAccessException exception) {
            for (Throwable cause = exception.getCause(); cause != null; cause = cause.getCause()) {
                if (cause instanceof SQLException sql && "P0001".equals(sql.getSQLState())
                        && sql.getMessage() != null) {
                    String mensaje = mensajePrincipal(sql.getMessage());
                    if (RECHAZOS_INICIO.stream().anyMatch(mensaje::startsWith)) {
                        throw new IniciarViajeNegocioException(
                                mensaje.startsWith("Error: ") ? mensaje.substring("Error: ".length()) : mensaje,
                                exception);
                    }
                }
            }
            throw exception;
        }
    }

    private static String mensajePrincipal(String mensajeSql) {
        String primera = mensajeSql.lines().findFirst().orElse("");
        return primera.startsWith("ERROR: ") ? primera.substring("ERROR: ".length()) : primera;
    }

    public List<ViajeHistorialDTO> historial(Long idUsuario, Integer limite) {
        if (idUsuario == null || idUsuario <= 0) {
            throw new IllegalArgumentException("El identificador de usuario debe ser un entero positivo.");
        }
        int tope = limite != null ? limite : 50;
        if (tope < 1 || tope > 200) {
            throw new IllegalArgumentException("El límite debe estar entre 1 y 200.");
        }
        return repository.listarPorUsuario(idUsuario, tope);
    }
}
