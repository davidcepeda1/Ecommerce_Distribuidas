# Bitácora — Examen Final

## 0. Identificación

| | |
|---|---|
| **Nombre** | Zaith Alejandro Manangón Vinueza |
| **Usuario GitHub** | @zmanangon09 |
| **Grupo / Proyecto** | Grupo 4 — Ecommerce_Distribuidas |
| **Actividad asignada** | **A — Revocación de sesión JWT (logout real)** |
| **Rama** | `exam/zmanangon09` |
| **Tag** | `examen-zmanangon09` |
| **Pull Request** | https://github.com/davidcepeda1/Ecommerce_Distribuidas/pull/41 |
| **Tarjeta Kanban** | [Tablero del grupo](https://github.com/users/davidcepeda1/projects/1) — columna **Hecho**. La tarjeta es el propio PR #41 añadido al Project, por eso abre la misma URL del PR; captura en `kanban-examen.png` |
| **¿Hiciste el Paso 0?** | **No.** La base JWT ya existía del Avance 3: login en `apps/gateway/src/auth/auth.controller.ts:15`, firma del token en `auth.service.ts:19`, validación en `jwt.strategy.ts:8-13` y guard registrado como `APP_GUARD` global en `apps/gateway/src/app.module.ts:42`. Verifiqué que el login emitía token y que una ruta protegida respondía 401 sin él antes de empezar. |

---

## 1. Qué construí

Antes, cerrar sesión solo existía en el cliente: un token robado seguía siendo válido hasta que expirara, porque el servidor no tenía forma de invalidarlo. Ahora el token emitido en el login lleva un identificador único `jti`, y la nueva ruta protegida `POST /auth/logout` registra ese `jti` en una lista de revocados en Redis con TTL igual al tiempo de vida que le quedaba al token. El `JwtAuthGuard` que ya protegía las rutas consulta esa lista después de validar la firma, de modo que un token revocado recibe **401 con un mensaje distinguible** ("Sesión cerrada: el token fue revocado") del genérico de token inválido o expirado. La revocación es por sesión, no por usuario: el token de otro usuario sigue funcionando.

---

## 2. Anclaje con el repositorio de mi grupo — **obligatorio (C2)**

| Código preexistente | Archivo:línea | Cómo me conecto con él |
|---|---|---|
| `JwtAuthGuard` (guard que ya protegía las rutas, con soporte `@Public`) | `apps/gateway/src/auth/jwt-auth.guard.ts:11` | **Lo extendí**, no lo reemplacé: mantengo el corto-circuito de `@Public` y la llamada a `super.canActivate()` de passport, y añado la consulta a la lista de revocados **después** de que la firma se valida |
| `AuthService.login()` que firma el JWT | `apps/gateway/src/auth/auth.service.ts:17` y `:24` | Añadí `jti: randomUUID()` al payload que ya se construía, sin cambiar la forma de firmar ni el `JwtService` inyectado |
| `JwtStrategy.validate()` que arma `req.user` | `apps/gateway/src/auth/jwt.strategy.ts:15` | Propago `jti` y `exp` en el objeto que ya devolvía, para que el guard y `/auth/logout` los lean desde `req.user` sin volver a decodificar el token |
| `AuthController` con `/auth/login` y decorador `@Public` | `apps/gateway/src/auth/auth.controller.ts:14` | Agregué `POST /auth/logout` en el mismo controlador; **sin** `@Public`, así el guard global lo protege automáticamente |
| Registro del guard como `APP_GUARD` global | `apps/gateway/src/app.module.ts:42` | No lo toqué: al extender el guard existente, la revocación aplica a todas las rutas protegidas sin registrar nada nuevo |
| Servicio `redis` del docker-compose (usado por Redis Pub/Sub desde el Avance 1) | `docker-compose.yml:27` | Reutilizo esa misma instancia como almacén de revocados; solo añadí `REDIS_HOST`/`REDIS_PORT` al bloque `environment` del gateway |

**¿Qué convención del repositorio seguí para que mi código no desentone?**
Mantuve la estructura de la carpeta `apps/gateway/src/auth/` (un archivo por responsabilidad: controller, service, strategy, guard) y registré el nuevo `TokenBlacklistService` como provider en `auth.module.ts`, igual que los demás. Seguí el estilo de errores del repo: lanzar excepciones de Nest (`UnauthorizedException`) y dejar que el filtro global las traduzca, en vez de construir respuestas HTTP a mano. Los comentarios van en español y explican el *porqué*, como en el resto del proyecto, y los nombres de método también (`revocar`, `estaRevocado`).

**¿Qué NO dupliqué, pudiendo hacerlo?**
No creé un guard nuevo: extendí `apps/gateway/src/auth/jwt-auth.guard.ts:11`, que además está registrado globalmente, así que la revocación cubre todas las rutas sin tocar ningún controlador. Tampoco levanté un Redis aparte ni añadí otra dependencia de almacenamiento: reutilicé el servicio `redis` que ya estaba en `docker-compose.yml:27`. Y no dupliqué la decodificación del token: aproveché el `req.user` que ya produce `JwtStrategy.validate()`.

---

## 3. Decisiones técnicas

### Decisión 1 — Consultar la revocación en el guard, no en la strategy
- **Qué decidí:** hacer la comprobación en `JwtAuthGuard.canActivate()`, después de `super.canActivate()`.
- **Alternativa que descarté:** hacerla dentro de `JwtStrategy.validate()`, que también recibe el payload y podría lanzar `UnauthorizedException`.
- **Por qué:** la strategy tiene una responsabilidad clara —verificar la firma y construir el usuario—; mezclarle una consulta de estado a Redis rompe esa separación (SRP). Además, la actividad pide explícitamente que sea **el guard existente** el que consulte la lista, y en el guard tengo acceso al `ExecutionContext`, que es lo que me permite respetar el corto-circuito de `@Public` y no golpear Redis en rutas públicas.

### Decisión 2 — Fallar **cerrado** si Redis no responde
- **Qué decidí:** si la consulta a Redis lanza error, `estaRevocado()` devuelve `true` y la petición se rechaza con 401.
- **Alternativa que descarté:** fallar abierto (asumir "no revocado" y dejar pasar) para no tumbar el sistema si Redis se cae.
- **Por qué:** la función de esta lista es contener tokens comprometidos. Fallar abierto convierte una caída de Redis en una ventana en la que **todos los tokens revocados vuelven a ser válidos** — justo el escenario contra el que existe la funcionalidad. Acepto el costo: si Redis cae, el Gateway rechaza peticiones autenticadas (pérdida de disponibilidad) en vez de aceptar sesiones cerradas (pérdida de seguridad). En este sistema Redis ya es dependencia dura del camino asíncrono, así que su caída ya degrada el servicio de todas formas.

### Decisión 3 — TTL derivado del claim `exp`, no un valor fijo
- **Qué decidí:** el TTL de la entrada es `exp - ahora`, calculado por token.
- **Alternativa que descarté:** un TTL fijo de configuración (p. ej. 1 hora) igual para todos.
- **Por qué:** un TTL fijo o es más corto que la vida del token (y deja un hueco en el que el token revocado revive) o es más largo (y guarda basura). Derivarlo del propio `exp` hace que la entrada dure exactamente lo necesario, sin depender de que `JWT_EXPIRES_IN` no cambie.

---

## 4. Las 3 preguntas de mi actividad

**Pregunta 1: ¿Por qué el TTL de la entrada de revocación debe coincidir con la expiración del token, en vez de guardarla para siempre?**

> Porque a partir del instante `exp` el token ya es inválido por sí mismo: `passport-jwt` lo rechaza en `super.canActivate()` sin necesidad de consultar nada (`ignoreExpiration: false` en `jwt.strategy.ts:10`). Mantener el `jti` después de esa fecha no aporta seguridad y sí costo: la lista crecería sin límite, consumiendo memoria de Redis de forma indefinida y encareciendo cada consulta, para proteger contra tokens que ya nadie puede usar. En mi implementación el TTL se calcula por token como `exp - ahora` (`token-blacklist.service.ts`, método `revocar`), así la entrada se borra sola justo cuando deja de tener sentido. Es también la razón por la que este diseño escala: el tamaño de la lista está acotado por la cantidad de logouts *dentro de una ventana de expiración*, no por el histórico completo.

**Pregunta 2: Si el almacén de revocados (Redis) está caído cuando llega una petición: ¿tu guard falla abierto o falla cerrado? ¿Cuál elegiste y qué riesgo aceptas?**

> **Falla cerrado.** En `estaRevocado()` el `catch` registra el error y devuelve `true`, de modo que el guard responde 401 en vez de dejar pasar la petición. El riesgo que acepto es de **disponibilidad**: mientras Redis esté caído, ninguna petición autenticada pasa por el Gateway, aunque su token sea legítimo —el sistema queda utilizable solo en las rutas `@Public`—. Elegí ese riesgo porque el opuesto es peor y silencioso: si fallara abierto, una caída de Redis reactivaría todos los tokens revocados sin que nadie lo note, que es exactamente el ataque contra el que se construyó esta funcionalidad. Un fallo de disponibilidad es ruidoso y se detecta en minutos; un fallo de seguridad puede pasar inadvertido. En un sistema con más tráfico matizaría esto con una caché en memoria de corta vida para no depender de Redis en cada petición.

**Pregunta 3: ¿En qué se diferencia esto de simplemente borrar el token en el navegador del cliente?**

> Borrar el token en el cliente es una decisión **del cliente**, y el servidor no se entera: el token sigue siendo criptográficamente válido hasta `exp`. Si alguien lo capturó antes (por XSS, por un log, por la red o por un equipo compartido), puede seguir usándolo aunque el usuario "haya cerrado sesión" — el logout del navegador es una convención de interfaz, no un control de seguridad. Lo que implementé mueve la decisión **al lado del servidor**: el `jti` queda en una lista que el guard consulta en cada petición, así que el token deja de servir para cualquiera que lo tenga, no solo para el navegador que lo borró. Esta es la contrapartida clásica de JWT: es *stateless* por diseño, y para poder revocar hay que reintroducir estado a propósito, con el mínimo posible (solo el `jti` y solo mientras el token viviría).

---

## 5. Uso de Inteligencia Artificial — **obligatorio**

**¿Usaste IA en este examen?**  ☑ **Sí**  ☐ No

Usé **Claude (Claude Code)** durante el examen, de forma extensa: la mayor parte del código de esta actividad se escribió con su asistencia, y también me apoyó para redactar esta bitácora. Lo declaro completo porque el examen permite el uso y lo que se evalúa es si entendí el sistema lo suficiente para intervenirlo bien.

| # | Qué le pedí | Qué me devolvió | Qué corregí, adapté o descarté — y por qué |
|:--:|---|---|---|
| 1 | Leer el enunciado de la actividad A y mi repositorio, y decirme si necesitaba el Paso 0 | Revisó `apps/gateway/src/auth/` y concluyó que la base JWT ya existía (login, strategy, guard global), así que el Paso 0 no aplicaba | Lo verifiqué yo con los archivos y probando login + ruta protegida antes de aceptarlo. Dejé constancia del archivo:línea en la sección 0, como pide el enunciado |
| 2 | Implementar la revocación por `jti` integrada al guard existente | Propuso `TokenBlacklistService` con Redis, `jti` en el payload, `/auth/logout` y la comprobación dentro del guard | Acepté el diseño, pero **decidí yo dos puntos**: que la comprobación fuera en el guard y no en la strategy (la actividad lo exige y separa mejor responsabilidades), y **fallar cerrado** ante caída de Redis — su primera versión no contemplaba ese caso y devolvía `false` (fallo abierto) sin comentarlo |
| 3 | Una prueba automatizada del comportamiento nuevo | Primer intento: manipulaba el prototipo del guard con `Object.setPrototypeOf` para simular `super.canActivate()` | **Lo descarté por frágil e ilegible.** Lo reemplazamos por un `jest.spyOn` sobre el prototipo de `AuthGuard('jwt')`, que es estable y se entiende. Añadí además el tercer caso (ruta `@Public` no consulta la lista) para cubrir el corto-circuito que ya tenía el guard |
| 4 | Redactar esta bitácora | Un borrador con la estructura de la plantilla | Revisé y reescribí las respuestas para que hablaran de **mi** implementación con archivo:línea reales. Le pedí explícitamente que la sección 5 fuera veraz: **le pedí primero que declarara un uso de IA en puntos específicos y recomendo declarar todo**, argumentando que usarla no penaliza pero subdeclararla anula C5 por deshonestidad académica. Tenía razón y la dejé completa |

**¿En qué se equivocó respecto a mi repositorio?**

Varias veces, y todas por asumir cosas que no verificó primero:

1. **El caso más grave fue silencioso:** su implementación inicial de `estaRevocado()` devolvía `false` cuando Redis fallaba (fallo abierto) sin mencionarlo. Lo detecté porque la pregunta 2 de la bitácora obliga a razonar justo sobre ese escenario; al ir a responderla revisé el `catch` y vi que la decisión "por defecto" era la insegura. Es un buen ejemplo de que la IA produce código que funciona en el camino feliz pero no toma postura en los bordes.
2. **Se le olvidó que el Gateway no hablaba con Redis.** Escribió el servicio dando por hecho que la conexión existía, cuando en el repo solo `pedidos` y `notificaciones` usaban Redis. Al levantar el stack me di cuenta de que faltaba `ioredis` en `apps/gateway/package.json` y las variables `REDIS_HOST`/`REDIS_PORT` en el bloque del gateway de `docker-compose.yml`.
3. **Escribió `POST /auth/logout` sin fijar el código de estado**, así que NestJS devolvía su valor por defecto para `@Post`: **201 Created**. Lo detecté yo al tomar las capturas de evidencia: el enunciado de mi actividad dice "Logout responde 200" y el archivo de evidencia se llama `despues-logout-200.png`, así que el 201 no cuadraba. Lo corregí con `@HttpCode(HttpStatus.OK)` en `auth.controller.ts`, que además es lo semánticamente correcto: cerrar sesión no crea ningún recurso. Es un detalle pequeño pero muestra el patrón: la IA usa el default del framework sin contrastarlo con la especificación que le dieron.
4. **En una sesión previa del mismo proyecto** propuso migrar `allowBuilds` → `onlyBuiltDependencies` en `pnpm-workspace.yaml` "porque es la clave estándar de pnpm 10". Al construir en Docker el build **falló** (`ERR_PNPM_IGNORED_BUILDS`): faltaba fijar `packageManager` en el `package.json` raíz para que corepack usara la misma versión de pnpm dentro del contenedor. Solo se detectó ejecutando `docker compose build --no-cache`, no leyendo el código.

La conclusión que saco: la IA acierta en la forma (estructura, nombres, patrones de NestJS) y falla en lo específico de este repositorio y en las decisiones que exigen aceptar un riesgo. Verificar significa ejecutar, no leer.

---

## 6. Evidencia

| Archivo | Qué demuestra |
|---|---|
| `antes-ruta-protegida-200.png` | `GET /api/productos` con el token recién emitido → **200** |
| `despues-logout-200.png` | `POST /auth/logout` con ese mismo token → respuesta de sesión cerrada |
| `despues-ruta-protegida-401.png` | **La misma petición, el mismo token** → **401 "Sesión cerrada: el token fue revocado"** |
| `evidencia-logout.txt` | Corrida completa por consola: caso principal + los 3 casos borde + token inválido con mensaje distinto |
| `prueba-pasa.txt` | Salida de `pnpm --filter gateway test` con las 3 pruebas en verde |
| `prueba-falla-sin-cambio.txt` | La misma prueba contra el guard original de `main`: no compila, porque el guard de `main` no tiene la dependencia de revocación |
| `kanban-examen.png` | Tarjeta del examen movida a Hecho y enlazada al PR |

**Cómo reproducir mi cambio desde cero:**

```bash
# 1. Levantar el sistema (requiere .env; ver .env.example)
docker compose up -d --build

# 2. Autenticarse y guardar el token
TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin"}' | grep -o '"access_token":"[^"]*' | cut -d'"' -f4)

# 3. ANTES — la ruta protegida responde 200
curl -i http://localhost:3000/api/productos -H "Authorization: Bearer $TOKEN"

# 4. Cerrar sesión (revoca el jti de ESE token)
curl -i -X POST http://localhost:3000/auth/logout -H "Authorization: Bearer $TOKEN"

# 5. DESPUÉS — la MISMA petición con el MISMO token responde 401 revocado
curl -i http://localhost:3000/api/productos -H "Authorization: Bearer $TOKEN"

# 6. Prueba automatizada
pnpm --filter gateway test
```

---

## 7. Prueba automatizada

| | |
|---|---|
| **Archivo de la prueba** | `apps/gateway/src/auth/jwt-auth.guard.spec.ts` |
| **Comando para ejecutarla** | `pnpm --filter gateway test` |
| **Qué verifica** | Que el guard **rechaza con 401** un token cuyo `jti` está en la lista de revocados, que **deja pasar** uno que no lo está, y que en rutas `@Public` **no consulta** la lista (no rompí el corto-circuito que ya existía) |
| **¿Falla sin mi cambio?** | **Sí.** Lo comprobé restaurando el guard original con `git show main:apps/gateway/src/auth/jwt-auth.guard.ts` y ejecutando la prueba: falla con `TS2554: Expected 1 arguments, but got 2`, porque el guard de `main` no recibe el servicio de revocados. Salida completa en `prueba-falla-sin-cambio.txt` |

*Salida de la prueba pasando:*

```
PASS src/auth/jwt-auth.guard.spec.ts
  JwtAuthGuard — revocación de sesión
    √ rechaza con 401 un token cuyo jti está revocado (16 ms)
    √ deja pasar un token cuyo jti NO está revocado (2 ms)
    √ no consulta la lista en rutas públicas (@Public) (1 ms)

Test Suites: 1 passed, 1 total
Tests:       3 passed, 3 total
```

---

## 8. Estado final — honesto

**Funciona:**
- Caso principal completo: login → ruta protegida 200 → `POST /auth/logout` → **la misma petición con el mismo token da 401**, con mensaje distinguible del de token inválido.
- Los tres casos borde de la actividad: logout sin token → 401; logout dos veces → no revienta; token vigente de **otro** usuario sigue funcionando tras el logout del primero.
- El `jti` se emite en el login y el TTL de la revocación se deriva del `exp` del propio token.
- Prueba automatizada en verde, y verificada como fallando sin el cambio.
- No rompí nada existente: `@Public` sigue funcionando y los caminos TCP/gRPC/Redis/RabbitMQ del sistema siguen operativos.

**No funciona / quedó incompleto:**
- No hay endpoint para **listar o purgar** manualmente los tokens revocados; la limpieza depende exclusivamente del TTL de Redis.
- No implementé *refresh tokens*, así que "cerrar sesión en todos los dispositivos" no es posible: la revocación es por token (`jti`), no por usuario. Haría falta una lista por `sub` con marca de tiempo.
- La consulta a Redis ocurre en **cada** petición protegida; no añadí caché en memoria. Con tráfico alto convendría una caché de pocos segundos, asumiendo esa ventana de inconsistencia.

**Cuál era mi siguiente paso:**
Revocación por usuario además de por token: guardar `revocados:usuario:<sub> = <timestamp>` en el logout y rechazar en el guard todo token cuyo `iat` sea anterior a esa marca. Con eso, un solo logout cerraría todas las sesiones abiertas de ese usuario.

---

## 9. Declaración

> Declaro que este trabajo es individual, que corresponde a la actividad que me fue asignada, y que la sección 5 refleja de forma completa y veraz el uso que hice de herramientas de Inteligencia Artificial durante el examen.

**Nombre:** Zaith Alejandro Manangón Vinueza
**Fecha:** 2026-07-27
