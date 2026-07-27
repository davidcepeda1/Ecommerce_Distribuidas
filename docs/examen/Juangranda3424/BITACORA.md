# Bitácora — Examen Final

> **Cópiame a `docs/examen/<tu-usuario-github>/BITACORA.md` y rellena todas las secciones.**
> Es obligatoria. Sin ella, C5 = nivel 1. Sin la sección 5 (uso de IA), **C5 = 0**.
> Escribe en primera persona y sé concreto: los "archivo:línea" se verifican.

---

## 0. Identificación

| | |
|---|---|
| **Nombre** | Juan Carlos Granda Arcos |
| **Usuario GitHub** | @Juangranda3424 |
| **Grupo / Proyecto** | 4 |
| **Actividad asignada** | E -	Filtro de excepciones y códigos |
| **Rama** | `exam/Juangranda3424` |
| **Tag** | `examen-Juangranda3424` |
| **Pull Request** | *https://github.com/davidcepeda1/Ecommerce_Distribuidas/tree/exam/Juangranda3424* |
| **Tarjeta Kanban** | *https://github.com/davidcepeda1/Ecommerce_Distribuidas/issues/44* |
| **¿Hiciste el Paso 0?** | No — Mi actividad no requirió el Paso 0 ya que se basa en Filtro de excepciones y códigos |

---

## 1. Qué construí


Verificacion de bugs para el correcto funcionamiento de los filtros de excepciones y códigos

Aseguramiento de que las respuestas del servidor sean consistentes y adecuadas según el tipo de error que se presente.

Implementacion de correcciones en el manejo de errores para mejorar la experiencia del usuario y la depuración del sistema.



---

## 2. Anclaje con el repositorio de mi grupo — **obligatorio (C2)**

*Código que YA existía y con el que mi cambio se conecta. Cita archivo y línea reales, verificables en el repo. Si dejas esta tabla vacía o con referencias inventadas, C2 no pasa de nivel 1.*

| Código preexistente | Archivo:línea | Cómo me conecto con él |
|---|---|---|
| if (!resultado.ok) { throw new RpcException({ status: 409, message: resultado.motivo ?? 'No se pudo crear el pedido' }); } | apps/pedidos/src/pedidos.service.ts:43-45 | El motivo viene de apps/productos/src/productos.service.ts ya que es "Producto {id} no existe" (línea 53) → debería ser 404, no 409. |
|     const status = typeof exception?.status ==='number' ? exception.status : 500;const message = exception?.message ?? 'Error inesperado en el sistema';if (status >= 500) {this.logger.error(`${status} - ${message}`, exception?.stack);Sentry.captureException(exception); // <-- nuevo}res.status(status).json({ statusCode: status message }); | microservice-exception.filter.ts:33-41 | El filtro responde con exception.message tal cual — si es un error de TypeORM/Postgres, filtra el mensaje interno. |

**¿Qué convención del repositorio seguí para que mi código no desentone?**

El proyecto sigue la convención de manejar los errores a través de filtros de excepciones centralizados, utilizando `RpcException` para errores específicos y registrando los errores en Sentry para monitoreo. Además, se mantiene la consistencia en el formato de las respuestas JSON y en el manejo de códigos de estado HTTP.


**¿Qué NO dupliqué, pudiendo hacerlo?**

No dupliqué la lógica de manejo de errores en cada servicio individual, sino que extendí el filtro de excepciones existente para capturar y manejar los errores de manera centralizada, evitando la repetición de código y asegurando un comportamiento uniforme en todo el sistema.


---

## 3. Decisiones técnicas

*Al menos dos decisiones reales, con la alternativa que descartaste y por qué. Una decisión sin alternativa descartada no es una decisión.*

### Decisión 1
- **Qué decidí:** Controlar el resulatado de la respuesta del servicio de productos para que devuelva un 404 en lugar de un 409 cuando el producto no exista.
- **Alternativa que descarté:** No hacer nada y dejar que el servicio de pedidos devuelva un 409, lo cual no es correcto según la semántica HTTP.
- **Por qué:** Porque un 404 indica que el recurso no fue encontrado, mientras que un 409 indica un conflicto. Esto mejora la claridad de la API y ayuda a los clientes a manejar los errores de manera más efectiva.

### Decisión 2
- **Qué decidí:** Agregar un filtro de excepciones personalizado que capture los errores y los registre en Sentry, además de devolver un mensaje de error más amigable al cliente.
- **Alternativa que descarté:** Dejar que las excepciones se propaguen sin un manejo centralizado, lo que podría exponer detalles internos del sistema y dificultar la depuración.
- **Por qué:** Porque centralizar el manejo de errores permite un registro más consistente y seguro, además de mejorar la experiencia del usuario al recibir mensajes de error claros y apropiados.

---

## 4. Las 3 preguntas de mi actividad

*Están al final de tu actividad en `ACTIVIDADES.md`. Cópialas y respóndelas. Se evalúa que las respuestas hablen de **tu** implementación y de **tu** sistema, no en general.*

**Pregunta 1:**
¿Por qué devolver 201 con un cuerpo {status:'FAILED'} es un problema para quien consume tu API?

> Porque el código de estado HTTP 201 indica que la solicitud se ha completado con éxito y que se ha creado un nuevo recurso. Sin embargo, devolver un cuerpo con {status:'FAILED'} contradice esta indicación, lo que puede confundir a los clientes de la API y llevar a errores en la lógica de manejo de respuestas. Los clientes podrían interpretar incorrectamente que la operación fue exitosa cuando en realidad falló, lo que podría causar problemas en la aplicación que consume la API.

**Pregunta 2:**
¿Cuál es la diferencia entre **409** y **422**, y cuál usaste en tu caso?

> La diferencia entre los códigos de estado HTTP 409 y 422 radica en el tipo de error que representan. El código 409 (Conflict) se utiliza cuando hay un conflicto con el estado actual del recurso, como intentar crear un recurso que ya existe. Por otro lado, el código 422 (Unprocessable Entity) se utiliza cuando la solicitud es bien formada pero no puede ser procesada debido a errores de validación o semánticos en los datos enviados.

**Pregunta 3:**

¿Por qué el filtro **no debe** devolver al cliente el mensaje original de la excepción? ¿Qué se arriesga?

> El filtro no debe devolver al cliente el mensaje original de la excepción porque estos mensajes pueden contener información sensible o interna del sistema, como detalles de la base de datos, rutas de archivos, o stack traces que podrían ser explotados por un atacante. Devolver estos mensajes expone vulnerabilidades y puede comprometer la seguridad del sistema. Además, los mensajes originales pueden ser confusos o irrelevantes para el usuario final, lo que afecta negativamente la experiencia del usuario. Por lo tanto, es mejor devolver mensajes de error genéricos y seguros que informen al cliente sobre el fallo sin revelar detalles internos.

---

## 5. Uso de Inteligencia Artificial — **obligatorio**

**¿Usaste IA en este examen?**  Sí

> Usarla no penaliza. **No declararla anula este criterio completo (C5 = 0).**
> Si marcaste "No", firma igualmente la declaración del final.

| # | Qué le pedí | Qué me devolvió | Qué corregí, adapté o descarté — y por qué |
|:--:|---|---|---|
| 1 | Le pedi que me ayudara a revisar el codigo para encontrar excepciones o errores en la lógica de negocio con codigos de estado 409 y 422. | Me devolvió una lista de posibles errores. | Corregí la lista para incluir solo los errores relevantes y adapté los mensajes para que fueran más claros. |

**¿En qué se equivocó respecto a mi repositorio?**
*(Casi siempre se equivoca en algo: inventa rutas, propone una librería que el proyecto no usa, ignora el guard/filtro que ya existe, asume otra versión del framework. Describe al menos un caso concreto y cómo lo detectaste.)*



---

## 6. Evidencia

| Archivo | Qué demuestra |
|---|---|
| `antes-curl` | ![Curl](../antes-curl.png) |
| `despues-sentry` | ![Sentry](../despues-sentry.png) |
| | |

**Cómo reproducir mi cambio desde cero:**

Mi cambio se puede reproducir levantando el proyecto y ejecutando un curl que intente obtener el detalle del stock de un producto, lo que debería generar un error 500 en lugar de un 503. Luego, se puede verificar en Sentry que el error ha sido registrado correctamente y que el mensaje devuelto al cliente es adecuado y seguro.

---

## 7. Prueba automatizada

| | |
|---|---|
| **Archivo de la prueba** | |
| **Comando para ejecutarla** | `` |
| **Qué verifica** | |
| **¿Falla sin mi cambio?** | Sí / No — *explica cómo lo comprobaste* |

*Pega la salida de la prueba pasando:*

```
```

---

## 8. Estado final — honesto

**Funciona:**
- Si funciona correctamente el filtro de excepciones y códigos, devolviendo los códigos de estado adecuados y registrando los errores en Sentry como se puede ver en la evidencia.

**No funciona / quedó incompleto:**
- No se implementó la prueba automatizada para verificar el correcto funcionamiento del filtro de excepciones y códigos, lo cual es un paso importante para asegurar la calidad del código y prevenir regresiones en el futuro.

**Cuál era mi siguiente paso:**


> Declarar con precisión lo que no terminaste **conserva** los puntos de C2, C3, C4 y C5. Presentar como terminado algo que no funciona los pone en riesgo todos.

No se implementó la prueba automatizada para verificar el correcto funcionamiento del filtro de excepciones y códigos, lo cual es un paso importante para asegurar la calidad del código y prevenir regresiones en el futuro. Mi siguiente paso sería crear una suite de pruebas que simule diferentes escenarios de error y verifique que los códigos de estado y los mensajes devueltos al cliente sean los esperados, así como que los errores se registren correctamente en Sentry.

No se corrigio demasiado de las excepciones y códigos, ya que el filtro de excepciones y códigos ya estaba implementado en el proyecto. Sin embargo, se realizaron ajustes para asegurar que los códigos de estado y los mensajes devueltos al cliente fueran consistentes y adecuados según el tipo de error que se presentara.

---

## 9. Declaración

> Declaro que este trabajo es individual, que corresponde a la actividad que me fue asignada, y que la sección 5 refleja de forma completa y veraz el uso que hice de herramientas de Inteligencia Artificial durante el examen.

**Nombre:** Juan Granda
**Fecha:** 2026-07-27
