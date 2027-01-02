package cl.usach.bda.backend.entities;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrdenRebalanceoEntity {

    private Long idOrden;
    private Long idEstacionOrigen;
    private Long idEstacionDestino;
    private Long idOperador;
    private Integer cantidadVehiculos;
    private LocalDateTime fechaOrden;
    private String estadoOrden;
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    private BigDecimal distanciaTrasladoMetros;
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    private Boolean esInteligente;
}
