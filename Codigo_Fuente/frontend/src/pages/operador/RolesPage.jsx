import { useMemo } from 'react';
import { Box } from '@mui/material';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import PersonIcon from '@mui/icons-material/Person';
import BadgeIcon from '@mui/icons-material/Badge';
import EntityCrudPage from '../../components/common/EntityCrudPage';
import rolService from '../../services/rolService';
import { getErrorMessage } from '../../http-common';

const ROLES_PERMITIDOS = ['Operador', 'Usuario'];

function RolConIcono({ nombre }) {
  const icono =
    nombre === 'Operador' ? (
      <AdminPanelSettingsIcon fontSize="small" color="primary" />
    ) : nombre === 'Usuario' ? (
      <PersonIcon fontSize="small" color="secondary" />
    ) : (
      <BadgeIcon fontSize="small" color="action" />
    );

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 600 }}>
      {icono}
      <span>{nombre}</span>
    </Box>
  );
}

export default function RolesPage() {
  const service = useMemo(() => {
    const envolverError = (err, accion) => {
      if (err?.response?.status !== 409) return err;
      const mensaje = getErrorMessage(err);

      let detalle = mensaje;
      if (/unique|duplicate/i.test(mensaje)) {
        detalle =
          'No se puede guardar: ese rol ya está registrado en la base de datos.';
      } else if (/foreign key/i.test(mensaje) && accion === 'remove') {
        detalle =
          'No se puede eliminar este rol porque tiene usuarios asignados en la base de datos.';
      }

      return {
        ...err,
        response: { ...err.response, data: { mensaje: detalle } },
      };
    };

    return {
      getAll: () => rolService.getAll(),
      create: (data) =>
        rolService.create(data).catch((err) => {
          throw envolverError(err, 'create');
        }),
      update: (id, data) =>
        rolService.update(id, data).catch((err) => {
          throw envolverError(err, 'update');
        }),
      remove: (id) =>
        rolService.remove(id).catch((err) => {
          throw envolverError(err, 'remove');
        }),
    };
  }, []);
  
  const columns = [
  {
    field: 'nombreRol',
    label: 'Rol',
    render: (item) => <RolConIcono nombre={item.nombreRol} />,
  },
  {
    field: 'idRol',
    label: 'ID',
  },
];
  const fields = [
    {
      name: 'nombreRol',
      label: 'Nombre del rol',
      type: 'text',
      required: true,
      helperText:
        'Valores admitidos por restricción CHECK en BD: "Operador" o "Usuario".',
    },
  ];

  const initialValues = {
    nombreRol: '',
  };

  const toForm = (item) => ({
    nombreRol: item.nombreRol ?? '',
  });

  const toPayload = (form) => ({
    nombreRol: form.nombreRol.trim(),
  });

  const validate = (form,editando) => {
    const nombre = form.nombreRol?.trim() ?? '';
    if (!nombre) {
      return 'Ingresa el nombre del rol.';
    }
    if (!ROLES_PERMITIDOS.includes(nombre)) {
      return `No se puede ${editando ? 'guardar' : 'agregar'} el rol "${nombre}" por restricción CHECK de la base de datos, solo se admiten "Operador" o "Usuario".`;
    }
    return '';
  };

  return (
    <EntityCrudPage
      title="Roles"
      description='Catálogo de roles admitidos por la BD ("Operador", "Usuario").'
      entityName="Rol"
      createLabel="Nuevo rol"
      service={service}
      idField="idRol"
      columns={columns}
      fields={fields}
      initialValues={initialValues}
      toForm={toForm}
      toPayload={toPayload}
      validate={validate}
      getLabel={(item) => item?.nombreRol ?? `#${item?.idRol ?? ''}`}
    />
  );
}