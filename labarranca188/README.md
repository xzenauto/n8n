# LaBarranca188 · cuentas familiares

App web para llevar ingresos, gastos y cuentas de la familia, en tonos crema y marrón.

## Usuarios y privacidad

| Pareja | Usuarios          |
|--------|-------------------|
| A      | Ivantzin, Fryda   |
| B      | Xime, Carlos      |

- Cada persona entra eligiendo su nombre y su **PIN de 6 dígitos** (lo puede cambiar con «Cambiar PIN»).
- Cada persona tiene **sus cuentas** y cada pareja una **cuenta conjunta**.
- Cada movimiento es **compartido** (lo ve también la pareja) o **🔒 privado** (solo quien lo registró).
- Una cuenta individual puede ser **«Solo yo»**: la pareja no ve ni la cuenta ni sus movimientos.
- En la cuenta conjunta todo es visible para los dos.
- **La pareja A nunca ve nada de la pareja B**, y al revés.

La privacidad la aplica la base de datos (Row Level Security en Supabase), no el navegador:
aunque alguien manipule la página, el servidor no le entrega datos ajenos.

## Pantallas

Pestañas **Yo / mi pareja / Conjunta**, selector de mes y, para cada vista:

- Ingresos, gastos, balance del mes y saldo de las cuentas.
- Gráfica de barras **ingresos vs gastos** de los últimos 6 meses.
- Barras de **gastos por categoría** del mes.
- Barras de **saldo por cuenta**.
- Lista de movimientos del mes (editar/borrar solo los propios).

## Tecnología

- HTML + CSS + JavaScript sin paso de compilación.
- Supabase (proyecto «Apps Xzen», tablas `lb188_*`) para el login y los datos. Esquema en `supabase/schema.sql`.
- Chart.js 4.4.1 y supabase-js 2.45.4 incluidos en `vendor/` (no dependen de un CDN).

## Publicarla

Es una carpeta estática: sube `labarranca188/` a cualquier hosting estático.

- **Netlify**: «Add new site → Deploy manually» y arrastra la carpeta `labarranca188`.
- **Vercel**: importa el repo y pon `labarranca188` como *Root Directory* (sin build command).

Para probarla en local:

```bash
cd labarranca188 && python3 -m http.server 8188
```

y abre http://localhost:8188.
