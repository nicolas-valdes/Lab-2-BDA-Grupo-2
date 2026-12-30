import { useMemo } from 'react';
import { Box } from '@mui/material';
import PedalBikeIcon from '@mui/icons-material/PedalBike';
import ElectricScooterIcon from '@mui/icons-material/ElectricScooter';
import CategoryIcon from '@mui/icons-material/Category';
import EntityCrudPage from '../../components/common/EntityCrudPage';
import tipoVehiculoService from '../../services/tipoVehiculoService';
import { getErrorMessage } from '../../http-common';

const TIPOS_PERMITIDOS = ['Bicicleta', 'Scooter'];

function TipoConIcono({ nombre }) {
  const icono =
    nombre === 'Bicicleta' ? (
      <PedalBikeIcon fontSize="small" color="primary" />
    ) : nombre === 'Scooter' ? (
      <ElectricScooterIcon fontSize="small" color="secondary" />
    ) : (
      <CategoryIcon fontSize="small" color="action" />
    );

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 600 }}>
      {icono}
      <span>{nombre}</span>
    </Box>
  );
}

export default function TiposVehiculosPage() {
  const service = useMemo(() => {
    const envolverError = (err, accion) => {
      if (err?.response?.status !== 409) return err;
      const mensaje = getErrorMessage(err);

      let detalle = mensaje;
      if (/unique|duplicate/i.test(mensaje)) {
        detalle =
          'No se puede guardar: ese tipo de vehículo ya está registrado en la base de datos.';
      } else if (/foreign key/i.test(mensaje) && accion === 'remove') {
        detalle =
          'No se puede eliminar este tipo de vehículo porque tiene vehículos o tarifas asociadas.';
      }

      return {
        ...err,
        response: { ...err.response, data: { mensaje: detalle } },
      };
    };

    return {
      getAll: () => tipoVehiculoService.getAll(),
      create: (data) =>
        tipoVehiculoService.create(data).catch((err) => {
          throw envolverError(err, 'create');
        }),
      update: (id, data) =>
        tipoVehiculoService.update(id, data).catch((err) => {
          throw envolverError(err, 'update');
        }),
      remove: (id) =>
        tipoVehiculoService.remove(id).catch((err) => {
          throw envolverError(err, 'remove');
        }),
    };
  }, []);
  
  const columns = [
  {
    field: 'nombreTipoVehiculo',
    label: 'Tipo de vehículo',
    render: (item) => (
      <TipoConIcono nombre={item.nombreTipoVehiculo} />
    ),
  },
  {
    field: 'idTipoVehiculo',
    label: 'ID',
  },
];
  const fields = [
    {
      name: 'nombreTipoVehiculo',
      label: 'Nombre del tipo de vehículo',
      type: 'text',
      required: true,
      helperText:
        'Valores admitidos por restricción CHECK en BD: "Bicicleta" o "Scooter".',
    },
  ];

  const initialValues = {
    nombreTipoVehiculo: '',
  };

  const toForm = (item) => ({
    nombreTipoVehiculo: item.nombreTipoVehiculo ?? '',
  });

  const toPayload = (form) => ({
    nombreTipoVehiculo: form.nombreTipoVehiculo.trim(),
  });

  const validate = (form,editando) => {
    const nombre = form.nombreTipoVehiculo?.trim() ?? '';
    if (!nombre) {
      return 'Ingresa el nombre del tipo de vehículo.';
    }
    if (!TIPOS_PERMITIDOS.includes(nombre)) {
      return `No se puede ${editando ? 'guardar' : 'agregar'} el tipo "${nombre}": por restricción CHECK de la base de datos, solo se admiten "Bicicleta" o "Scooter".`;
    }
    return '';
  };

  return (  
    <EntityCrudPage
      title="Tipos de vehículo"
      description='Catálogo de tipos de vehículo admitidos por la BD ("Bicicleta", "Scooter").'
      entityName="Tipo de vehículo"
      createLabel="Nuevo tipo"
      service={service}
      idField="idTipoVehiculo"
      columns={columns}
      fields={fields}
      initialValues={initialValues}
      toForm={toForm}
      toPayload={toPayload}
      validate={validate}
      getLabel={(item) =>
        item?.nombreTipoVehiculo ?? `#${item?.idTipoVehiculo ?? ''}`
      }
    />
  );
}