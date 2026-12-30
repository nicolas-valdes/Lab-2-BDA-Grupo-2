package cl.usach.bda.backend.controller;

import cl.usach.bda.backend.dto.MapaCapasDTO;
import cl.usach.bda.backend.service.EstacionService;
import cl.usach.bda.backend.service.ZonaOperacionService;
import cl.usach.bda.backend.service.ZonaVelocidadReducidaService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController                                                          
@RequestMapping("/api/mapa")                                             
public class MapaController {                                                                                                                 
    private final EstacionService estacionService;                       
    private final ZonaOperacionService zonaOperacionService;             
    private final ZonaVelocidadReducidaService                           
    zonaVelocidadReducidaService;                                        
                                                                             
    public MapaController(                                               
        EstacionService estacionService,                             
        ZonaOperacionService zonaOperacionService,                   
        ZonaVelocidadReducidaService zonaVelocidadReducidaService) { 
            this.estacionService = estacionService;                          
            this.zonaOperacionService = zonaOperacionService;                
            this.zonaVelocidadReducidaService = zonaVelocidadReducidaService;
        }                                                                    
                                                                             
        @GetMapping("/capas")                                                
        public MapaCapasDTO obtenerCapas() {                                 
            return new MapaCapasDTO(                                         
                    estacionService.obtenerEstacionesGeoJson(),              
                    zonaOperacionService.listar(),                           
                    zonaVelocidadReducidaService.listar()                    
            );                                                               
        }                                                                    
    }