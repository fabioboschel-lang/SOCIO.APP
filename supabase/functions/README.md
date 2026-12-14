# Cobros y atribución en Passflow

Estas cuatro Edge Functions están preparadas para un despliegue coordinado. No se desplegaron con esta entrega. Los archivos en `_shared` son parte del código que debe empaquetarse con cada punto de entrada. Todos usan `@supabase/supabase-js` 2.120.0 anclado en `deno.lock`.

| Función | Versión de referencia en WELINK | Responsabilidad |
| --- | --- | --- |
| `create-ticket-payment` | 27 | Crear o recuperar la preferencia de Checkout Pro y consultar los QR del propio comprador |
| `mp-webhook` | 26 | Verificar notificaciones de Checkout Pro y procesar el estado consultado a Mercado Pago |
| `create-checkout-api-payment` | 4 | Crear o recuperar un pago con tarjeta de Checkout API |
| `mp-checkout-api-webhook` | 2 | Verificar notificaciones de Checkout API y procesar el estado consultado a Mercado Pago |

## Qué se verifica

1. Las funciones de creación autentican `buyer_token` con `auth.getUser` en el proyecto de compradores. Derivan el identificador y el correo de la sesión. El navegador manda `event_id`, `tickets` con tipo y cantidad, el UUID de compra y un `vendedor_token` opcional. En Pro el UUID va en `purchase_id`, en API en `idempotency_key`. Si se envía `intento_id`, debe coincidir. En API se conservan el token de CardForm, método, identificación, cuotas y emisor cuando corresponda.
2. La RPC de servidor `vendedores_reservar` resuelve precios, límites, medio de cobro, titularidad y comisión en una transacción. Reutiliza `checkout_pro_orders` y el UUID como `external_reference`. Se mantiene una fila por entrada en `Tickets`. Las órdenes directas funcionan sin asignación. La tarifa actual de Passflow sigue siendo el 10 % del total, por `marketplace_fee` en Pro y `application_fee` en API. La comisión del vendedor es informativa. Mercado Pago recibe la autorización del organizador para el método elegido.
3. La reserva y el cálculo monetario en PostgreSQL preceden al POST de Mercado Pago. La llamada usa el UUID como `X-Idempotency-Key`. Ante cortes de red se debe reintentar con el mismo UUID. Una preferencia ya guardada se reutiliza. Si el webhook llegó durante la creación, se consulta el resultado persistido del comprador. El estado inicial del pago con tarjeta no emite entradas. El retorno Pro consulta la compra con `action: "status"` y exige una sesión del comprador. Solo devuelve QR con la orden pagada.
4. Cada webhook verifica el HMAC-SHA256 de `x-signature` usando el identificador, `x-request-id` y la marca de tiempo. Consulta `GET /v1/payments/{id}` con las credenciales del organizador. Para un contracargo, primero consulta `GET /v1/chargebacks/{id}` para ubicar el pago. Verifica identificadores, entorno, moneda, monto y referencia. La RPC `vendedores_confirmar` exige que coincidan la orden, el método, el receptor y el importe. Solo `service_role` puede ejecutar las dos RPC.
5. La reserva inicial dura 30 minutos. Los pagos verificados en estado `pending`, `in_process` o `authorized` conservan el cupo sin emitir QR ni sumar ventas. Ante un reintento vencido con pago en curso, la RPC informa `processing` y la función devuelve `pending` sin realizar otro cobro. Las preferencias Pro admiten reintentos de pago después de un rechazo. Las aprobaciones tardías conservan las condiciones originales.
6. Con `approved` se confirma el pago en PostgreSQL una sola vez. Un reembolso parcial se procesa por el acumulado `transaction_amount_refunded`. La diferencia se descuenta de la base y de la comisión proporcional en centavos. Cuando el proveedor no identifica QR se conservan las unidades hasta el reverso total. Los estados `refunded` y `charged_back` revierten el total. La transición de los QR y los asientos se confirma en una misma transacción.

Las rutas anteriores de confirmación se mantienen para operaciones iniciadas antes de instalar la migración. Los tickets antiguos de API con UUID en `Estado` y sin orden se validan al aprobar contra los precios disponibles, como antes. No se reconstruye retroactivamente una atribución. Conviene conciliar esas operaciones pendientes antes de cambiar los precios.

## Variables por entorno

Mantener el archivo de configuración fuera del repositorio. Utilizar un proyecto aislado con sus propias credenciales de prueba de los dos servicios de Auth y las dos aplicaciones de Mercado Pago. El proyecto de compradores y WELINK son independientes. No copiar las autorizaciones OAuth reales a la base de pruebas.

| Variables | Uso |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase las inyecta en el servidor. Son las del proyecto donde residen las órdenes y las RPC. Nunca entregar la clave de servicio al navegador. |
| `BUYERS_SUPABASE_URL`, `BUYERS_SUPABASE_PUBLISHABLE_KEY` | Obligatorias. Proyecto de autenticación de compradores que usa `eventos/config.js`. |
| `MP_VENTAS_URL` | Obligatoria. URL raíz HTTPS del checkout público, con barra final, sin query ni fragmento. Se utiliza para el CORS y el retorno Pro. |
| `MP_VENTAS_ORIGINS` | Opcional. Lista de otros orígenes exactos autorizados, separados por comas, sin ruta ni barra final. Dejar vacía si solo se usa el origen anterior. |
| `MP_WEBHOOK_BASE_URL` | Opcional. Base HTTPS pública que precede al nombre de cada función. Por defecto se usa `SUPABASE_URL/functions/v1`. |
| `MP_LIVE_MODE` | Obligatoria. `false` selecciona la preferencia sandbox y controles para pagos de prueba. `true` exige pagos reales y requiere autorización para habilitar producción. Una variable ausente o inválida impide crear y confirmar pagos. |
| `MP_CHECKOUT_PRO_CLIENT_ID`, `MP_CHECKOUT_PRO_CLIENT_SECRET`, `MP_CHECKOUT_PRO_WEBHOOK_SECRET` | ID de la aplicación Pro ya usada en Billetera, secreto OAuth y clave de firma de sus notificaciones. Se conservan como alternativas heredadas `MERCADOPAGO_CLIENT_SECRET` o `MP_CLIENT_SECRET` para OAuth y `MP_WEBHOOK_SECRET` para firma. |
| `MP_CHECKOUT_API_CLIENT_ID`, `MP_CHECKOUT_API_CLIENT_SECRET`, `MP_CHECKOUT_API_WEBHOOK_SECRET` | ID, secreto OAuth y clave de firma de la aplicación de tarjetas que utiliza el organizador. |
| `VENDEDORES_ATRIBUCION` | Opcional. El valor `false` desactiva la atribución en nuevas reservas de ambos métodos. Si se omite se habilita. |

**Importante.** La API REST de Mercado Pago usa el mismo host en ambos entornos. La naturaleza de cada cobro depende de las cuentas y credenciales usadas. `MP_LIVE_MODE` valida la respuesta del proveedor y selecciona el enlace de Pro. Para pruebas de tarjeta usar también credenciales, usuarios, tarjetas y clave pública de prueba. Mantener separadas las claves de firma de las aplicaciones y los entornos. No registrar cuerpos de solicitudes, respuestas con datos del titular, JWT, enlaces de invitación ni tokens OAuth.

## Verificación local

Desde `SOCIO.APP/supabase/functions`, con Deno 2.9.9 y el archivo de bloqueo incluido, ejecutar los siguientes comandos. La primera comprobación de tipos puede descargar dependencias npm si falta la caché.

```sh
deno check --frozen */index.ts tests/pagos_test.ts
deno lint
deno test --cached-only --frozen --allow-env tests
```

Se ejecutaron 28 pruebas de contrato con el SDK de Supabase real y transporte HTTP simulado, sin permiso de red. Cubren autenticación, CORS, parámetros inválidos, tarifas y receptor, fallo y reintento, concurrencia, renovación OAuth, verificación de firma, pendientes, emisión exclusiva por webhook, devoluciones, contracargos, entornos y desactivación. Las pruebas locales de integración con PostgreSQL están en `pruebas automatizadas/integracion` y las de base en `supabase/tests`. Las respuestas simuladas no sustituyen la verificación de una aplicación de prueba en Mercado Pago.

Se cotejaron las funciones originales, el esquema de WELINK y las definiciones de pagos, preferencias, notificaciones y contracargos del [SDK oficial de Mercado Pago 3.7.0](https://www.npmjs.com/package/mercadopago/v/3.7.0). El portal de documentación de Mercado Pago respondió HTTP 403 desde el entorno. Antes de activar, confirmar [Webhooks](https://www.mercadopago.com.ar/developers/es/docs/your-integrations/notifications/webhooks), las opciones de prueba vigentes y los eventos que recibe cada aplicación.

## Activación posterior en un proyecto de prueba autorizado

1. Aplicar en orden las migraciones de Vendedores sobre una base compatible con WELINK. Comprobar que `ventas` continúa fuera de los esquemas expuestos y que las RPC de pagos exigen `service_role`. Evitar apuntar la prueba a la base productiva.
2. Preparar el archivo privado de entorno con `MP_LIVE_MODE=false` y `VENDEDORES_ATRIBUCION=false`. En la raíz de SOCIO.APP, con Supabase CLI 3.6.0 autenticada, especificar en `REF_PRUEBAS` la referencia del proyecto de prueba y en `ARCHIVO_PRUEBAS` la ruta del archivo privado. Verificar ambos antes de continuar.
3. Configurar los secretos y desplegar primero los webhooks para que entiendan las órdenes nuevas y las anteriores. Las cuatro funciones conservan la opción `verify_jwt=false` del despliegue de referencia. Los webhooks autentican la firma de Mercado Pago y las funciones de creación validan el JWT de otro proyecto con Auth.

```sh
supabase secrets set --remote="${REF_PRUEBAS:?}" --env-file "${ARCHIVO_PRUEBAS:?}"
supabase functions deploy mp-webhook mp-checkout-api-webhook --remote="${REF_PRUEBAS:?}" --use-api --no-verify-jwt
```

4. Verificar las notificaciones de pago y contracargo de cada aplicación. Las URL apuntan a `/functions/v1/mp-webhook?source_news=webhooks` en Pro y `/functions/v1/mp-checkout-api-webhook` en API. Comprobar la recepción de la firma y el identificador, y que el GET del pago devuelve la referencia, el receptor, el importe y el entorno esperados.
5. Publicar la versión compatible de `eventos` en el entorno de prueba antes de instalar la función de tarjeta. La versión nueva envía `buyer_token` en ambos métodos y conserva los campos heredados durante la transición. Renovar las páginas abiertas que todavía ejecuten el checkout antiguo.
6. Desplegar las funciones de creación y verificar una compra directa con cada método.

```sh
supabase functions deploy create-ticket-payment create-checkout-api-payment --remote="${REF_PRUEBAS:?}" --use-api --no-verify-jwt
```

7. Habilitar `VENDEDORES_ATRIBUCION=true` en el archivo de pruebas y volver a aplicar los secretos. Con el panel, portal y checkout de pruebas conectados al mismo entorno, verificar compra atribuida, cantidades, tarifa, comisión, escaneo, duplicado, reembolso y conciliación de pendientes. Verificar también sesiones expiradas y reintentos. Controlar los fallos HTTP de los webhooks sin guardar cuerpos sensibles.
8. Antes de plantear la activación real, confirmar que las versiones remotas no hayan cambiado desde la revisión, revisar las credenciales de cada aplicación y pedir autorización independiente para cualquier cambio de producción.

## Reversión

Desactivar `VENDEDORES_ATRIBUCION` con el valor `false` y deshabilitar la interfaz y los enlaces en los sitios. Mantener en funcionamiento las dos confirmaciones compatibles hasta conciliar los pagos, reembolsos y contracargos de las órdenes emitidas. No retirar las tablas ni eliminar las reservas, los QR, las condiciones congeladas o los asientos. Si se revierte la función de creación de tarjeta, conservar el cliente compatible y los webhooks nuevos para dar curso a ambas generaciones de órdenes. Revisar cualquier pago pendiente de larga duración directamente con el proveedor antes de liberar su cupo.
