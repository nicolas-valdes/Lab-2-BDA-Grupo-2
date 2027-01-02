package cl.usach.bda.backend.service;

import cl.usach.bda.backend.dto.RebalanceoInteligenteRequestDTO;
import cl.usach.bda.backend.dto.RebalanceoInteligenteResponseDTO;
import cl.usach.bda.backend.dto.RebalanceoRequestDTO;
import cl.usach.bda.backend.dto.SugerenciaRebalanceoDTO;
import cl.usach.bda.backend.exception.RebalanceoNegocioException;
import cl.usach.bda.backend.repository.RebalanceoRepository;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.sql.SQLException;
import java.util.List;
import java.util.NoSuchElementException;

@Service
public class RebalanceoService {
    private static final List<String> RECHAZOS = List.of(
            "La cantidad de vehículos debe ser mayor que cero.",
            "Debe indicar las estaciones de origen y destino.",
            "Las estaciones de origen y destino deben ser diferentes.",
            "La estación de origen ", "La estación de destino ", "El usuario ", "El tipo de vehículo ",
            "Debe indicar el tipo de vehículo");

    private final RebalanceoRepository repository;

    public RebalanceoService(RebalanceoRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public SugerenciaRebalanceoDTO sugerir(long idEstacionDestino, long idTipoVehiculo, int cantidad) {
        if (idEstacionDestino <= 0 || idTipoVehiculo <= 0 || cantidad <= 0) {
            throw new IllegalArgumentException("Los parámetros idEstacionDestino, idTipoVehiculo y cantidad deben ser positivos.");
        }

        RebalanceoRepository.ConsultaSugerencia consulta;
        try {
            consulta = repository.consultarSugerencia(idEstacionDestino, idTipoVehiculo, cantidad);
        } catch (DataAccessException ex) {
            if (ex.getMostSpecificCause() instanceof SQLException sql
                    && "P0001".equals(sql.getSQLState()) && sql.getMessage() != null) {
                throw new RebalanceoNegocioException(mensajePrincipal(sql.getMessage()), ex);
            }
            throw ex;
        }

        if (!consulta.destinoExiste()) {
            throw new NoSuchElementException("La estación de destino " + idEstacionDestino + " no existe.");
        }
        if (!consulta.tipoExiste()) {
            throw new NoSuchElementException("El tipo de vehículo " + idTipoVehiculo + " no existe.");
        }
        if (!consulta.destinoActivo()) {
            throw new RebalanceoNegocioException("La estación de destino " + idEstacionDestino + " está inactiva.", null);
        }
        if (consulta.cupoLibreDestino() < cantidad) {
            throw new RebalanceoNegocioException("La estación de destino %d tiene %d cupos libres; se solicitaron %d."
                    .formatted(idEstacionDestino, consulta.cupoLibreDestino(), cantidad), null);
        }
        if (consulta.sugerencia() == null) {
            throw new RebalanceoNegocioException(
                    "No existe otra estación activa con suficientes vehículos disponibles del tipo solicitado.", null);
        }
        return consulta.sugerencia();
    }

    // Tarea 4: Ejecuta el rebalanceo y traduce los rechazos del procedimiento a errores de negocio.
    public void rebalancear(RebalanceoRequestDTO solicitud, Long idOperador) {
        try {
            repository.rebalancear(solicitud, idOperador);
        } catch (DataAccessException exception) {
            for (Throwable cause = exception.getCause(); cause != null; cause = cause.getCause()) {
                if (cause instanceof SQLException sql && "P0001".equals(sql.getSQLState())
                        && sql.getMessage() != null) {
                    String mensajeSql = sql.getMessage();
                    String mensaje = primeraLineaSinPrefijoJdbc(mensajeSql);
                    if (RECHAZOS.stream().anyMatch(mensaje::startsWith) || mensaje.startsWith("Error: ")) {
                        throw new RebalanceoNegocioException(mensajePrincipal(mensajeSql), exception);
                    }
                }
            }
            throw exception;
        }
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RebalanceoInteligenteResponseDTO rebalancearInteligente(
            RebalanceoInteligenteRequestDTO solicitud, Long idOperador) {
        try {
            long idOrden = repository.ejecutarRebalanceoInteligente(solicitud, idOperador);
            return repository.obtenerOrdenInteligenteCreada(idOrden, solicitud, idOperador);
        } catch (DataAccessException ex) {
            if (ex.getMostSpecificCause() instanceof SQLException sql
                    && "P0001".equals(sql.getSQLState()) && sql.getMessage() != null) {
                throw new RebalanceoNegocioException(mensajePrincipal(sql.getMessage()), ex);
            }
            throw new IllegalStateException("Falló el rebalanceo inteligente o la recuperación de su orden.", ex);
        }
    }

    private static String mensajePrincipal(String mensajeSql) {
        String mensaje = primeraLineaSinPrefijoJdbc(mensajeSql);
        return mensaje.startsWith("Error: ") ? mensaje.substring("Error: ".length()) : mensaje;
    }

    private static String primeraLineaSinPrefijoJdbc(String mensajeSql) {
        String primera = mensajeSql.lines().findFirst().orElse("");
        return primera.startsWith("ERROR: ") ? primera.substring("ERROR: ".length()) : primera;
    }
}
