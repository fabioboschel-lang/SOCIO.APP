# Pruebas locales de Vendedores

La suite integrada carga el código de los tres sitios y los cuatro manejadores de pagos desde disco. Usa el SDK de Supabase instalado por npm, Chromium y una base PostgreSQL de pruebas. Se necesitan las carpetas hermanas `SOCIO.APP/`, `eventos/` y `vendedores/` con sus cambios de desarrollo.

## Preparación

Se verificó con Node.js 24, PostgreSQL 17.6 y Chromium. El adaptador de Edge usa `node:module.registerHooks` y carga TypeScript directamente. Para instalar las dependencias, desde la raíz de SOCIO.APP ejecutá lo siguiente.

```sh
npm ci --prefix "pruebas automatizadas"
export CHROMIUM=/usr/bin/chromium
```

Si no tenés Chromium instalado, omití la variable `CHROMIUM` y ejecutá `(cd "pruebas automatizadas" && npx playwright install chromium)`.

Usá exclusivamente una instancia PostgreSQL local de pruebas. Debe admitir la extensión `pgcrypto` y la creación de los roles `anon`, `authenticated` y `service_role`. Los ejemplos suponen un servidor local en el puerto 5432 y una base nueva. Podés reemplazar `PGHOST` por el directorio del socket Unix y adaptar `PGPORT` y `PGUSER`.

```sh
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=browser
createdb "$PGDATABASE"
node supabase/tests/verificar.cjs --instalar
npm run test:local --prefix "pruebas automatizadas"
```

Una vez preparada la base con los datos sintéticos, repetí solo el último comando. Cada prueba integrada revierte sus operaciones en una transacción. El primer evento del conjunto de pruebas es para el día siguiente a la instalación. Si vence, usá una base local nueva.

Para ejecutar únicamente las tres pruebas que no requieren PostgreSQL, usá `npm run test:local --prefix "pruebas automatizadas" -- inicio.spec.js panel.spec.js`. El comando histórico `npm test` usa la configuración de la web publicada. La variante local incorpora ese mismo test de inicio con la red interceptada.

## Qué se verifica

- Inicio y Billetera, la navegación activa y el enfoque. Recuperación de errores de carga y de invitación sin duplicar el perfil, revocación, validaciones y protección de datos en analítica.
- Edición de ubicación y precios contra PostgreSQL con el rol del organizador. Rechazo de un precio menor que la comisión fija y posterior guardado válido.
- Alta de tres perfiles, asignación a dos eventos, vinculación por invitación y por código manual, dos establecimientos para una misma cuenta, estado sin eventos y asignaciones posteriores.
- Compra de tres entradas en cada checkout. Cálculo del 10 % de Passflow verificado por separado de las comisiones de vendedores. Regreso de Checkout Pro sin contabilizar un pago pendiente. Suspensión tras reservar, confirmaciones firmadas demoradas y duplicadas, validación única del QR por la función SQL del escáner, registro de pago externo, devolución, ajuste, contrapartida y desvinculación.
- Compras directas por los dos métodos, incluido un enlace válido para un evento distinto. En ambas se emiten entradas y no se atribuyen ventas al vendedor.
- Revisión en anchos de 320, 360, 390, 768 y 1280 píxeles para comprobar que la navegación está accesible y el documento no desborda.

## Alcance del entorno local

`integracion/red.js` intercepta todas las solicitudes del navegador, sirve los módulos desde los repositorios locales y simula OAuth con verificación del desafío PKCE. `integracion/postgres.js` limita la conexión a socket Unix o loopback y traduce las llamadas previstas a SQL parametrizado, con los roles de PostgREST y la identidad de la sesión de prueba. `integracion/pagos.js` ejecuta los manejadores TypeScript de las Edge Functions en Node. Simula las respuestas de Supabase Auth, PostgREST y Mercado Pago y firma las notificaciones con claves sintéticas.

La suite no necesita claves privadas, transacciones de dinero ni servicios remotos tras instalar las dependencias. Antes de habilitar la función, faltan comprobaciones en un proyecto de pruebas con el gateway y Auth de Supabase, los retornos de Google y las credenciales de sandbox de Mercado Pago, además del lector físico de QR.
