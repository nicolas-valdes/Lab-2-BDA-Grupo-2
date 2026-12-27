package cl.usach.bda.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;

public record SectorCiudadRequestDTO(
        @NotBlank @Pattern(regexp = "[^\\x00]{1,100}")
        @JsonDeserialize(using = Texto.class) String nombreSector,
        @NotBlank @Pattern(regexp = "[^\\x00]{1,80}")
        @JsonDeserialize(using = Texto.class) String comuna,
        @NotNull JsonNode poligonoGeoJson
) {
    public static class Texto extends ValueDeserializer<String> {
        @Override
        public String deserialize(JsonParser parser, DeserializationContext context) {
            if (!parser.hasToken(JsonToken.VALUE_STRING)) {
                return context.reportInputMismatch(String.class, "Se requiere un texto.");
            }
            return parser.getString();
        }
    }
}
