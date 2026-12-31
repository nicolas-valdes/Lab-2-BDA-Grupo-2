package cl.usach.bda.backend.entities;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import tools.jackson.databind.JsonNode;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ZonaVelocidadReducidaEntity {
    private Long idZonaVelocidad;
    private String nombreZona;
    private String tipoZona;
    private Integer velocidadMaximaKmh;
    private JsonNode poligonoGeoJson;
    private Boolean activa;
}
