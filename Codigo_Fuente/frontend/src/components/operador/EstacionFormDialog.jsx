import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  TextField,
  Typography,
} from '@mui/material';
import MapaGeoespacial from '../mapa/MapaGeoespacial';
import estacionService from '../../services/estacionService';
import { CENTRO_SANTIAGO } from '../../utils/geo';
import { getErrorMessage } from '../../http-common';

const VALORES_INICIALES = {
  nombreEstacion: '',
  direccion: '',
  latitud: '-33.450000',
  longitud: '-70.650000',
  capacidad: '10',
  estacionActiva: true,
};

export default function EstacionFormDialog({
  abierto,
  estacion,
  areasOperacion = null,
  onCerrar,
  onGuardado,
}) {
  const [form, setForm] = useState(VALORES_INICIALES);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!abierto) return;

    setForm({
      nombreEstacion: estacion?.nombre ?? '',
      direccion: estacion?.direccion ?? '',
      latitud:
        estacion?.latitud !== null && estacion?.latitud !== undefined
          ? Number(estacion.latitud).toFixed(6)
          : '-33.450000',
      longitud:
        estacion?.longitud !== null && estacion?.longitud !== undefined
          ? Number(estacion.longitud).toFixed(6)
          : '-70.650000',
      capacidad:
        estacion?.capacidad !== null && estacion?.capacidad !== undefined
          ? String(estacion.capacidad)
          : '10',
      estacionActiva: estacion?.activa ?? true,
    });
    setError('');
  }, [abierto, estacion]);

  const centroInicial = useMemo(() => {
    const lat = Number(estacion?.latitud);
    const lng = Number(estacion?.longitud);
    if (
      estacion?.latitud !== null &&
      estacion?.latitud !== undefined &&
      estacion?.longitud !== null &&
      estacion?.longitud !== undefined &&
      Number.isFinite(lat) &&
      Number.isFinite(lng)
    ) {
      return [lat, lng];
    }
    return CENTRO_SANTIAGO;
  }, [estacion]);

  const capasMapa = useMemo(
    () => (areasOperacion ? { areasOperacion } : {}),
    [areasOperacion],
  );

  const posicionMarcador = useMemo(() => {
    const lat = Number(form.latitud);
    const lng = Number(form.longitud);
    if (
      form.latitud === '' ||
      form.longitud === '' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng)
    ) {
      return null;
    }
    return [lat, lng];
  }, [form.latitud, form.longitud]);

  const cambiar = (event) => {
    const { name, value, type, checked } = event.target;

    setForm((actual) => ({
      ...actual,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const seleccionarEnMapa = ({ lat, lng }) => {
    setForm((actual) => ({
      ...actual,
      latitud: lat.toFixed(6),
      longitud: lng.toFixed(6),
    }));
  };

  const guardar = async () => {
    if (!form.nombreEstacion.trim()) {
      setError('El nombre de la estación es obligatorio.');
      return;
    }

    if (!form.direccion.trim()) {
      setError('La dirección es obligatoria.');
      return;
    }

    const latTexto = String(form.latitud ?? '').trim();
    const lngTexto = String(form.longitud ?? '').trim();
    const lat = Number(latTexto);
    const lng = Number(lngTexto);

    if (!latTexto || !Number.isFinite(lat) || lat < -90 || lat > 90) {
      setError('La latitud es obligatoria y debe estar entre -90 y 90.');
      return;
    }

    if (!lngTexto || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setError('La longitud es obligatoria y debe estar entre -180 y 180.');
      return;
    }

    if (!Number.isInteger(Number(form.capacidad)) || Number(form.capacidad) <= 0) {
      setError('La capacidad debe ser un entero mayor que cero.');
      return;
    }

    setGuardando(true);
    setError('');

    try {
      const payload = {
        nombreEstacion: form.nombreEstacion.trim(),
        direccion: form.direccion.trim(),
        latitud: Number(form.latitud),
        longitud: Number(form.longitud),
        capacidad: Number(form.capacidad),
        estacionActiva: Boolean(form.estacionActiva),
      };

      if (estacion) {
        await estacionService.update(estacion.id, payload);
      } else {
        await estacionService.create(payload);
      }

      onGuardado?.();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog
      open={abierto}
      onClose={guardando ? undefined : onCerrar}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle>
        {estacion ? 'Editar estación' : 'Nueva estación'}
      </DialogTitle>

      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <TextField
          fullWidth
          label="Nombre de la estación"
          name="nombreEstacion"
          value={form.nombreEstacion}
          onChange={cambiar}
          required
          sx={{ mt: 1 }}
        />

        <TextField
          fullWidth
          label="Dirección"
          name="direccion"
          value={form.direccion}
          onChange={cambiar}
          required
          sx={{ mt: 2 }}
        />

        <Box sx={{ mt: 2 }}>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mb: 1 }}
          >
            Haz clic en el mapa para elegir la ubicación dentro del área de
            operación (autocompleta latitud y longitud).
          </Typography>

          {abierto && (
            <MapaGeoespacial
              centro={centroInicial}
              zoom={14}
              altura={240}
              capasGeoJson={capasMapa}
              marcadorSeleccion={posicionMarcador}
              onClickMapa={seleccionarEnMapa}
            />
          )}
        </Box>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 2,
            mt: 2,
          }}
        >
          <TextField
            fullWidth
            type="number"
            label="Latitud"
            name="latitud"
            value={form.latitud}
            onChange={cambiar}
            slotProps={{ htmlInput: { step: 'any' } }}
          />

          <TextField
            fullWidth
            type="number"
            label="Longitud"
            name="longitud"
            value={form.longitud}
            onChange={cambiar}
            slotProps={{ htmlInput: { step: 'any' } }}
          />
        </Box>

        <TextField
          fullWidth
          type="number"
          label="Capacidad"
          name="capacidad"
          value={form.capacidad}
          onChange={cambiar}
          required
          slotProps={{ htmlInput: { min: 1, step: 1 } }}
          sx={{ mt: 2 }}
        />

        <FormControlLabel
          sx={{ mt: 2 }}
          control={
            <Checkbox
              name="estacionActiva"
              checked={Boolean(form.estacionActiva)}
              onChange={cambiar}
            />
          }
          label="Estación activa"
        />
      </DialogContent>

      <DialogActions>
        <Button onClick={onCerrar} disabled={guardando}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          onClick={guardar}
          disabled={guardando}
        >
          {guardando ? 'Guardando…' : 'Guardar'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}