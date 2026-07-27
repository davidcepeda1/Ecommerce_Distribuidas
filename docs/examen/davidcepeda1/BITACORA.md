# Bitácora — Examen Final

---

## 0. Identificación

| | |
|---|---|
| **Nombre** | David Gustavo Cepeda Salguero |
| **Usuario GitHub** | @davidcepeda1 |
| **Grupo / Proyecto** | Grupo 4 — Ecommerce · `davidcepeda1/Ecommerce_Distribuidas` |
| **Actividad asignada** | D — Observabilidad con contexto en un microservicio (variante: mi repo ya tenía Sentry en los 4 servicios) |
| **Rama** | `exam/davidcepeda1` |
| **Tag** | `examen-davidcepeda1` |
| **Pull Request** | https://github.com/davidcepeda1/Ecommerce_Distribuidas/pull/40 |
| **Tarjeta Kanban** | https://github.com/users/davidcepeda1/projects/1/views/1 — tarjeta "Examen Final — Actividad D: Observabilidad con contexto (Sentry en Productos)", en Hecho, enlazada al PR #40 |
| **¿Hiciste el Paso 0?** | No — Sentry ya existía inicializado en `apps/productos/src/main.ts:10` (y en los otros 3 servicios) desde el Avance 3, antes de empezar esta actividad. |

---

## 1. Qué construí

Mi repositorio ya inicializaba Sentry en los 4 microservicios, pero el filtro de excepciones de Productos (`rpc-exception.filter.ts`) nunca llamaba a `Sentry.captureException`: solo logueaba el error por consola. El README afirmaba "Sentry integrado en todos los microservicios", pero un error real en Productos nunca llegaba al panel. Cerré esa brecha real: ahora el filtro de Productos captura toda excepción no controlada con tags (`service`, `transport`, `request_id`) y contexto. Además unifiqué el mismo convenio de tags en los otros 3 puntos de captura que ya existían (Pedidos, Gateway, Notificaciones), y agregué un `request_id` generado en el Gateway que viaja dentro del payload TCP/evento hasta Productos y Notificaciones, para poder correlacionar un error con la petición que lo originó. También agregué redacción de headers sensibles (`Authorization`, `cookie`) antes de enviar cualquier evento a Sentry.

---

## 2. Anclaje con el repositorio de mi grupo — **obligatorio (C2)**

| Código preexistente | Archivo:línea | Cómo me conecto con él |
|---|---|---|
| Filtro RPC de Productos (nunca llamaba a Sentry) | `apps/productos/src/rpc-exception.filter.ts:11` (clase `RpcExceptionFilter`) | Extendí su método `catch()` para invocar un nuevo método privado `capturarEnSentry()`. No creé un filtro nuevo. |
| Inicialización de Sentry ya condicional a `SENTRY_DSN` | `apps/productos/src/main.ts:10` (`Sentry.init(...)`) | Añadí la opción `beforeSend` al mismo objeto de configuración, sin tocar la condición `if (process.env.SENTRY_DSN)` que ya existía. |
| Filtro HTTP del Gateway (ya capturaba, sin tags) | `apps/gateway/src/microservice-exception.filter.ts:11` (clase `MicroserviceExceptionFilter`), llamadas en línea 30 (rama gRPC) y 40 (rama genérica) | Reemplacé las 2 llamadas sueltas a `Sentry.captureException` por `capturarEnSentry()`, un método nuevo que envuelve la misma llamada con tags/contexto. |
| Filtro RPC de Pedidos y controller de Notificaciones (ya capturaban, sin tags) | `apps/pedidos/src/rpc-exception.filter.ts:11` y `apps/notificaciones/src/notificaciones.controller.ts:7` | Mismo patrón: extendí sus llamadas existentes a `Sentry.captureException` con el mismo convenio de tags que usé en Productos. |
| Endpoint `POST /api/pedidos` ya existente | `apps/gateway/src/app.controller.ts:42` | Generé el `request_id` ahí (`randomUUID()`) y lo agregué al payload que ya se enviaba por TCP, sin cambiar la forma del DTO validado. |
| Publicación del evento `pedido.creado` ya existente | `apps/pedidos/src/pedidos.service.ts:59` (`this.eventosClient.emit(...)`) | Agregué el campo `requestId` al objeto que ya se publicaba, sin tocar el resto de su estructura. |

**¿Qué convención del repositorio seguí para que mi código no desentone?**
Nombres de métodos en español, como el resto del repo (`verificarYReservarStock`, `crearAsync`, etc.) — por eso `capturarEnSentry`, no `captureInSentry`. Mantuve el manejo de errores centralizado en Exception Filters para Pedidos/Productos/Gateway (nada de try/catch disperso en controllers), y seguí el patrón try/catch que Notificaciones ya usaba en sus `@EventPattern` (no tiene filtro global porque NestJS no soporta filtros de excepción para eventos, así que ese servicio ya manejaba errores distinto — respeté esa diferencia en vez de forzar una unificación que no aplica a su transporte).

**¿Qué NO dupliqué, pudiendo hacerlo?**
No creé un segundo `ExceptionFilter` en ningún servicio: extendí los 3 que ya existían (`RpcExceptionFilter` de Productos y Pedidos, `MicroserviceExceptionFilter` del Gateway) y los 2 handlers de Notificaciones. Tampoco creé una librería compartida (`libs/observability`) para no repetir el helper `capturarEnSentry` 4 veces: como las 4 apps son paquetes de pnpm-workspace independientes sin ningún `libs/` compartido en este repo, introducir uno hubiera sido una reorganización del monorepo fuera del alcance de mi actividad — decidí que repetir el mismo patrón, anclado a cada filtro ya existente, era menos invasivo que refactorizar la estructura del workspace.

---

## 3. Decisiones técnicas

### Decisión 1
- **Qué decidí:** propagar el `request_id` agregando un campo opcional `requestId?: string` a los DTOs ya existentes (`CreatePedidoDto` en Gateway/Pedidos, `VerificarStockDto` en Productos) y viajando dentro del mismo payload TCP.
- **Alternativa que descarté:** usar `@Ctx() context: TcpContext` en cada handler para leer metadata "nativa" del transporte, o envolver todas las llamadas TCP existentes en un sobre genérico `{ data, meta }`.
- **Por qué:** `TcpContext` de `@nestjs/microservices` no garantiza la misma API de metadata enriquecida en TCP/Redis/RMQ que sí tiene gRPC, y envolver todas las llamadas TCP hubiera obligado a tocar handlers y DTOs que no son parte de mi actividad — justo lo que la regla 3 del examen prohíbe ("no toques el trabajo de tus compañeros"). Extender el DTO con un campo opcional es el cambio de menor superficie que logra el mismo resultado.

### Decisión 2
- **Qué decidí:** en el contexto de Sentry solo expongo `Object.keys(data)` (los nombres de las claves del payload), nunca sus valores.
- **Alternativa que descarté:** capturar el payload completo como contexto para tener más detalle al depurar.
- **Por qué:** la actividad exige explícitamente que no viajen datos sensibles a Sentry (punto 5 de "Qué construir"). Como no controlo qué campos tendrá cada DTO en el futuro, la opción segura por defecto es no enviar valores — si alguien agrega un campo con datos personales al DTO, seguirá sin filtrarse a Sentry sin que yo tenga que acordarme de excluirlo a mano.

---

## 4. Las 3 preguntas de mi actividad

**Pregunta 1:** ¿Por qué la inicialización debe ser no-op cuando no hay DSN en vez de fallar al arrancar?

> Porque Sentry es una herramienta de observabilidad, no una dependencia del dominio: si `Sentry.init()` fallara sin DSN, cualquier desarrollador que clone el repo sin configurar Sentry (la mayoría, en desarrollo local) no podría levantar ni un solo microservicio, aunque toda la lógica de negocio (TCP, Redis, gRPC, RabbitMQ) funcione perfectamente sin él. Esta condición ya existía en mi repo (`if (process.env.SENTRY_DSN) { Sentry.init(...) }` en los 4 `main.ts`) antes de mi actividad; yo la respeté y solo extendí el objeto de configuración que va adentro del `if`, sin tocar la condición.

**Pregunta 2:** ¿Qué información nunca debe llegar a Sentry desde un sistema con datos de usuarios, y qué hiciste concretamente para impedirlo?

> Contraseñas, tokens JWT, headers `Authorization`/`Cookie`, y cualquier dato personal identificable. Concretamente: (1) agregué un `beforeSend` a los 4 `Sentry.init()` que elimina `authorization` y `cookie` de `event.request.headers` antes de que el evento salga del proceso — esto es relevante sobre todo en el Gateway, que es quien recibe el JWT en cada petición protegida por `JwtAuthGuard`. (2) En el contexto RPC/evento de cada filtro, solo registro `Object.keys(data)` (los nombres de los campos), nunca sus valores, así que aunque un DTO futuro cargue un dato sensible, no se filtra a Sentry por accidente.

**Pregunta 3:** ¿Qué diferencia hay entre un tag y un contexto en Sentry, y por qué elegiste precisamente esos tags?

> Los tags son pares clave-valor indexados que Sentry usa para buscar y agrupar eventos (por ejemplo, filtrar "todos los errores de `service:productos`"); el contexto es un objeto más rico adjunto al evento, útil para inspeccionar el detalle de un evento puntual pero no pensado para búsquedas masivas. Elegí `service`, `transport` y `request_id` como tags porque son exactamente los tres ejes por los que alguien investigando un incidente querría filtrar: qué microservicio falló, por qué canal llegó la petición, y —lo más importante para esta actividad— poder buscar "todos los eventos de esta petición específica" a través de los 4 servicios usando el mismo `request_id`. El detalle del payload (claves del `data`, la ruta HTTP) lo dejé en `context`, porque ahí sí quiero verlo al abrir un evento puntual, pero no necesito buscar por él.

---

## 5. Uso de Inteligencia Artificial — **obligatorio**

**¿Usaste IA en este examen?** ☒ Sí ☐ No

| # | Qué le pedí | Qué me devolvió | Qué corregí, adapté o descarté — y por qué |
|:--:|---|---|---|
| 1 | Diagnosticar si mi actividad D debía ser "instrumentar desde cero" o la "variante" del enunciado, revisando el estado real de Sentry en las 4 apps. | Identificó que `apps/productos/src/rpc-exception.filter.ts` inicializaba Sentry en `main.ts` pero su filtro nunca llamaba a `captureException`, y que ningún filtro tenía tags/contexto. | Verifiqué el diagnóstico yo mismo con `grep -rn "Sentry\."` antes de aceptarlo. Decidí yo el alcance final: propagar `request_id` entre los 4 servicios (Gateway→Pedidos→Productos→Notificaciones), más de lo mínimo que pedía la actividad (2 servicios). |
| 2 | Diseñar cómo propagar un id de correlación entre Gateway→Pedidos→Productos sin romper los DTOs ya validados. | Propuso usar `@Ctx() context: TcpContext` para leer el nombre del `MessagePattern` automáticamente como parte del contexto. | Descarté esa opción: `TcpContext.getPattern()` no está garantizado igual en TCP/Redis/RMQ, y hubiera obligado a tocar la firma de handlers fuera de mi actividad. Opté por extender el DTO con un campo opcional `requestId?: string`. |
| 3 | Generar la prueba de Jest para el filtro de Productos (no había Jest configurado en el repo). | Un test que mockea `@sentry/node` y verifica que `withScope`/`captureException` se llaman con los tags esperados. | Yo mismo comprobé manualmente que el test fallaba contra el filtro original: restauré temporalmente el código previo con `git show 0a6b5c0:apps/productos/src/rpc-exception.filter.ts` y corrí `pnpm test`, confirmando 2/2 fallos antes de aceptar el test como válido. |

**¿En qué se equivocó respecto a mi repositorio?**
La IA generó un test de Jest que usa `jest.mock('@sentry/node', ...)` — un mock completo del módulo, que verifica la lógica del filtro pero **no envía nada real a Sentry**. Al principio no fue explícito sobre esa diferencia; yo mismo pregunté "¿con esto se envió algo a Sentry o no?" y ahí se aclaró que el test unitario y la evidencia real del panel son dos cosas distintas. Si no hubiera preguntado, pude haber asumido incorrectamente que la prueba de Jest ya era suficiente evidencia de que el sistema captura errores en producción, cuando en realidad tuve que levantar Docker con mi DSN real y provocar un error real para conseguir la evidencia del panel que pide la actividad.

---

## 6. Evidencia

| Archivo | Qué demuestra |
|---|---|
| `antes-error-sin-captura.txt` | Log de consola del mismo error (`invalid input syntax for type uuid`) disparado contra el filtro **original**: se ve el stack trace pero ninguna llamada a Sentry. |
| `despues-panel-sentry.png` | El evento real en el panel de Sentry (`ECOMMERCE-1`) tras aplicar el fix, con el mismo tipo de error. |
| `despues-tags-contexto.png` | Tags reales del evento: `service=productos`, `transport=tcp`, `request_id=sin-correlacion` (correcto: este caso se disparó vía `GET /api/productos/:id`, que no pasa por `crearPedido()` y por tanto no genera un `request_id`). |
| `despues-test-pasa.txt` | Salida de `pnpm test` en `apps/productos`, con las 2 pruebas pasando. |

**Cómo reproducir mi cambio desde cero:**

```bash
# 1. Configurar SENTRY_DSN real en .env (no está en el repo, ver .env.example)
docker compose up -d --build

# 2. Login para obtener un token (rutas protegidas por JWT desde el Avance 3)
TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin"}' \
  | node -e "process.stdin.once('data', d => console.log(JSON.parse(d).access_token))")

# 3. Provocar un error real no controlado en Productos (UUID inválido)
curl -s -w "\nHTTP status: %{http_code}\n" \
  http://localhost:3000/api/productos/no-es-un-uuid-valido \
  -H "Authorization: Bearer $TOKEN"

# 4. Revisar sentry.io -> proyecto ECOMMERCE-1 -> issue "invalid input syntax for type uuid"
#    Debe verse: service=productos, transport=tcp, request_id
```

---

## 7. Prueba automatizada

| | |
|---|---|
| **Archivo de la prueba** | `apps/productos/src/rpc-exception.filter.spec.ts` |
| **Comando para ejecutarla** | `cd apps/productos && pnpm test` |
| **Qué verifica** | Que `RpcExceptionFilter.catch()` llama a `Sentry.withScope`/`Sentry.captureException` con los tags `service=productos`, `transport=tcp` y el `request_id` correcto tomado del payload (o `'sin-correlacion'` si no viene). |
| **¿Falla sin mi cambio?** | Sí — lo comprobé restaurando temporalmente el filtro original (`git show 0a6b5c0:apps/productos/src/rpc-exception.filter.ts`), corriendo `pnpm test` (2/2 pruebas fallaron con "Expected number of calls: 1, Received: 0"), y luego restaurando mi fix y confirmando que las 2 pasan. |

*Salida de la prueba pasando (ver también `despues-test-pasa.txt`):*

```
PASS src/rpc-exception.filter.spec.ts
  RpcExceptionFilter (Productos)
    ✓ captura en Sentry una excepción no controlada, con service=productos y el request_id del payload (9 ms)
    ✓ etiqueta request_id como "sin-correlacion" cuando el payload no lo trae (1 ms)

Test Suites: 1 passed, 1 total
Tests:       2 passed, 2 total
```

---

## 8. Estado final — honesto

**Funciona:**
- El filtro de Productos captura excepciones no controladas a Sentry con tags reales, verificado con un evento real en el panel (`despues-panel-sentry.png`, `despues-tags-contexto.png`).
- Los 4 servicios (Productos, Pedidos, Gateway, Notificaciones) comparten el mismo convenio de tags/contexto/breadcrumb.
- `beforeSend` redacta `authorization`/`cookie` en los 4 servicios (verificado por lectura de código; no disparé un error HTTP con ese header presente para confirmarlo en un evento real).
- La prueba automatizada falla sin el cambio y pasa con él, verificado manualmente en ambos sentidos.

**No funciona / quedó incompleto:**
- No conseguí evidencia visual de un `request_id` **real** (distinto de `'sin-correlacion'`) llegando hasta Productos o Notificaciones en el panel de Sentry. Mi único error real disparado usó `GET /api/productos/:id`, que no pasa por `crearPedido()` (ahí es donde se genera el `request_id`). El código que propaga el id está implementado y compila, pero la cadena completa Gateway→Pedidos→Productos con un `request_id` no vacío no tiene una captura de pantalla que lo confirme end-to-end.
- No toqué `apps/productos/src/productos-grpc.controller.ts`: su `catch` genérico convierte cualquier error (no solo "no encontrado") en `NOT_FOUND`, lo cual es un problema relacionado pero distinto al que ataqué (mi anclaje es el filtro TCP, no el gRPC). Lo dejo documentado como hallazgo, no como parte de esta actividad.

**Cuál era mi siguiente paso:**
Forzar un error no controlado dentro del camino síncrono `POST /api/pedidos` (por ejemplo, rompiendo temporalmente la conexión a la base de datos de Productos a mitad de una petición con un `request_id` conocido) para capturar en el panel un evento con ese `request_id` real, confirmando la correlación completa entre los 3 servicios con el mismo id.

> Declarar con precisión lo que no terminaste **conserva** los puntos de C2, C3, C4 y C5. Presentar como terminado algo que no funciona los pone en riesgo todos.

---

## 9. Declaración

> Declaro que este trabajo es individual, que corresponde a la actividad que me fue asignada, y que la sección 5 refleja de forma completa y veraz el uso que hice de herramientas de Inteligencia Artificial durante el examen.

**Nombre:** David Gustavo Cepeda Salguero
**Fecha:** 27 de julio de 2026
