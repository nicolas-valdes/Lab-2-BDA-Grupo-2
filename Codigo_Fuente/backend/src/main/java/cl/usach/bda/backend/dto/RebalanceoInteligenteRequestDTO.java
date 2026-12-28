package cl.usach.bda.backend.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.annotation.JsonDeserialize;

public record RebalanceoInteligenteRequestDTO(
        @NotNull @Positive @JsonDeserialize(using = RebalanceoRequestDTO.EnteroLargo.class) Long idEstacionDestino,
        @NotNull @Positive @JsonDeserialize(using = RebalanceoRequestDTO.EnteroLargo.class) Long idTipoVehiculo,
        @NotNull @Positive @JsonDeserialize(using = RebalanceoRequestDTO.Entero.class) Integer cantidadVehiculos
) {
    @JsonAnySetter
    public void rechazarAtributoDesconocido(String atributo, JsonNode valor) {
        throw new IllegalArgumentException("Atributo no permitido en la solicitud: " + atributo);
    }
}
