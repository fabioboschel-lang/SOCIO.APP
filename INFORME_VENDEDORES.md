# Vendedores de Passflow · Entrega de desarrollo

**Resultado** · El flujo completo funciona en las pruebas locales de los tres sitios. Se verificaron autenticación simulada con PKCE, invitación, asignación, venta directa y atribuida por ambos métodos, confirmación firmada, validación de QR, métricas, comisión, pago externo y reversión. La validación con proveedores reales de prueba y la publicación quedan pendientes. No se realizaron transacciones reales.

## Estado de los repositorios

| Repositorio | Rama de trabajo | Base verificada | Entrega |
|---|---|---|---|
| SOCIO.APP | desarrollo-de-promotores | `aec8079e01a4cdbd094df7ca7c0351d2d75d1764` | Panel, navegación, backend, pruebas e informe |
| eventos | desarrollo-de-promotores local desde main | `af55d4e1d485e0d82f94a0bd7dc29c1626b6e182` | Enlaces, sesión y ambos checkouts |
| vendedores | desarrollo-de-promotores local | Proyecto nuevo sin commit inicial | Portal completo listo para subir. El repositorio remoto no figuraba entre los accesibles |
| ValidarTickets | Prueba, solo lectura | `89a50ed37084753b5790663e0683e5e2d2581fc2` | Sin cambios |

Leí las 191 líneas de ESPECIFICACION_VENDEDORES.md. El commit de la especificación en SOCIO.APP tiene por padre `7abad4f8a194c279835f59bcb249610417c4390c`. Los cambios están en los árboles de trabajo locales. No se hizo commit, push, merge ni despliegue. No se modificaron Prueba, main, las autorizaciones de cobro, DNS, Pages, secretos ni datos de producción.

El ZIP incluye el código de los tres proyectos, los parches completos por repositorio, los resultados de pruebas y un manifiesto SHA-256. Los parches contienen también los archivos nuevos que un `git diff` ordinario omitiría. Para comprobar cada parche en una copia limpia de su base usar `git apply --check /ruta/al/parche.patch`. Para vendedores la base es un directorio vacío. No volver a aplicar los parches en los árboles que ya contienen los cambios.

## Implementación

- **Organizador** · `home.js`, `navigate.js`, `NAVIGATEUX/`, `VENDEDORES/`, `CSS/` e `index.html` mantienen la organización modular existente. Inicio incorpora el bloque por evento fuera del verificador. Se conservan los tres controles de gestión, los enlaces de venta y escáner y la Billetera. Hay alta sin evento ni correo, invitación, búsqueda, filtro de evento, historial, suspensión, desvinculación y pagos externos con correcciones. `GESTIONDESITIOS/tickets.js` informa si un precio entra en conflicto con una comisión fija.
- **Portal** · `vendedores/index.html`, `inicio.js`, `sesion.js`, `eventos.js`, `compartir.js` y `portal.css` implementan acceso Google, código manual o enlace, confirmación de identidad, cambio de cuenta, grupos por establecimiento, rendimiento y cierre de sesión. WELINK carecía de nombre comercial en Socios. El dueño puede elegirlo, con un identificador estable como valor inicial.
- **Checkout** · `eventos/router.js`, `eventoID.js`, `BDC/contextoVenta.js`, `BDC/pago.js`, `BDC/LOGICbdc.js` y `tarjeta.js` mantienen la ruta normal y admiten `#/evento/42?v=TOKEN`. Los dos métodos envían un UUID de intento y el JWT del comprador. La consulta de estado comprueba el dueño de la compra antes de devolver QR.
- **Datos** · Se cotejaron en solo lectura columnas, índices, permisos, políticas, migraciones y funciones de WELINK. Eventos.id es bigint y la propiedad corresponde a Eventos."ID usuario" UUID. Los compradores usan otro proyecto de Auth. Las RPC usan la identidad validada y el esquema privado `ventas`. Los permisos de escritura de eventos, entradas y apariencia quedan limitados al dueño. El catálogo conserva lectura pública. Las atribuciones y confirmaciones solo están disponibles para el servidor.
- **Pagos** · Se versionaron las cuatro Edge Functions en `supabase/functions/`. Checkout Pro ya tenía una reserva SQL y Checkout API usaba el UUID temporal de Tickets.Estado. Ambos usan ahora la reserva de `checkout_pro_orders` y la FK de Tickets, conservando las rutas de confirmación anteriores. El servidor calcula precios, capacidad, cantidades y comisión antes de llamar al proveedor. Comprueba firma, pago consultado a Mercado Pago, moneda, entorno, importe, receptor y referencia. La confirmación emite las entradas y registra los movimientos en una transacción. Se preservan el destinatario, las cuotas y el 10 % de Passflow por marketplace_fee o application_fee. Los vendedores no conectan Mercado Pago.
- **Analítica** · `analytics.js` y la migración de analítica comparten la lista permitida. La interfaz registra interacciones sin nombres ni credenciales. Los canjes y ventas provienen de los registros del servidor. Los totales de analítica son privados.

## Reglas elegidas y dónde ajustarlas

| Regla | Decisión |
|---|---|
| Invitación | En la migración de perfiles, `ventas.invitar` genera 128 bits aleatorios, guarda SHA-256 y vence a las 72 horas. La regeneración revoca el código previo. `ventas.vincular` permite 10 consultas o canjes por cuenta cada 15 minutos. La intención PKCE del portal dura 20 minutos en la pestaña. |
| Enlace de venta | Token aleatorio de 192 bits por asignación. Se activa al vincular y se rota al reasignar o cambiar de titular. El contexto dura 30 minutos por evento y pestaña, configurable en `eventos/BDC/contextoVenta.js`. Una visita sin parámetro conserva el contexto. Un parámetro explícito inválido lo descarta solo para ese evento. El reintento de una reserva ya creada conserva el acuerdo original. |
| Disponibilidad | Sin fecha futura, entradas disponibles y autorización del método elegido, el servidor rechaza la reserva. La reserva base dura 30 minutos. Un pago en proceso conocido conserva la plaza. Si el proveedor no notificara ningún estado hasta después del vencimiento de la preferencia, conciliar las aprobaciones tardías y la capacidad antes de liberar más cupos. |
| Comisiones | ARS sobre el subtotal de entradas antes de cargos. Sin acuerdo, porcentaje de 0 a 100 o importe fijo por unidad. Cada evento permite heredar, excluir o sustituir el acuerdo. Se usa NUMERIC y redondeo al centavo por orden en `ventas.reservar`. La comisión queda congelada al reservar y se devenga al confirmar. |
| Devoluciones | `ventas.confirmar` toma el reembolso acumulado del proveedor y revierte solo la diferencia. Prorratea la comisión redondeada. Si no se identifica el QR de un parcial, conserva las unidades hasta el reverso total. El contracargo confirmado revierte la totalidad. |
| Pagos externos | Se imputan por período de titularidad. La corrección genera una contrapartida. Los ajustes a favor del organizador se muestran aparte. El nuevo titular no recibe los movimientos privados de la cuenta anterior. Ninguna acción transfiere dinero. |

## Evidencia y reproducción

| Comprobación | Resultado |
|---|---|
| Inicio en el commit base | 1/1 local, también incluido en la suite final |
| SOCIO.APP y recorrido de los tres sitios | 7/7 Playwright en PostgreSQL 17.6 y también en 19 |
| Checkout de eventos | 20/20, incluidas 14 pruebas unitarias y 6 de navegador |
| Portal independiente | 7/7 en Chromium |
| Edge Functions | 28/28 Deno, tipos y lint correctos |
| SQL adicional | `permisos.sql` y `ordenes.sql` correctos. Con conexiones simultáneas pasaron alta, asignación, canje único, reservas, confirmaciones, devoluciones y registro de pago. Se repitió la batería sobre la misma base |
| Supabase CLI 3.6.0 | Asesores locales de seguridad y rendimiento sin advertencias ni errores después de ajustar las políticas. PostgreSQL 17.6 como en WELINK |

**62 pruebas automatizadas aprobadas** sin duplicar el inicio, las repeticiones ni las pruebas SQL adicionales. Se comprobaron anchos de 320, 360, 390, 768 y escritorio. En una compra triple por cada método se conciliaron 6 entradas, ARS 60.000 brutos y ARS 4.500 de comisión. Después del registro del pago externo y la devolución de una compra, quedaron 3 entradas netas y un ajuste de ARS 1.500. El segundo escaneo del mismo QR fue rechazado.

Se ejecutaron el SDK de Supabase, los manejadores de Edge y las funciones SQL reales sobre datos sintéticos. Se interceptaron OAuth, PostgREST, CardForm y las respuestas del proveedor. El portal de documentación de Mercado Pago respondió HTTP 403. Se contrastó el comportamiento con el SDK oficial 3.7.0 y las funciones originales. Dos archivos de texto heredados en eventos, `aa.js` y `hola/hola.js`, fallan al analizarlos como JavaScript. No se importan en el flujo y quedaron intactos.

Para repetir desde la carpeta que contiene los tres proyectos, usar Node 24, Chromium, Deno 2.9.9 y PostgreSQL local con pgcrypto. La base de pruebas debe estar vacía y admitir la creación de roles. La opción de concurrencia crea registros sintéticos aislados. No usar el fixture en servicios compartidos.

```sh
export CHROMIUM=/usr/bin/chromium
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=prueba_vendedores
createdb "$PGDATABASE"
npm ci --prefix "SOCIO.APP/pruebas automatizadas"
node SOCIO.APP/supabase/tests/verificar.cjs --instalar --concurrencia
npm run test:local --prefix "SOCIO.APP/pruebas automatizadas"
npm ci --prefix eventos && npm test --prefix eventos
npm ci --prefix vendedores && npm test --prefix vendedores
(cd SOCIO.APP/supabase/functions && deno check --frozen */index.ts tests/pagos_test.ts && deno lint && deno test --cached-only --frozen --allow-env tests)
```

## Activación pendiente con autorización

1. Preparar un entorno de pruebas con el esquema vigente de WELINK y otro Auth de compradores. Comparar de nuevo las versiones remotas con las bases revisadas. Verificar si falta `tiene_medio_de_cobro`, ausente en el inventario remoto. Si falta, ejecutar antes `20261209080916_verificador_medio_de_cobro.sql`. No aplicar indiscriminadamente las migraciones anteriores del repositorio porque el historial remoto difiere.
2. Sobre la copia autorizada aplicar en orden los cuatro archivos `supabase/migrations/*_vendedores_*.sql` de perfiles, órdenes, panel y analítica. Cada uno incluye su transacción. No volver a ejecutar la copia `supabase/analytics_counters.sql`. Mantener `ventas` y `passflow_private` fuera de los esquemas expuestos. Revisar permisos, RLS y asesores. El proyecto original tiene avisos previos en tablas ajenas al alcance, incluidas [políticas con RLS desactivada](https://supabase.com/docs/guides/database/database-linter?lint=0007_policy_exists_rls_disabled) y [tablas públicas sin RLS](https://supabase.com/docs/guides/database/database-linter?lint=0013_rls_disabled_in_public).
3. Configurar los valores públicos en `SOCIO.APP/entorno.js`, `vendedores/config.js` y `eventos/config.js`. Para las pruebas locales se prevén el panel en 4172, el portal en 4173 y ventas en 4174. Servir cada raíz con `python3 -m http.server PUERTO --bind 127.0.0.1`. Permitir las URLs de retorno de cada sitio en el Auth correspondiente, los callbacks de Supabase en Google y el origen de prueba en la CSP del portal. Usar exclusivamente cuentas y claves de prueba.
4. Seguir [la guía de funciones](supabase/functions/README.md) para los nombres de secretos, CORS y comandos de CLI. Iniciar con `MP_LIVE_MODE=false` y `VENDEDORES_ATRIBUCION=false`. Activar primero los webhooks compatibles, luego el checkout que envía JWT y después ambas funciones de creación. Verificar compras directas antes de habilitar atribución. Los clientes antiguos de tarjeta deben recargar.
5. Validar en sandbox Google, Auth, PostgREST, CardForm, firmas, reintentos, QR con cámara, comisiones y reversiones. Repetir con las versiones de los tres sitios coordinadas. Revisar en particular los pagos pendientes previos y las autorizaciones del organizador.
6. Tras aprobación, crear o habilitar el repositorio remoto vendedores, configurar GitHub Pages, el CNAME `vendedores` a `fabioboschel-lang.github.io` en Hostinger y HTTPS. Añadir `https://vendedores.passflow.space/` en Auth sin reemplazar el retorno del organizador. Verificar el callback en Google, DNS y certificado. La activación de producción requiere autorización independiente.

**Reversión sin pérdida** · Poner `VENDEDORES_ACTIVOS=false` en el panel, `vendedoresHabilitados=false` en eventos y `VENDEDORES_ATRIBUCION=false` en el servidor. Retirar el portal o restaurar la versión aprobada. Mantener webhooks y lectura de órdenes compatibles hasta conciliar pagos, devoluciones y contracargos. Conservar tablas, historial, tickets y migraciones.

Las instrucciones específicas se encuentran en [pruebas automatizadas](pruebas%20automatizadas/README.md), [funciones](supabase/functions/README.md), [checkout](../eventos/README.md) y [portal](../vendedores/README.md).
