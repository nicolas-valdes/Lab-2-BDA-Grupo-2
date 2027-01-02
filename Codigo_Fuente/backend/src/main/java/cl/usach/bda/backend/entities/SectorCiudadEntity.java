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
public class SectorCiudadEntity {
    private Long idSector;
    private String nombreSector;
    private String comuna;
    private JsonNode poligono;
}
