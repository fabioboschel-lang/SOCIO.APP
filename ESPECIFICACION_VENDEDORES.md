# Especificación integral de desarrollo — Vendedores de Passflow

**Destinatario:** Codex (agente de implementación).  
**Rama obligatoria de SOCIO.APP:** `desarrollo-de-promotores`, creada desde `Prueba` (commit base `7abad4f8a194c279835f59bcb249610417c4390c`).  
**Objetivo:** implementar el sistema completo de vendedores de entradas, no solo diseñar una pantalla ni entregar un informe.  
**Estado:** documento de requisitos; todavía no constituye una implementación.

## 0. Instrucciones de trabajo y alcance

1. Antes de tocar código, confirmar repositorio, rama y HEAD mediante git status, git branch --show-current y git log. Trabajar exclusivamente en desarrollo-de-promotores en SOCIO.APP. No cambiar Prueba, la rama por defecto ni la rama publicada; no hacer merge, publicar, forzar push ni borrar trabajo ajeno.
2. Leer este documento íntegro; contrastarlo con los archivos reales y con las instrucciones AGENTS.md que existan. Inspeccionar el estado actual de los repositorios SOCIO.APP, eventos y ValidarTickets (solo lectura para este último), así como migraciones, funciones de pagos y esquema del proyecto Supabase WELINK (ref qexgbswdbwlpydolpcll) con acceso de lectura, si está disponible. No dar por ciertos nombres de columnas o funciones que no se comprobaron. Identificar la rama activa de cada repositorio.
3. Es una implementación transversal: panel del organizador, web independiente para vendedores, checkout público y backend. Desarrollar cambios de eventos en una rama de desarrollo aislada equivalente, basada en la rama vigente de ese repositorio. Para el nuevo repo vendedores, preparar una rama de desarrollo y código completo; si no existe y no hay permiso para crearlo, entregar su proyecto íntegro listo para subir y explicar el bloqueo. No introducir el sitio de vendedores en la rama publicada de SOCIO.APP.
4. No aplicar migraciones, desplegar Edge Functions, modificar DNS, configurar GitHub Pages de producción, cambiar OAuth ni secretos en el proyecto productivo sin autorización específica. Preparar y verificar todo en un entorno local/de pruebas. Crear archivos de migración y funciones versionadas; entregar instrucciones exactas para activar el sistema. Si no se puede probar algún servicio, indicarlo explícitamente. No presentar cambios preparados como cambios desplegados. No hacer commits/push de implementación salvo autorización del usuario para esa acción; mantener el trabajo en la rama indicada y entregar diff verificable. Este documento no sustituye esa autorización.
5. Implementar la totalidad de los requisitos de la primera versión. No introducir funcionalidades ajenas. Mantener intactas las ventas normales, escaneo, creación y edición de eventos, flujo de autenticación del organizador y configuración de Mercado Pago. No eliminar funciones anteriores ni rehacer la estética general.
6. Priorizar seguridad, consistencia de datos y funcionamiento extremo a extremo sobre una demo visual. Si aparecen inconsistencias de esquema, adaptar los nombres y tipos reales documentando la decisión. No usar datos ficticios como si fueran datos reales. Probar cada cambio y comunicar evidencias, pendientes y riesgos. La documentación oficial vigente de Supabase y Mercado Pago es referencia para la implementación; verificar versiones y APIs antes de tocar pagos.

## 1. Producto y decisiones aprobadas

Passflow es una ticketera especializada en boliches y discotecas. El objetivo de Vendedores es que el organizador pueda incorporar personas que vendan entradas por él, asignarlas a distintos eventos y controlar su rendimiento. Un vendedor es una persona que comparte enlaces de compra rastreables; no procesa pagos ni emite entradas por fuera del checkout normal.

- El término visible en toda la UX será **Vendedores**, nunca Promotores, RRPP, afiliados o referidos. El nombre de la rama conserva "promotores" únicamente por solicitud del propietario. Usar nombres de código coherentes con Vendedores en módulos nuevos.
- Un vendedor se crea como perfil permanente del organizador, **independiente de los eventos y de la cuenta autenticada del vendedor**. No se lo vuelve a crear para cada noche.
- El organizador crea y gestiona estos perfiles en una interfaz independiente, accesible desde la navegación principal, al mismo nivel que Inicio y Billetera.
- Desde el panel de administración de cada evento se elige qué vendedores existentes se asignan a ese evento. La relación es muchos a muchos. Un evento no es dueño del perfil del vendedor.
- La cuenta personal del vendedor se vincula a su perfil mediante un código de vinculación o enlace de invitación. No es necesario un email conocido previamente. El código no está vinculado a un evento; las asignaciones de eventos son independientes y sobreviven al proceso de vinculación.
- El vendedor usa una web propia, propuesta `vendedores.passflow.space`, con el mismo backend y autenticación segura. Puede iniciar sesión directamente y escribir un código, o entrar por una invitación. Una cuenta puede vincularse a varios organizadores; aislar toda la información por relación. No obligar al usuario a crear cuentas distintas para cada boliche.
- Las comisiones son opcionales y exclusivamente informativas. No se conecta Mercado Pago del vendedor; no se divide, custodia ni distribuye dinero. El vendedor y el dueño ven lo que corresponde pagar si se configuró una comisión. El dueño puede registrar pagos hechos externamente; dejar claro que eso no realiza una transferencia.
- Mantener el split de pagos actual Passflow/organizador y el circuito existente de Checkout Pro y Checkout API. No introducir split 1:N ni cambiar application_fee, marketplace_fee o destinatarios por esta función.
- No incluir red social, marketplace abierto de vendedores, chat, descuentos, rankings públicos, campañas masivas ni transferencias automáticas en la primera versión.

## 2. Estado del panel existente comprobado durante la planificación

Rama base Prueba de SOCIO.APP: estructura JavaScript modular con DOM, CSS y navegación propia (sin asumir React u otro framework).
- `home.js`: función Home(app, initialEvents, navigate), obtenerEventos(userId) consulta Eventos por columna "ID usuario", campos id, nombre, imagen, fecha, ubicacion; sesión desde supabase.auth.getSession(). Renderiza Mis eventos con tarjetas, botones Ubicación, Entradas, Fecha, enlaces Venta y Escáner y botón Editar página de venta. Construye managementOptions y event-management-grid, event-links-grid y verificador de requisitos crearVerificador. El enlace público observado es https://ventas.passflow.space/#/evento/{id}; escáner qr.passflow.space con clave obtenida por función autorizada. No alterar este comportamiento.
- `navigate.js`: registro de rutas sesion, home, m2m, mercadopago, create; navigate(route, eventId) entrega argumentos y llama disposeScreen previo si existe. Adaptar con compatibilidad para contextos más ricos sin romper rutas antiguas.
- `NAVIGATEUX/navigateUX.js`, `navigateHome.js`, `navigateMercadoPago.js`: barra con Inicio y Billetera. Hoy aria-current se elige con un ternario binario; sustituir por selección explícita de las tres rutas.
- `CSS/home.css`: ancho máximo 850 px, variables --pf-*, tarjetas blancas, violeta, botones de altura mínima 44 px; grid de gestión de tres columnas. `CSS/navigateUX.css`: navegación inferior fija, ancho aproximado 370 px, flex y safe-area. Ajustar a tres elementos, sin superposición.
- `mercadopago.js`: Billetera con dos métodos de cobro y estado de autorización. Debe permanecer funcional y sin añadir configuración de vendedores.
- `adminapp.js`: inicialización por authInicializada, procesamiento del retorno OAuth Mercado Pago; si no hay eventos se dirige a create. Conservar esa decisión inicial salvo necesidad justificada, permitir entrar a Vendedores desde Home aun con cero eventos.
- `supabase.js`: cliente con clave publicable, auth PKCE, persistSession y detectSessionInUrl. Usar sesión real, no confiar en localStorage user_id suministrado por cliente como autorización.
- `analytics.js`: registro de interacciones versionado con EVENTOS_PERMITIDOS y RPC increment_analytics_counter; deduplicación por sesión. Extender frontend y allowlist SQL existente si corresponde. No confundir analítica UX con contabilidad.
- Revisar imports/estilos compartidos y index.html antes de agregar CSS. Los nombres descritos se comprobaron en la rama base, pero validar de nuevo al comenzar.

## 3. UX del organizador: navegación y primera visita

Barra inferior: **Inicio | Vendedores | Billetera**, iconos lineales coherentes (casa, grupo de personas, billetera), etiquetas legibles. Marcar la ruta activa de forma accesible. Conservar paleta, tipografía y geometría actuales de Passflow. En móviles pequeños (320 px) evitar botones recortados; si hace falta, icono encima del texto. Gestionar safe-area y foco. No introducir menú adicional.

Nueva pantalla principal, título "Vendedores". Estado inicial cuando el usuario no tiene vendedores:
- Titular: "Hacé que otras personas vendan por vos".
- Texto: "Invitá a personas a vender entradas para tus eventos. Cada vendedor tendrá su propio enlace y vas a poder ver cuántas entradas vende y cuánto dinero genera."
- Tres pasos breves con iconos: "Invitá personas", "Asignales eventos", "Controlá sus ventas".
- Explicación opcional: "Si querés, definí una comisión por entrada. Passflow calcula cuánto corresponde pagar; vos realizás los pagos por tu cuenta."
- CTA primario "+ Añadir mi primer vendedor". No forzar tutorial, no tablas llenas de ceros ni pasos obligatorios.
- Después de la primera creación, CTA "+ Añadir vendedor" y un enlace discreto "Cómo funciona" para recuperar la explicación.
- No prometer aumento garantizado de ventas. La métrica atribuida no demuestra incrementalidad.

## 4. Crear perfil e invitar (organizador)

1. Pulsar Añadir vendedor. Mostrar pantalla breve o modal de ancho completo móvil con "Nombre del vendedor", requerido, recortar espacios, longitud razonable; nombre no es identificador único. No requerir teléfono, email, documento, evento ni Mercado Pago. No exigir comisión. Puede configurarse una comisión predeterminada opcional al crear o editar, pero no bloquear el flujo.
2. Al confirmar, crear perfil propiedad del organizador autenticado, estado activo y sin cuenta vinculada. Evitar duplicados por doble clic/idempotencia; loading, mensaje de error recuperable y reintento. No duplicar perfiles si falla el paso de invitación.
3. Mostrar "Vendedor creado", código y enlace de vinculación, con acciones Copiar código, Copiar enlace y Compartir por WhatsApp o Web Share API con fallback. Ejemplo ficticio: https://vendedores.passflow.space/#/vincular/INVITACION. El mensaje sugerido: "Te invité a vender entradas para mis eventos en Passflow. Iniciá sesión y vinculá tu cuenta con este enlace: …".
4. El código/enlace es una credencial para reclamar el perfil: aleatorio criptográficamente, no secuencial, de un solo uso, con expiración configurable (propuesta 72 horas), revocable, guardado mediante hash o digest con protección adecuada. Si se usa código manual, suficiente entropía y rate limiting estricto; no aceptar un identificador público como código secreto. El código visible se muestra al generarlo; si no puede recuperarse, ofrecer generar uno nuevo, invalidando el anterior. Nunca exponer tokens en analíticas, logs o errores.
5. Un vendedor aún no vinculado puede ser asignado a eventos. Mostrar "Pendiente de vinculación", permitir reenviar/regenerar invitación. No mostrar enlace personal de venta al vendedor hasta que la cuenta esté vinculada; generar/revelar el enlace activo al completarse la vinculación. Un fallo de red no debe mostrar un estado falsamente exitoso.
6. No requerir que el organizador introduzca credenciales de otra persona. La aceptación debe realizarla el vendedor autenticado. Vincular de forma transaccional; dos intentos simultáneos no pueden reclamar el mismo perfil. Un perfil puede estar vinculado a una sola cuenta en un momento; una cuenta a múltiples perfiles de organizadores distintos. Impedir vinculación accidental duplicada dentro del mismo organizador o exigir resolución explícita por el dueño si existe ese caso.

## 5. Lista y panel individual del vendedor (organizador)

Pantalla principal con encabezado, CTA Añadir vendedor, filtro de período (MVP todos los eventos / período o evento), resumen de equipo: vendedores activos, entradas vendidas confirmadas netas, ventas brutas atribuidas en ARS (aclarar período y devoluciones). Si hay comisiones configuradas, mostrar pendiente de pago. Evitar mezclar monedas; si en el futuro hay más de una, separar por moneda.

Cada tarjeta reproduce el patrón visual de Home: nombre, estado de cuenta (vinculada o pendiente), estado operativo (activo/suspendido), cantidad de eventos asignados, entradas vendidas, importe generado. Botón "Administrar vendedor" o tarjeta con acceso claramente visible. Estado vacío, carga, error, reintento y búsqueda por nombre si hay muchos perfiles.

Panel individual:
- Identidad y estados separados, acciones Editar nombre, Configurar comisión predeterminada (opcional), Compartir/Regenerar invitación si pendiente, Suspender/Reactivar, Desvincular cuenta con confirmación.
- Estadísticas: entradas vendidas, importe de entradas atribuibles, eventos asignados y eventos con ventas, comisiones generadas/pendientes/pagadas si aplica.
- Historial por evento con nombre, fecha, cantidad de entradas, importe, comisión configurada y estado de asignación. Acceso al detalle del evento, sin crear asignaciones desde esta pantalla (la fuente de control de asignación es Home).
- Historial de comisiones, devoluciones y liquidaciones externas registradas. Mostrar rangos/períodos coherentes. No mostrar ganancias o saldos inventados.
- Suspender deshabilita nuevas atribuciones y acceso a enlaces de venta de este perfil, sin destruir historial ni invalidar compras ya iniciadas válidamente. Desvincular revoca acceso de esa cuenta a datos del perfil y desactiva atribución futura hasta una nueva vinculación; invalidar invitaciones anteriores y rotar tokens de venta cuando proceda. No transferir a la nueva cuenta el acceso a las ganancias privadas de otra persona sin resolución explícita: conservar historial para el dueño, separar períodos de titularidad o exigir un perfil nuevo cuando cambia la persona.
- No implementar borrado físico de perfiles con historia comercial. Archivar si es necesario y conservar referencias.

## 6. Home: asignación a cada evento

Home conserva su estructura actual. Agregar un bloque compacto "Vendedores" debajo de la cuadrícula Ubicación/Entradas/Fecha y antes de los enlaces Venta/Escáner. Mostrar cantidad asignada activa y, si existe, entradas/ventas atribuidas. Botón "Gestionar vendedores" o "Añadir vendedores" según estado. No ensanchar la cuadrícula de tres columnas ni añadir una tarea al verificador de requisitos: es una funcionalidad opcional.

Pantalla de gestión contextual: encabezado "Vendedores del evento", nombre y fecha del evento, botón volver a Home. Listar los perfiles existentes de ese mismo organizador con selección mediante checkbox o control equivalente. Marcar los ya asignados. Indicar cuenta pendiente/suspendida. Si no hay perfiles, ofrecer CTA "Crear un vendedor" que lleva a Vendedores y permite regresar al evento conservando contexto. No crear un perfil duplicado desde el evento.

Botón "Guardar vendedores" persiste asignaciones/deselecciones de manera atómica y segura. Diferenciar suspensión del perfil de desasignación del evento. Reactivar una asignación no debe perder su historial ni duplicar la pareja vendedor-evento. Los vendedores asignados a otros eventos permanecen intactos. Si se configura una comisión excepcional del evento, mostrarla junto a la selección o en un detalle después de guardar; no añadir pasos obligatorios.

Desasignar desactiva nuevas atribuciones del enlace, no borra ventas anteriores. Mostrar confirmación si el vendedor ya tiene ventas y explicar que el historial permanece. Un evento cerrado, sin entradas disponibles o sin medio de cobro se muestra con su estado y no permite comprar por vías alternativas. El enlace de venta normal sigue funcionando como antes. Volver a Home actualiza conteos.

## 7. Portal independiente de vendedores

Nuevo repositorio previsto: `fabioboschel-lang/vendedores`. Dominio propuesto: `vendedores.passflow.space`. Usar el mismo proyecto Supabase WELINK, clave publicable y Supabase Auth, con permisos propios. Mantener tecnología modular ligera, mobile-first e identidad de Passflow. No reutilizar el panel de organizador como pantalla del vendedor; roles separados en la API aunque una persona pueda ser organizador y vendedor.

Rutas conceptuales (adaptar a hash routing para GitHub Pages):
- Inicio / login.
- Vincular código (/vincular y /vincular/{token}).
- Mis eventos.
- Rendimiento.
- Cuenta / cerrar sesión.

Login: reutilizar el método de autenticación aprobado para el ecosistema (verificar Google/Supabase Auth actual). Con OAuth PKCE, conservar intención de vinculación a través de redirección sin exponer tokens en logs; verificar callback y lista de URLs permitidas. Una sesión de otro subdominio no debe asumirse disponible automáticamente. Si no hay perfil vinculado, mostrar "Ingresá el código que te compartió el organizador" con opción de ingresar otro código. Si el enlace expiró, solicitar uno nuevo. Si se abrió con sesión activa, confirmar nombre del establecimiento y perfil antes de aceptar, con opción cambiar de cuenta. No revelar datos de perfiles no autorizados.

Después de vincular: pantalla "Tus eventos", agrupada por organizador si hay más de uno, con nombre/imagen, fecha, estado, comisión si existe y CTA "Compartir mi enlace de venta" (copiar, WhatsApp, compartir nativo). Mostrar entradas confirmadas y comisión generada por evento. Las asignaciones futuras aparecen automáticamente al recargar o volver al portal. Sin eventos: explicar que el organizador debe asignarlos, no pedir otro código innecesario. Eventos cerrados: conservar historial, ocultar acción de venta o marcar finalizado.

Rendimiento: ventas confirmadas por evento, cantidades, importes, comisiones generadas, pendientes y registradas como pagadas externamente. Si no hay comisión, mostrar "Comisión no configurada" en lugar de prometer pago. Nunca llamar saldo retirable a estos montos. El vendedor no puede marcar sus propias comisiones pagadas, cambiar su porcentaje ni acceder a información de otros vendedores, compradores, escáner, credenciales de pago o analíticas generales del boliche.

## 8. Modelo de datos y contrato del backend

Diseñar migración a partir de introspección real; siguientes nombres son conceptuales y no autorizan a cambiar tablas existentes sin comprobar dependencias. Respetar tipos reales de Eventos.id y auth.users.id.

- vendedores: id (uuid), organizador_id (FK según propiedad real de Eventos), nombre, cuenta_usuario_id nullable (FK auth.users, o relación separada de titularidad), estado operativo, tipo_comision_default nullable, valor_comision_default nullable, created_at, updated_at, archived_at. Identidad del perfil estable.
- vendedores_invitaciones: id, vendedor_id, digest secreto único, expires_at, redeemed_at, revoked_at, redeemed_by, created_at, rate-limit/auditoría fuera de la superficie pública. No devolver digest al cliente.
- vendedores_eventos: id, vendedor_id, evento_id, estado, token público aleatorio de atribución único, comisión override nullable, fecha asignación y desactivación. UNIQUE(vendedor_id, evento_id). Garantizar mismo dueño del evento y perfil en backend/constraints; índices por evento, vendedor y token. Diferenciar heredar comisión, sin comisión y override explícito.
- atribucion de ventas: preferir FK nullable a vendedores_eventos y snapshot de condiciones en la entidad de orden/compra existente si resulta suficiente; de lo contrario crear ledger de atribución separado. Cada pago/orden y línea o unidad de ticket debe contabilizarse exactamente una vez usando identificadores estables del modelo real. NO duplicar una fila de tickets vendida por cada webhook. Registrar vendedor/evento/titularidad, moneda, cantidades, base monetaria, comisión efectiva, estado de pago, referencia de proveedor y reversiones. No almacenar datos de tarjeta ni exponer datos personales de compradores a vendedores.
- vendedores_liquidaciones: registro de pagos externos informados por el organizador; vendedor_id, moneda, importe, fecha, nota/referencia opcional, creador, idempotency key, estado/auditoría. Si se aplica a ventas concretas, relación de asignación con constraint de no doble liquidación. Soportar corrección mediante contrapartida auditada, no borrado de registros. Si el esquema existente ya ofrece un mecanismo equivalente, reutilizarlo.
- Usar NUMERIC exacto o centavos enteros, nunca float monetario. Fechas UTC; presentar horario local. Constraints de no negativos, estados permitidos, unicidad e integridad referencial. No alterar filas históricas sin necesidad, valores nuevos opcionales por defecto para conservar retrocompatibilidad.
- Si se agregan tablas expuestas, habilitar RLS y grants mínimos desde el principio. El organizador solo lee/escribe sus perfiles y asignaciones; el vendedor solo lee su propia información autorizada; anónimo no lee perfiles, invitaciones, liquidaciones ni contabilidad. El servidor es único escritor de atribución/confirmación. Usar auth.uid() verificado, nunca ID del cliente como prueba de identidad. Para consultas agregadas utilizar vistas security_invoker o RPC cuidadosamente autorizadas. Revisar políticas y permisos existentes; no deshabilitar RLS para facilitar la implementación.
- Operaciones a implementar con contrato validado: crear/editar/suspender vendedor, emitir/revocar invitación, canjear código atómicamente, listar perfiles y métricas, actualizar asignaciones por evento, listar eventos propios del vendedor, resolver token público del evento sin exponer datos privados, registrar liquidación externa, consultar historial. Elegir Edge Functions o RPC acorde a arquitectura real; evitar SECURITY DEFINER innecesario, restringir EXECUTE, search_path y grants cuando sea imprescindible.
- Validar ownership en servidor en todas las operaciones sensibles, incluso si el organizador manipula el ID del evento o del vendedor en el navegador. CORS limitado a orígenes necesarios; validar autenticación real donde corresponda. Rate-limit de canje, errores genéricos, no service_role en frontend. Separar credenciales de producción y pruebas.

## 9. Atribución de ventas y pagos: ambos checkouts

Este es el núcleo crítico. La función no está completa si solo aparecen pantallas o si se cuentan clics como ventas.

1. El enlace del vendedor lleva al mismo sitio público de venta del evento. Ejemplo conceptual: https://ventas.passflow.space/#/evento/42?v=TOKEN_PUBLICO. Verificar router real de eventos antes de elegir el formato; una query en el fragmento no se lee con location.search. Definir parser robusto y retrocompatible.
2. Resolver token por servidor y validar que corresponde al evento, asignación y perfil activos/vinculados. Un token inválido, ajeno, suspendido o desasignado no da acceso a datos ni genera atribución. No romper compra directa: continuar sin vendedor y comunicar solo lo necesario.
3. Persistir contexto de atribución por evento durante la navegación, autenticación de comprador y checkout; restaurar tras OAuth/recargas de forma segura. Regla propuesta MVP: último enlace válido visitado para ese evento antes de crear la orden, con contexto limitado a la sesión de compra (documentar duración concreta). No permitir que un enlace de otro evento se aplique, ni sobrescribir atribución de una orden ya creada.
4. En la creación de orden o preferencia/pago, el servidor valida token, disponibilidad y precio existente, guarda atribución y snapshot de comisión en registro durable antes de llamar a Mercado Pago; no confiar en comisión, monto, vendedor_id o estado enviado por cliente. Usar identificador de orden/external_reference existente si permite enlazar, preservando su compatibilidad. No modificar el receptor de dinero.
5. Auditar flujos reales de Checkout Pro y Checkout API: creación, webhook, verificación de firma, consulta servidor a proveedor, confirmación de compra y emisión de tickets. Integrar en un punto común transaccional si es posible. Atribuir una venta solo con confirmación autorizada del pago, no con el regreso del navegador, visitas o pago pendiente. Mantener el mecanismo actual de verificación y emisión.
6. Webhooks duplicados/concurrentes y reintentos deben ser idempotentes. Un pago que compra tres entradas cuenta tres entradas, una sola facturación y comisión correspondiente; no multiplicar total por número de tickets. Procesar pagos pendientes, rechazados y cancelados sin contarlos. Devoluciones totales/parciales y contracargos revierten cantidades/importe/comisión de forma auditada según los datos reales disponibles. Si un reembolso parcial no identifica unidades, documentar regla de conciliación y no inventar cantidades.
7. Las asignaciones y porcentajes quedan congelados al crear la orden válida para que cambios posteriores no modifiquen operaciones en curso; la comisión se devenga al confirmarse. Un webhook retrasado de una orden válida creada antes de suspender/desasignar conserva su atribución histórica. Si las condiciones de negocio requieren expiración de órdenes, respetar la existente.
8. Mantener idénticos cobros a organizador/Passflow, tasas, cuotas y configuración de Mercado Pago que están vigentes. No crear nuevos secretos de vendedores ni solicitar acceso a sus cuentas. Nunca alterar payment status desde frontend.
9. Probar compra directa, compra con atribución, compra de varias entradas, inicio de sesión en medio del checkout, reintento, devolución y desactivación en ambos métodos. Pruebas con sandbox o mocks realistas, sin transacciones reales no autorizadas.

## 10. Comisiones opcionales y reglas contables

Organizador puede configurar ninguna, porcentaje (0 a 100%) o importe fijo no negativo por entrada. Comisión predeterminada opcional por vendedor, excepción opcional por evento; distinguir explícitamente sin comisión, heredar y override. Decisión propuesta: base de cálculo = subtotal de entradas atribuidas antes de comisión de Passflow y cargos de pago, excluyendo recargos de servicio al comprador y productos ajenos. Verificar que el precio del ticket existente permita separar estos conceptos. Si no es posible, documentar y corregir modelo sin inventar base. Validar que comisión fija no supere precio de cada tipo de entrada asignable; mostrar error claro si cambia el precio. Definir redondeo consistente en centavos.

Ejemplo: 3 entradas a $10.000, 10% = $3.000 de comisión total; $30.000 de ventas atribuidas. Sin comisión = no hay obligación calculada por el sistema (no afirmar que el vendedor trabaja gratis). No cambiar retroactivamente condiciones de órdenes existentes. Mostrar al dueño y vendedor comisión acordada y ejemplo numérico; si cambia, aplicar a nuevas órdenes, sin ocultar el cambio.

Mostrar "Comisiones generadas", "Pagadas (registradas)" y "Pendientes" con reversos. Acción del dueño "Registrar pago" pide importe/fecha y confirmación "Registrá un pago que ya realizaste por fuera de Passflow. Esta acción no transfiere dinero". Evitar pagos duplicados por doble clic; si devoluciones generan saldo a favor del organizador, mostrar ajuste separado (no truncar a cero sin reflejarlo). No utilizar Billetera como saldo de vendedor.

## 11. Organización de código sugerida

SOCIO.APP:
- home.js y CSS/home.css: bloque por evento.
- navigate.js: rutas vendedores, vendedor-detalle, vendedores-evento, vendedor-invitar (nombres adaptables).
- NAVIGATEUX/navigateUX.js, nuevo navigateVendedores.js, CSS/navigateUX.css.
- VENDEDORES/vendedores.js, invitarVendedor.js, detalleVendedor.js, vendedoresEvento.js, comisiones.js, servicioVendedores.js y CSS/vendedores.css; corregir cualquier nombre provisional para mantener consistencia.
- analytics.js: ampliar versiones y eventos permitidos y su correspondiente contrato backend. Eventos UX: view, add_click, profile_created, invite_generated, invite_share_click, assignment_saved, commission_configured, detail_view. Aceptaciones y ventas reales desde backend; no contar clic de compartir como entrega ni duplicar métricas con reintentos. Sin códigos, nombres ni datos personales en analítica.
- mercadopago.js: no modificar funcionalidad.
- index.html / imports de estilos si corresponde.
Repositorio eventos: localizar router, contexto de compra, APIs de pago y autenticación actuales, modificar solo lo estrictamente necesario.
Repositorio vendedores: index, router, sesión, vinculación, listado de eventos, rendimiento, compartir, estilo, pruebas, README de ejecución y configuración.
Backend: migraciones SQL versionadas, pruebas de RLS y funciones de invitación, asignación, atribución y contabilidad. No guardar credenciales privadas en GitHub. Consultar changelog/docs vigentes de Supabase; ejecutar advisors, verificar migraciones y grants. Preparar variables públicas por entorno y documentación de secretos sin valores.

## 12. Orden de implementación y verificación

A. Inventario de código y esquema, mapa del flujo de pagos, determinar identificador de orden/ticket y base monetaria real. Establecer baseline de tests actuales.
B. Migración y autorización; invitación transaccional y CRUD de vendedores; pruebas de seguridad antes de exponer UI.
C. Interfaz independiente organizador, navegación, perfiles, invitaciones; integración Home y asignaciones. Confirmar que la navegación, eventos y Billetera siguen operativos.
D. Portal vendedor y autenticación, vinculación, listado de eventos, enlaces de compra.
E. Atribución persistente en eventos, ambos métodos de pago y confirmación/idempotencia/devoluciones. Probar simultaneidad.
F. Agregados de rendimiento, cálculo opcional, registro de pagos externos, paneles de ambos roles.
G. UX de estados vacíos/error, accesibilidad, analítica, regresión, revisión de seguridad y documentación. No declarar terminado antes de recorrer el flujo completo.

## 13. Criterios de aceptación mínimos

- [ ] Inicio y Billetera existentes funcionan; barra muestra tres destinos y estado activo correcto en móvil y escritorio.
- [ ] Dueño nuevo entiende la propuesta sin conocer RRPP; puede crear vendedor sin evento, comisión ni correo.
- [ ] Crea A, B, C; asigna A y B al evento 1, A y C al evento 2. A es el mismo perfil en ambos; no hay duplicados ni cambios en evento ajeno.
- [ ] Perfil pendiente puede asignarse; código/enlace canjeables tras login, una sola vez, con vencimiento y revocación. Un token expirado, inválido o usado no permite acceso.
- [ ] Inicio de sesión directo y código manual funcionan. Cuenta vinculada a dos boliches ve solo sus asignaciones de ambos, agrupadas por dueño.
- [ ] Vendedor sin asignaciones recibe estado vacío claro; vendedor suspendido/desvinculado pierde acceso según alcance y no genera nuevas atribuciones.
- [ ] Dueño no puede consultar, editar o asignar perfiles de otro dueño por petición directa; vendedor no puede leer otro vendedor, comprador, invitaciones, scanner ni alterar sus comisiones. Pruebas anon y autenticados de diferentes identidades; verificar RLS y grants.
- [ ] Enlace individual llega al checkout normal, contexto se conserva durante login y no contamina otros eventos; enlaces inválidos no generan atribución.
- [ ] Compra directa sigue funcionando sin atribución; pago aprobado por Checkout Pro y API cuenta exactamente una vez; pago pendiente/rechazado no cuenta; compra múltiple suma unidades correctas; webhook duplicado/concurrente no duplica.
- [ ] Una orden válida conserva condiciones aunque vendedor cambie de estado después; devolución/contracargo reflejan reversión. No se pierden tickets emitidos válidamente.
- [ ] Comisión opcional nula, fija, porcentual, heredada y override producen resultados exactos; cambios no alteran histórico. Registro externo no inicia transferencias; doble clic no duplica.
- [ ] Panel individual y por evento muestran métricas reales reconciliables con el backend, sin confundir ventas atribuidas con incremento causal ni facturación bruta con ganancia neta.
- [ ] El flujo no solicita Mercado Pago al vendedor; no cambia split, tasas o destinatario; scanner sigue validando entradas.
- [ ] Diseño responsivo 320/360/390/768 px y escritorio; sin scroll horizontal ni botones tapados, foco visible, etiquetas, teclado y estados de carga/error/vacío.
- [ ] Ejecutar pruebas automatizadas existentes y nuevas, y recorrido funcional de punta a punta con datos de prueba; listar resultados exactos y casos no ejecutables.

## 14. Entregables finales para el propietario

Entregar código completo en la rama indicada y cambios aislados de repositorios adicionales (o archivos listos si el acceso no permite crear repositorio). Informar rama, commit base, rutas y diff por repositorio; distinguir cambios locales de commits autorizados. Incluir migraciones, funciones, configuración de prueba, comandos de ejecución y resultados de tests. Señalar explícitamente decisiones no definidas por el dueño (p. ej. duración invitación, regla de atribución, base y redondeo de comisión) y cómo cambiar esos parámetros.

Preparar checklist de despliegue posterior: crear/configurar repo vendedores si no existe, GitHub Pages y CNAME en Hostinger para vendedores.passflow.space, HTTPS, URLs de retorno de Supabase Auth y OAuth si corresponde, CORS, migraciones y Edge Functions, coordinación de versiones y pruebas en entorno controlado. No ejecutar acciones externas de producción sin autorización. Plan de rollback no destructivo: deshabilitar UI/atribución nueva con flag o revert de código, conservar historial y columnas compatibles, nunca borrar ventas ni migraciones productivas como reacción automática.

**Definición de terminado:** un organizador puede crear un vendedor, compartir un código, el vendedor inicia sesión y vincula su cuenta, el organizador lo asigna a varios eventos, el vendedor comparte su enlace, un comprador paga con cualquiera de los métodos existentes, la venta confirmada se atribuye una sola vez y aparece con sus importes correctos en ambos paneles; si se acordó comisión se calcula y puede registrarse el pago externo. Todo ello sin comprometer las ventas normales, la seguridad ni la rama Prueba. Si falta cualquier parte, declarar implementación parcial y especificar el bloqueo.
