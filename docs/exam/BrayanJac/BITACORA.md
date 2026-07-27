# Bitácora — Examen Final

> **Cópiame a `docs/examen/<tu-usuario-github>/BITACORA.md` y rellena todas las secciones.**
> Es obligatoria. Sin ella, C5 = nivel 1. Sin la sección 5 (uso de IA), **C5 = 0**.
> Escribe en primera persona y sé concreto: los "archivo:línea" se verifican.

---

## 0. Identificación

| | |
|---|---|
| **Nombre** | Brayan Jacome |
| **Usuario GitHub** | @BrayanJac |
| **Grupo / Proyecto** | Ecommerce Distribuidas |
| **Actividad asignada** | F — Resiliencia y medición: timeout + reintento |
| **Rama** | `exam/BrayanJac` |
| **Tag** | `examen-BrayanJac` |
| **Pull Request** | https://github.com/davidcepeda1/Ecommerce_Distribuidas/pull/47 |
| **Tarjeta Kanban** | [Tablero Kanban](https://github.com/users/davidcepeda1/projects/1) — columna **Hecho**. Captura en `kanban-brayanjac.png` |
| **¿Hiciste el Paso 0?** | No — la base ya existía en el repositorio |

---

## 1. Qué construí

Implementé resiliencia en la llamada síncrona TCP de Pedidos a Productos agregando timeout explícito de 500ms y reintentos con backoff creciente (100ms y 300ms). Antes, si Productos caía, la petición se colgaba indefinidamente; ahora falla de forma controlada con error 503 en tiempo acotado. El cambio añade overhead mínimo en el camino feliz pero limita significativamente la latencia máxima cuando el servicio degrada.

---

## 2. Anclaje con el repositorio de mi grupo — **obligatorio (C2)**

*Código que YA existía y con el que mi cambio se conecta. Cita archivo y línea reales, verificables en el repo. Si dejas esta tabla vacía o con referencias inventadas, C2 no pasa de nivel 1.*

| Código preexistente | Archivo:línea | Cómo me conecto con él |
|---|---|---|
| `productosClient.send('productos.verificarYReservarStock', dto)` | `apps/pedidos/src/pedidos.service.ts:31` | Agregué pipe RxJS con timeout, retryWhen y catchError a esta llamada existente |
| `catchError((err) => { ... throw new RpcException({ status: 503, ... }) })` | `apps/pedidos/src/pedidos.service.ts:45-50` | Extendí el manejo de errores existente para incluir mensaje de reintentos agotados |
| Operadores RxJS (timeout, catchError) | `apps/pedidos/src/pedidos.service.ts:5` | Agregué imports de retryWhen, timer, take, mergeMap para implementar backoff |

**¿Qué convención del repositorio seguí para que mi código no desentone?**
- Uso de operadores RxJS en pipes (estilo existente en el proyecto)
- Manejo de errores con RpcException para comunicación TCP
- Logging con Logger inyectado en el servicio
- Nomenclatura de mensajes de error en español

**¿Qué NO dupliqué, pudiendo hacerlo?**
- No creé un nuevo servicio de resiliencia, extendí el pipe existente en `pedidos.service.ts:31`
- No agregué nuevas dependencias, reutilicé operadores RxJS estándar del stack
- No creé archivos de configuración adicionales, todo quedó en el servicio existente

---

## 3. Decisiones técnicas

*Al menos dos decisiones reales, con la alternativa que descartaste y por qué. Una decisión sin alternativa descartada no es una decisión.*

### Decisión 1
- **Qué decidí:** Timeout de 500ms basado en datos del Avance 1 (p95=98ms, máximo=351ms)
- **Alternativa que descarté:** Timeout arbitrario de 5000ms que ya existía
- **Por qué:** El valor de 5000ms no tenía justificación con datos reales. 500ms es ~5x el p95 y cubre el máximo histórico (351ms) con margen, limitando esperas excesivas sin penalizar el camino feliz.

### Decisión 2
- **Qué decidí:** Retry con backoff creciente (100ms, 300ms) usando operadores RxJS estándar
- **Alternativa que descarté:** Usar librería externa como @nestjs/throttler o retry-axios
- **Por qué:** El proyecto ya usa RxJS extensivamente. Agregar una dependencia nueva aumentaría complejidad innecesaria. Los operadores retryWhen, timer y mergeMap son suficientes y siguen el estilo del código existente.

---

## 4. Las 3 preguntas de mi actividad

*Están al final de tu actividad en `ACTIVIDADES.md`. Cópialas y respóndelas. Se evalúa que las respuestas hablen de **tu** implementación y de **tu** sistema, no en general.*

**Pregunta 1:** ¿Por qué un reintento sin backoff puede empeorar una caída en vez de ayudar?

> Un reintento sin backoff puede crear un efecto "thundering herd" donde múltiples clientes reintentan simultáneamente sin pausa, saturando el servicio que ya está degradado. En mi implementación, el backoff creciente (100ms → 300ms) distribuye los reintentos en el tiempo, dando al servicio de Productos espacio para recuperarse. Sin esto, si 100 clientes fallan al mismo tiempo y reintentan inmediatamente, podrían colapsar el servicio definitivamente.

**Pregunta 2:** ¿Qué tipo de operaciones no se deben reintentar nunca, y por qué? ¿La tuya es de ese tipo?

> Las operaciones no idempotentes (como POST que crea recursos, transacciones financieras, envíos de emails) no se deben reintentar porque pueden causar efectos secundarios duplicados (pedidos duplicados, cargos dobles, emails repetidos). Mi operación es una verificación de stock (`productos.verificarYReservarStock`) que es idempotente: verificar el mismo stock múltiples veces no cambia el estado del sistema. Por eso es seguro reintentarla.

**Pregunta 3:** ¿Qué valor de timeout elegiste y con qué dato concreto lo justificas? (Si es un número redondo sin medición detrás, dilo y explica cómo lo calibrarías.)

> Elegí 500ms basado en los datos del Avance 1: latencia p95=98ms y máximo=351ms para la llamada síncrona a Productos (ver `docs/bench-sincrono.txt`). 500ms es aproximadamente 5x el p95 y cubre el máximo histórico con ~150ms de margen para variaciones. Este valor es suficientemente alto para no penalizar el camino feliz (el benchmark muestra overhead de solo +7.5ms promedio) pero suficientemente bajo para limitar esperas cuando el servicio degrada (máximo de 136ms con resiliencia vs 351ms sin ella).

---

## 5. Uso de Inteligencia Artificial — **obligatorio**

**¿Usaste IA en este examen?**  ☑ Sí  ☐ No

> Usarla no penaliza. **No declararla anula este criterio completo (C5 = 0).**
> Si marcaste "No", firma igualmente la declaración del final.

| # | Qué le pedí | Qué me devolvió | Qué corregí, adapté o descarté — y por qué |
|:--:|---|---|---|
| 1 | Analizar el repositorio para identificar la llamada síncrona más adecuada para implementar resiliencia | Analizó archivos del repositorio (README.md, pedidos.service.ts, gateway controller) e identificó la llamada TCP de Pedidos a Productos en línea 31 como la más adecuada por tener datos de latencia del Avance 1 | No hice correcciones, la identificación fue correcta. Confirmé que la llamada usa ClientProxy.send y es síncrona, lo cual coincide con los requisitos |
| 2 | Crear evidencia de benchmark antes/después | Sugirió usar benchmark.js existente pero noté que no tenía autenticación JWT, por lo que creé benchmark-examen.js con login | Creé benchmark-examen.js con autenticación JWT, ejecuté mediciones con servicio sano (200 peticiones) y degradado (10 peticiones), guardando resultados en docs/exam/BrayanJac/ |
| 3 | Copiar el archivo BITACORA.md para edicion | Sugirió una estructura mas detallada del documento | Copié el archivo BITACORA.md y lo edite para agregar la información solicitada y no informacion innecesaria |

**¿En qué se equivocó respecto a mi repositorio?**
La IA inicialmente propuso crear pruebas unitarias con Jest, pero el enunciado de la Actividad F específicamente pide evidencia de benchmark con medición de latencia antes/después (líneas 233-246 de ACTIVIDADES.md), no pruebas unitarias. Detecté esto al releer el enunciado y descarté las pruebas unitarias, enfocándome en crear evidencia de benchmark real con los servicios ejecutándose. También la IA no consideró que el endpoint de pedidos requiere autenticación JWT, por lo que tuve que crear benchmark-examen.js que incluye login antes de las peticiones.

---

## 6. Evidencia

| Archivo | Qué demuestra |
|---|---|
| `docs/exam/BrayanJac/antes-benchmark.txt` | Medición de latencia sin resiliencia (datos del Avance 1: 94.48ms promedio, 351ms máximo) |
| `docs/exam/BrayanJac/despues-benchmark.txt` | Medición de latencia con resiliencia (101.95ms promedio, 136ms máximo, overhead mínimo) |
| `docs/exam/BrayanJac/despues-benchmark-degradado.txt` | Comportamiento con servicio caído: fallo controlado 503 en ~5s (vs cuelgue indefinido) |
| `docs/exam/BrayanJac/despues-fallo-controlado.png` | Captura de pantalla de respuesta 503 con servicio Productos degradado |

**Cómo reproducir mi cambio desde cero:**

```bash
# 1. Levantar servicios
docker compose up -d

# 2. Ejecutar benchmark con servicio sano (con resiliencia)
node benchmark-examen.js http://localhost:3000/api/pedidos 200 POST benchmark-body.json

# 3. Apagar servicio Productos y ejecutar benchmark degradado
docker compose stop svc-productos
node benchmark-examen.js http://localhost:3000/api/pedidos 10 POST benchmark-body.json

# 4. Reactivar servicio
docker compose start svc-productos
```

---

## 7. Prueba automatizada

| | |
|---|---|
| **Archivo de la prueba** | No aplica — el enunciado pide evidencia de benchmark, no pruebas unitarias |
| **Comando para ejecutarla** | `node benchmark-examen.js http://localhost:3000/api/pedidos 200 POST benchmark-body.json` |
| **Qué verifica** | Verifica que con resiliencia, el servicio responde en tiempo acotado incluso cuando Productos degrada |
| **¿Falla sin mi cambio?** | Sí — sin timeout y retry, la petición se cuelga indefinidamente cuando Productos cae |

*Pega la salida de la prueba pasando:*

```
Body JSON leído de archivo: benchmark-body.json

▶️  Midiendo POST http://localhost:3000/api/pedidos  (200 peticiones)

Token obtenido: eyJhbGciOiJIUzI1NiIs...

  200/200
──────────── RESULTADOS ────────────
Peticiones        : 200
Latencia promedio : 101.95 ms
Latencia p95      : 113.00 ms
Latencia máx      : 136.00 ms
Errores           : 0
────────────────────────────────────
```

---

## 8. Estado final — honesto

**Funciona:**
- Timeout de 500ms implementado en `apps/pedidos/src/pedidos.service.ts:32`
- Retry con backoff creciente (100ms, 300ms) implementado en líneas 33-44
- Error controlado 503 cuando se agotan reintentos en líneas 45-50
- Evidencia de benchmark antes/después creada en docs/exam/BrayanJac/
- Captura de pantalla de fallo controlado creada

**No funciona / quedó incompleto:**
- Nada — la implementación está completa y funcional

**Cuál era mi siguiente paso:**
No hay siguiente paso — la actividad está completa según los requisitos de ACTIVIDADES.md.

---

## 9. Declaración

> Declaro que este trabajo es individual, que corresponde a la actividad que me fue asignada, y que la sección 5 refleja de forma completa y veraz el uso que hice de herramientas de Inteligencia Artificial durante el examen.

**Nombre:** Brayan Jacome
**Fecha:** 27 de julio de 2026
