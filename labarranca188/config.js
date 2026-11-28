// Configuración pública de LaBarranca188 (la clave publicable es segura en el navegador:
// la privacidad la garantizan las políticas RLS de la base de datos).
export const SUPABASE_URL = 'https://jlbrcgdfsqlvssgbrxzr.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_9PIy_pfQBptG9cS4mNrd1Q_R9SLRO4H';
export const DOMINIO_USUARIOS = 'labarranca188.xzenstudio.com';

export const USUARIOS = [
  { usuario: 'ivantzin', nombre: 'Ivantzin', pareja: 'A' },
  { usuario: 'fryda', nombre: 'Fryda', pareja: 'A' },
  { usuario: 'xime', nombre: 'Xime', pareja: 'B' },
  { usuario: 'carlos', nombre: 'Carlos', pareja: 'B' },
];

export const CATEGORIAS = {
  gasto: ['Súper', 'Comida', 'Restaurantes', 'Casa', 'Servicios', 'Transporte', 'Salud',
    'Educación', 'Ropa', 'Ocio', 'Viajes', 'Mascotas', 'Regalos', 'Otros'],
  ingreso: ['Sueldo', 'Negocio', 'Freelance', 'Reembolso', 'Inversiones', 'Regalo', 'Otros'],
};

export const CLASES_CUENTA = {
  efectivo: 'Efectivo', banco: 'Banco', tarjeta: 'Tarjeta', ahorro: 'Ahorro', otra: 'Otra',
};
