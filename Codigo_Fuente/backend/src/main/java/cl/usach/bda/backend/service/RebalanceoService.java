package cl.usach.bda.backend.service;

import cl.usach.bda.backend.dto.RebalanceoRequestDTO;
import cl.usach.bda.backend.exception.RebalanceoNegocioException;
import cl.usach.bda.backend.repository.RebalanceoRepository;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;

import java.sql.SQLException;
import java.util.List;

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

    // Tarea 4: Ejecuta el rebalanceo y traduce los rechazos del procedimiento a errores de negocio.
    public void rebalancear(RebalanceoRequestDTO solicitud, Long idOperador) {
        try {
            repository.rebalancear(solicitud, idOperador);
        } catch (DataAccessException exception) {
            for (Throwable cause = exception.getCause(); cause != null; cause = cause.getCause()) {
                if (cause instanceof SQLException sql && "P0001".equals(sql.getSQLState())
                        && sql.getMessage() != null) {
                    String mensaje = mensajePrincipal(sql.getMessage());
                    if (RECHAZOS.stream().anyMatch(mensaje::startsWith) || mensaje.startsWith("Error: ")) {
                        String limpio = mensaje.startsWith("Error: ")
                                ? mensaje.substring("Error: ".length())
                                : mensaje;
                        throw new RebalanceoNegocioException(limpio, exception);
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
}
