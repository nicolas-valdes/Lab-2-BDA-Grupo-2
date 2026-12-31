import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Typography,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import AutoRenewIcon from '@mui/icons-material/Autorenew';
import MapaGeoespacial from '../../components/mapa/MapaGeoespacial';
import reporteService from '../../services/reporteService';
import mapaService from '../../services/mapaService';
import { formatearDistancia } from '../../utils/geo';
import { getErrorMessage } from '../../http-common';

const ESCALA_CALOR = [
  {
    nivel: 'Bajo',
    fillColor: '#ccfbf1',
    color: '#0f766e',
    chipColor: 'success',
  },
  {
    nivel: 'Medio',
    fillColor: '#fbbf24',
    color: '#d97706',
    chipColor: 'warning',
  },
  {
    nivel: 'Alto',
    fillColor: '#f97316',
    color: '#c2410c',
    chipColor: 'warning',
  },
  {
    nivel: 'Muy alto',
    fillColor: '#dc2626',
    color: '#991b1b',
    chipColor: 'error',
  },
];

function normalizarSector(feature, indice) {
  const props = feature?.properties ?? {};
  const idSector =
    props.idSector ?? props.id_sector ?? feature?.id ?? indice + 1;

  return {
    idSector,
    nombreSector:
      props.nombreSector ?? props.nombre_sector ?? `Sector #${idSector}`,
    comuna: props.comuna ?? '—',
    totalViajes: Number(props.totalViajes ?? props.total_viajes ?? 0),
    usuariosUnicos: Number(props.usuariosUnicos ?? props.usuarios_unicos ?? 0),
    distanciaCorredorMetros: Number(
      props.distanciaCorredorMetros ?? props.distancia_corredor_metros ?? 0
    ),
    estacionesActualesSector: Number(
      props.estacionesActualesSector ?? props.estaciones_actuales_sector ?? 0
    ),
    indicePrioridad: Number(
      props.indicePrioridad ?? props.indice_prioridad ?? 0
    ),
  };
}

function obtenerNivelCalor(valor, maximo) {
  if (!Number.isFinite(valor) || valor <= 0 || !Number.isFinite(maximo) || maximo <= 0) {
    return ESCALA_CALOR[0];
  }

  const proporcion = valor / maximo;
  if (proporcion >= 0.75) return ESCALA_CALOR[3];
  if (proporcion >= 0.5) return ESCALA_CALOR[2];
  if (proporcion >= 0.25) return ESCALA_CALOR[1];
  return ESCALA_CALOR[0];
}

export default function CorredoresPage() {
  const [corredoresGeoJson, setCorredoresGeoJson] = useState(null);
  const [capasBase, setCapasBase] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState('');
  const [exito, setExito] = useState('');

  const [pagina, setPagina] = useState(0);
  const [filasPorPagina, setFilasPorPagina] = useState(10);
  const montadoRef = useRef(true);

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  const cargar = useCallback(async (signal) => {
    setCargando(true);
    setError('');

    const [resCorredores, resCapas] = await Promise.allSettled([
      reporteService.getCorredoresMayorUso(),
      mapaService.getCapas(signal),
    ]);

    if (!montadoRef.current || signal?.aborted) {
      return false;
    }

    if (resCapas.status === 'fulfilled' && resCapas.value) {
      setCapasBase(resCapas.value);
    }

    let ok = false;

    if (resCorredores.status === 'fulfilled') {
      const data = resCorredores.value?.data ?? null;
      setCorredoresGeoJson(
        data && typeof data === 'object'
          ? data
          : { type: 'FeatureCollection', features: [] }
      );
      ok = true;
    } else {
      setCorredoresGeoJson(null);
      setError(getErrorMessage(resCorredores.reason));
    }

    setCargando(false);
    return ok;
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    cargar(controller.signal);
    return () => {
      controller.abort();
    };
  }, [cargar]);

  const sectoresOrdenados = useMemo(() => {
    const features = Array.isArray(corredoresGeoJson?.features)
      ? corredoresGeoJson.features
      : [];

    return features
      .map(normalizarSector)
      .sort((a, b) => {
        if (b.indicePrioridad !== a.indicePrioridad) {
          return b.indicePrioridad - a.indicePrioridad;
        }
        return b.totalViajes - a.totalViajes;
      });
  }, [corredoresGeoJson]);

  const sectoresPaginados = useMemo(() => {
    const inicio = pagina * filasPorPagina;
    return sectoresOrdenados.slice(inicio, inicio + filasPorPagina);
  }, [sectoresOrdenados, pagina, filasPorPagina]);

  const metricas = useMemo(() => {
    if (sectoresOrdenados.length === 0) {
      return {
        masCongestionado: null,
        totalViajes: 0,
        distanciaAcumulada: 0,
        mayorPrioridad: null,
        maxPrioridad: 0,
        maxViajes: 0,
      };
    }

    let masCongestionado = sectoresOrdenados[0];
    let mayorPrioridad = sectoresOrdenados[0];
    let totalViajes = 0;
    let distanciaAcumulada = 0;

    sectoresOrdenados.forEach((sector) => {
      totalViajes += sector.totalViajes;
      distanciaAcumulada += sector.distanciaCorredorMetros;
      if (sector.totalViajes > masCongestionado.totalViajes) {
        masCongestionado = sector;
      }
      if (sector.indicePrioridad > mayorPrioridad.indicePrioridad) {
        mayorPrioridad = sector;
      }
    });

    return {
      masCongestionado,
      totalViajes,
      distanciaAcumulada,
      mayorPrioridad,
      maxPrioridad: mayorPrioridad.indicePrioridad,
      maxViajes: masCongestionado.totalViajes,
    };
  }, [sectoresOrdenados]);

  const estiloSector = useCallback(
    (feature) => {
      const props = feature?.properties ?? {};
      const prioridad = Number(
        props.indicePrioridad ?? props.indice_prioridad ?? 0
      );
      const viajes = Number(props.totalViajes ?? props.total_viajes ?? 0);
      const usaPrioridad = metricas.maxPrioridad > 0;
      const escala = obtenerNivelCalor(
        usaPrioridad ? prioridad : viajes,
        usaPrioridad ? metricas.maxPrioridad : metricas.maxViajes
      );

      return {
        color: escala.color,
        weight: 2,
        fillColor: escala.fillColor,
        fillOpacity: 0.55,
      };
    },
    [metricas.maxPrioridad, metricas.maxViajes]
  );

  const capasMapa = useMemo(
    () => ({
      corredores: corredoresGeoJson,
      estaciones: capasBase?.estaciones ?? null,
      areasOperacion: capasBase?.areasOperacion ?? null,
    }),
    [corredoresGeoJson, capasBase]
  );

  const refrescarVistaMaterializada = async () => {
    setRefrescando(true);
    setError('');
    setExito('');

    try {
      await reporteService.refrescarCorredoresMayorUso();
      const cargado = await cargar();
      if (!montadoRef.current) return;
      if (cargado) {
        setPagina(0);
        setExito('Vista materializada de corredores refrescada correctamente.');
      }
    } catch (err) {
      if (!montadoRef.current) return;
      setError(getErrorMessage(err));
    } finally {
      if (montadoRef.current) {
        setRefrescando(false);
      }
    }
  };

  const tarjetas = [
    {
      label: 'Sector más congestionado',
      valor: metricas.masCongestionado
        ? metricas.masCongestionado.nombreSector
        : '—',
      detalle: metricas.masCongestionado
        ? `${metricas.masCongestionado.totalViajes.toLocaleString('es-CL')} viajes`
        : '',
    },
    {
      label: 'Viajes en corredores',
      valor: metricas.totalViajes.toLocaleString('es-CL'),
      detalle: `${sectoresOrdenados.length} sectores analizados`,
    },
    {
      label: 'Distancia acumulada',
      valor: formatearDistancia(metricas.distanciaAcumulada),
      detalle: 'Recorrido total intersectado',
    },
    {
      label: 'Prioridad nueva estación',
      valor: metricas.mayorPrioridad
        ? metricas.mayorPrioridad.nombreSector
        : '—',
      detalle: metricas.mayorPrioridad
        ? `Índice ${metricas.mayorPrioridad.indicePrioridad.toFixed(2)}`
        : '',
    },
  ];

  return (
    <Box>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 2,
          mb: 2,
          flexWrap: 'wrap',
        }}
      >
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700 }}>
            Corredores de Mayor Uso
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Mapa de calor por sector urbano para planificar nuevas estaciones
            (vista materializada PostGIS).
          </Typography>
        </Box>

        <Stack direction="row" spacing={1.5} flexWrap="wrap">
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => {
              setExito('');
              cargar();
            }}
            disabled={cargando || refrescando}
          >
            Actualizar
          </Button>

          <Button
            variant="contained"
            startIcon={<AutoRenewIcon />}
            onClick={refrescarVistaMaterializada}
            disabled={cargando || refrescando}
          >
            {refrescando
              ? 'Refrescando vista…'
              : 'Refrescar Vista Materializada'}
          </Button>
        </Stack>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'repeat(1, minmax(0, 1fr))',
            sm: 'repeat(2, minmax(0, 1fr))',
            md: 'repeat(4, minmax(0, 1fr))',
          },
          gap: 2,
          mb: 3,
        }}
      >
        {tarjetas.map(({ label, valor, detalle }) => (
          <Paper key={label} variant="outlined" sx={{ p: 2 }}>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontWeight: 700, textTransform: 'uppercase' }}
            >
              {label}
            </Typography>
            <Typography variant="h6" sx={{ fontWeight: 700, mt: 0.5 }}>
              {valor}
            </Typography>
            {detalle && (
              <Typography variant="caption" color="text.secondary">
                {detalle}
              </Typography>
            )}
          </Paper>
        ))}
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {exito && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setExito('')}>
          {exito}
        </Alert>
      )}

      {cargando ? (
        <Box sx={{ py: 6, display: 'flex', justifyContent: 'center' }}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 2,
                mb: 2,
                flexWrap: 'wrap',
              }}
            >
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  Mapa de calor por sector
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Haz clic en un sector para ver viajes, usuarios únicos,
                  distancia, estaciones actuales e índice de prioridad.
                </Typography>
              </Box>

              <Stack
                direction="row"
                spacing={1.5}
                alignItems="center"
                flexWrap="wrap"
              >
                <Typography variant="caption" color="text.secondary">
                  Escala de prioridad:
                </Typography>
                {ESCALA_CALOR.map((item) => (
                  <Stack
                    key={item.nivel}
                    direction="row"
                    spacing={0.5}
                    alignItems="center"
                  >
                    <Box
                      sx={{
                        width: 14,
                        height: 14,
                        borderRadius: 0.5,
                        bgcolor: item.fillColor,
                        border: `2px solid ${item.color}`,
                      }}
                    />
                    <Typography variant="caption">{item.nivel}</Typography>
                  </Stack>
                ))}
              </Stack>
            </Box>

            <MapaGeoespacial
              altura={420}
              capasGeoJson={capasMapa}
              estiloSector={estiloSector}
            />
          </Paper>

          <Paper variant="outlined">
            <Box
              sx={{
                p: 2,
                borderBottom: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                Priorización de sectores para nuevas estaciones
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Ordenados de mayor a menor índice de prioridad.
              </Typography>
            </Box>

            <TableContainer>
              <Table sx={{ minWidth: 900 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Sector</TableCell>
                    <TableCell>Comuna</TableCell>
                    <TableCell align="right">Viajes</TableCell>
                    <TableCell align="right">Usuarios únicos</TableCell>
                    <TableCell align="right">Distancia corredor</TableCell>
                    <TableCell align="right">Estaciones actuales</TableCell>
                    <TableCell align="right">Índice prioridad</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sectoresPaginados.map((sector) => {
                    const escala = obtenerNivelCalor(
                      metricas.maxPrioridad > 0
                        ? sector.indicePrioridad
                        : sector.totalViajes,
                      metricas.maxPrioridad > 0
                        ? metricas.maxPrioridad
                        : metricas.maxViajes
                    );

                    return (
                      <TableRow key={sector.idSector} hover>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {sector.nombreSector}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            ID {sector.idSector}
                          </Typography>
                        </TableCell>
                        <TableCell>{sector.comuna}</TableCell>
                        <TableCell align="right">
                          {sector.totalViajes.toLocaleString('es-CL')}
                        </TableCell>
                        <TableCell align="right">
                          {sector.usuariosUnicos.toLocaleString('es-CL')}
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          {formatearDistancia(sector.distanciaCorredorMetros)}
                        </TableCell>
                        <TableCell align="right">
                          {sector.estacionesActualesSector}
                        </TableCell>
                        <TableCell align="right">
                          <Chip
                            size="small"
                            color={escala.chipColor}
                            variant="outlined"
                            label={`${sector.indicePrioridad.toFixed(2)} (${escala.nivel})`}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}

                  {sectoresOrdenados.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} align="center" sx={{ py: 5 }}>
                        <Typography color="text.secondary">
                          No hay datos de corredores disponibles todavía.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>

            <TablePagination
              component="div"
              count={sectoresOrdenados.length}
              page={pagina}
              onPageChange={(_, nuevaPagina) => setPagina(nuevaPagina)}
              rowsPerPage={filasPorPagina}
              onRowsPerPageChange={(event) => {
                setFilasPorPagina(parseInt(event.target.value, 10));
                setPagina(0);
              }}
              rowsPerPageOptions={[5, 10, 25, 50]}
              labelRowsPerPage="Filas por página"
              labelDisplayedRows={({ from, to, count }) =>
                `${from}-${to} de ${count}`
              }
            />
          </Paper>
        </>
      )}
    </Box>
  );
}
