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

public class ZonaOperacionEntity {
    private Long idZona;
    private String nombreZona;
    private String descripcion;
    private JsonNode poligonoGeoJson;
    private Boolean activa;
}
