# Guion de presentación para élité

Plan para presentar el proyecto a Nohemí Gómez Sánchez, propietaria de élité.
Presenta Mateo Almeida Gómez (MACREAT).
Duración sugerida: 40 minutos más 15 de preguntas.

Material a la mano:

- `docs/mvp/entregaTotal.html` abierto en el portátil (tiene la demo embebida, los documentos y los diseños).
- élité.com abierto en un celular, para la demo en vivo.
- `docs/mvp/prdElite.pdf` impreso o en pantalla, por si piden el detalle.
- Un panfleto y una tarjeta impresos, para mostrar el material físico.

## 0. Agenda (minuto 0 a 2)

1. El problema que resolvimos.
2. Demo en vivo: una recarga y una impresión de punta a punta.
3. Lo que ya está funcionando hoy.
4. Cómo funciona por dentro, en palabras simples.
5. Fases de entrega, tiempos y valores.
6. Cómo planeamos, cómo recogemos requerimientos y cómo se piden cambios.
7. Mantenimiento y actualizaciones.
8. Redes sociales y material gráfico.
9. Decisiones que necesitamos hoy y próximos pasos.

Frase de apertura: "Hoy no les vengo a mostrar una idea, les vengo a mostrar algo que ya está funcionando en élité.com desde el 23 de noviembre."

## 1. El problema (minuto 2 a 6)

Mensaje central: cada dato que se escribe dos veces es un error esperando a pasar.

- Hoy los pedidos llegan por el mostrador y por WhatsApp.
- El operador copia números en Bemovil a mano, descarga archivos del chat y configura cada impresión.
- Al cierre del día cada venta se pasa a mano al kardex para Elite Intel.
- Ejemplo concreto: un cliente que pide una recarga y dos impresiones genera seis tareas manuales en cinco aplicaciones y siete datos redigitados.

Pregunta para conectar con ellos: "¿Cuántas veces a la semana se recarga un número equivocado o se imprimen copias de más?"

## 2. Demo en vivo (minuto 6 a 14)

Orden sugerido, siempre desde el celular:

1. Entrar a élité.com escaneando el QR de la tarjeta o del panfleto.
2. Hacer una recarga: operador, número, valor y forma de pago, en 4 pasos o menos.
3. Mostrar que la orden aparece al instante en la consola del mostrador, con alerta sonora.
4. Subir un PDF para imprimir: el sistema cuenta las páginas y muestra el precio antes de pagar.
5. Mostrar el código de 4 dígitos para recoger.
6. Pasar por el catálogo de papelería con los 139 productos reales y su precio de mostrador.
7. Cerrar con /conocenos (el recorrido virtual de la tienda) y los enlaces a Instagram y TikTok.

Si el internet falla: usar `docs/mvp/demo.html`, que funciona sin conexión y recorre el mismo flujo.

Frase clave: "Ninguna recarga ni impresión se ejecuta sola: siempre la confirma una persona de élité."

## 3. Lo que ya está funcionando (minuto 14 a 18)

En producción en élité.com:

- Tienda web para recargas, impresiones remotas y papelería, pensada para celular.
- Consola del mostrador con cinco secciones, alertas sonoras y avisos de pedidos nuevos.
- Pagos por transferencia a Nequi confirmados por el personal, con anticipo del 50 % en pedidos desde $10.000.
- Bot de WhatsApp para recibir archivos de impresión y avisar al personal.
- Avisos por SMS.
- Página "Conócenos" con el recorrido virtual del local.
- Analítica de visitas sin cookies: cuántos entran, desde dónde y qué escanean (tarjeta, panfletos, redes).
- SEO local y puntos de referencia en el mapa.
- Dominio propio élité.com con correo admin@élité.com en Google Workspace.

Material físico entregado:

- Tarjeta de presentación con QR y NFC (uno para pedir y otro para calificarnos en Google).
- Cuatro panfletos y un pendón roll-up de 80 x 200 cm, con ilustraciones exclusivas.
- PDF de impresión de 4 hojas de 21 x 34 cm: los panfletos a 10 x 15 cm, dos por hoja, para los habladores de acrílico; el pendón con el frente de la tarjeta en grande; y un hablador en forma de rombo de 20 x 20 cm.
- Las tarjetas para cortar, 10 por hoja, en un PDF aparte.
- Correo admin@élité.com en todos los panfletos, el pendón y la tarjeta.

## 4. Cómo funciona por dentro (minuto 18 a 24)

### Versión simple (para la dueña)

Hay tres lugares: el celular del cliente, la nube y el PC de la tienda.
El cliente pide en la nube.
El PC de la tienda tiene un "asistente" que va a buscar los pedidos a la nube; la nube nunca entra al PC.
El asistente deja Bemovil con los datos escritos o el archivo listo en la impresora, y una persona confirma.

Analogía: es como un mesero que trae la comanda ya escrita a la cocina; el cocinero solo revisa y cocina.

### Versión técnica (si preguntan)

| Pieza | Tecnología | Para qué |
|---|---|---|
| Tienda y consola | React, diseño para celular primero | Lo que ve el cliente y el personal |
| Servicio central | FastAPI (Python), monolito modular | Órdenes, recargas, impresiones, catálogo, pagos, avisos |
| Base de datos | PostgreSQL 16 | Órdenes, inventario y auditoría |
| Entrada | nginx con TLS, Cloudflare Tunnel | Única puerta pública, todo cifrado |
| Agente local | Node.js y Playwright | Prepara Bemovil y la impresión en el PC |
| Bot | WhatsApp (Baileys) | Recibe archivos y avisa al personal |
| Despliegue | Docker Compose | Todo el sistema se levanta con un comando |

Conceptos que vale la pena nombrar:

- **Human-in-the-loop**: el sistema prepara, la persona decide.
- **Conexión saliente**: el PC de la tienda no abre puertos; por eso no queda expuesto a internet.
- **Idempotencia**: si un pedido llega dos veces por un corte de red, se procesa una sola vez.
- **Cola con reentrega**: si el PC está apagado, los pedidos esperan en la nube y llegan en orden al prenderlo.
- **Máquina de estados**: cada pedido pasa por estados fijos (creado, esperando pago, pendiente del operador, en proceso, completado o listo para recoger, entregado); nadie puede saltarse un paso.
- **Auditoría**: queda registrado quién cambió qué y a qué hora.
- **Privacidad**: los archivos se borran a los 7 días (Ley 1581 de 2012) y las claves de Bemovil nunca salen del PC.

Metas medibles:

| Meta | Cómo se mide |
|---|---|
| El pedido llega al PC listo | Menos de 3 segundos |
| Cero datos redigitados | 0 campos escritos a mano por orden |
| Recarga rápida | 4 pasos o menos |
| Ningún pedido perdido ni duplicado | 0 pérdidas con el PC apagado |
| Ventas visibles en Elite Intel | 100 % de órdenes cerradas sincronizadas |
| Atención ágil | Alerta si un pedido espera más de 10 minutos |

## 5. Fases de entrega (minuto 24 a 29)

| Fase | Qué incluye | Duración | Valor de referencia |
|---|---|---|---|
| 0. Piloto | Tienda, consola, agente, 139 productos reales, uso real en tienda | 3 semanas (2 de uso real) | USD 1.000 a 1.500 |
| 1. Producción | Pasarela de pago real (Wompi o Mercado Pago), WhatsApp Business oficial, agente como servicio de Windows, monitoreo, respaldos, manual del operador | 9 semanas | USD 3.000 a 5.000 |
| 2. Crecimiento | Planes automáticos por API de distribuidor, envíos, servicios separados | Según resultados de la Fase 1 | Se cotiza al medir la Fase 1 |

Cronograma de las fases 0 y 1:

| Semana | Hito |
|---|---|
| 1 | Instalación en la nube y en el PC; carga de planes y tarifas reales |
| 2 y 3 | Piloto con clientes reales y medición |
| 4 a 6 | Pasarela de pago, WhatsApp, gateway |
| 7 a 9 | Agente como servicio de Windows, monitoreo y alertas |
| 10 y 11 | Pruebas de punta a punta, respaldos y manual del operador |
| 12 | Salida a producción y capacitación |

Condiciones:

- Los valores están en dólares como referencia; cada pago se hace en pesos a la TRM del día.
- 50 % al iniciar cada fase y 50 % contra entrega, con cuenta de cobro firmada.
- Costos aparte a cargo de élité: servidor (USD 12 a 30 al mes) y mensajes de WhatsApp Business según tarifa de Meta.
- La propiedad del código pasa a élité con el pago completo de la Fase 1.

Frase clave: "Cada fase se paga cuando se ve funcionando; la Fase 2 solo se cotiza con datos reales de la Fase 1."

## 6. Planeación, requerimientos y cambios (minuto 29 a 34)

### Cómo planeamos

Trabajamos con desarrollo guiado por especificaciones: antes de programar se escribe qué debe pasar y cómo se va a comprobar.

1. Exploración: entender cómo se trabaja hoy en el mostrador.
2. Propuesta: qué se va a construir y qué no.
3. Especificación: cada requerimiento con su escenario de prueba.
4. Diseño: cómo se construye.
5. Tareas: trabajo dividido en entregas pequeñas.
6. Implementación y verificación con pruebas automáticas.
7. Archivo: queda documentado en el repositorio (`openspec/`).

Ritmo de trabajo:

- Entregas semanales que se pueden ver y probar en élité.com.
- Una reunión corta por semana (20 minutos) para mostrar lo nuevo y decidir prioridades.
- Un solo canal de comunicación para pedidos y decisiones (WhatsApp del proyecto), y todo lo decidido queda escrito.

### Cómo levantamos requerimientos

Lo que ya hicimos y vamos a seguir haciendo:

- Entrevistas con la dueña y con Nidia Gómez, del personal de mostrador.
- Observación directa de un día de trabajo en la tienda.
- Lista de funciones pedidas por la dueña (`docs/mds/feats.md`), atendida en dos rondas.
- Encuesta a clientes (la encuesta del café).
- Datos reales: los 148 precios de la hoja de Elite Intel, de los que salieron 139 productos.
- Analítica de visitas para ver qué usan de verdad los clientes.

Cada requerimiento se escribe con el mismo formato:

- Un identificador (por ejemplo RF-REC-03 para recargas, RNF-05 para privacidad).
- Qué debe pasar, en una frase.
- Cómo se comprueba (criterio de aceptación).
- Prioridad: imprescindible, importante, deseable o fuera de esta fase.

### Cómo se pide un cambio

1. La dueña o el personal describe el cambio por el canal del proyecto.
2. Respondemos en 2 días hábiles con el impacto: qué toca, cuánto tarda y si cambia el valor.
3. Si cabe en la fase, entra en la siguiente entrega semanal.
4. Si no cabe, se cotiza aparte o pasa a la siguiente fase.
5. El PRD sube de versión (v2.0, v2.1...) y queda registrado qué cambió y por qué.

Regla útil: los ajustes pequeños de texto, precios o fotos van por el mantenimiento; las funciones nuevas se cotizan.

## 7. Mantenimiento y actualizaciones (minuto 34 a 37)

Valor de referencia: USD 90 a 150 al mes.

Qué incluye:

- Vigilancia diaria de cambios en Bemovil (si cambian su página, la precarga se ajusta).
- Respaldo de la base de datos antes de cada actualización y respaldos diarios cifrados desde la Fase 1.
- Actualizaciones de seguridad del servidor y de las librerías.
- Revisión de la salud del sistema: servicio, agente del PC, cola de pedidos y certificados.
- Ajustes pequeños de contenido: precios, planes, textos, fotos y horarios.
- Un informe mensual corto con visitas, pedidos y lo que se hizo.

Tiempos de respuesta propuestos:

| Gravedad | Ejemplo | Respuesta |
|---|---|---|
| Crítica | La tienda no carga o no llegan pedidos | Mismo día, en horario de la tienda |
| Alta | Falla la precarga de Bemovil o el bot | 1 día hábil (mientras tanto, plan B del portapapeles) |
| Media | Un error que tiene forma de evitarse | 3 días hábiles |
| Baja | Cambio de texto o de foto | En la siguiente entrega semanal |

Cómo se actualiza sin afectar la tienda:

- Todo cambio se prueba primero fuera de producción con las pruebas automáticas.
- Se respalda la base de datos antes de subir.
- Se sube fuera del horario de mayor movimiento.
- Si algo sale mal se vuelve a la versión anterior en minutos.

## 8. Redes sociales y material gráfico (minuto 37 a 39)

- Instagram y TikTok con el mismo usuario: @elit.eintel.
- Perfil de Google Business con reseñas desde el QR y el NFC de la tarjeta.
- Reel de inauguración publicado en ambas redes.
- Línea gráfica única para todo: navy, verde menta, tipografía Inter y el hexágono del logo.
- Panfletos, pendón y tarjeta con ilustraciones exclusivas, listos para imprenta.
- Cada QR lleva una marca de origen, así que sabemos si el cliente llegó por la tarjeta, un panfleto o las redes.

Frase clave: "El sitio y el material impreso hablan el mismo idioma, y cada pieza física se puede medir."

## 9. Decisiones que necesitamos hoy (minuto 39 a 40)

1. La lista real de planes por operador, para reemplazar los valores de referencia.
2. Las tarifas de impresión que verá el cliente.
3. Si Bemovil ofrece API o acuerdo de distribuidor.
4. Pasarela de pago para la Fase 1: Wompi o Mercado Pago.
5. Cuántos días guardar los archivos de impresión (proponemos 7).
6. Quién opera la consola y en qué horario, para configurar usuarios y alertas.
7. Visto bueno para imprimir los habladores, panfletos y tarjetas.

## 10. Cierre y próximos pasos

1. Firmar la propuesta y la cuenta de cobro del anticipo de la fase que se inicia.
2. Agendar la semana 1: instalación en el PC de la tienda y carga de planes y tarifas.
3. Capacitación de Nidia Gómez y el personal de mostrador (`docs/mvp/capacitacion.html`).
4. Primera reunión semanal de seguimiento.

Frase de cierre: "Lo que vieron hoy ya está funcionando; lo que sigue es volverlo el canal principal de la tienda."

## Preguntas frecuentes y respuestas cortas

**¿Qué pasa si se va el internet en la tienda?**
Los pedidos esperan en la nube y llegan en orden cuando vuelve la conexión; no se pierde ninguno.

**¿Qué pasa si Bemovil cambia su página?**
El agente copia los datos al portapapeles y avisa, para seguir trabajando; el mantenimiento ajusta la precarga.

**¿Se puede recargar sin que nadie confirme?**
No, a propósito: toda recarga la confirma una persona, para evitar errores y fraudes.

**¿Los datos de los clientes están seguros?**
El tráfico va cifrado, los archivos se borran a los 7 días y las claves de Bemovil nunca salen del PC de la tienda.

**¿Quién es dueño del sistema?**
élité, con el pago completo de la Fase 1.

**¿Cuánto cuesta mantenerlo?**
Entre USD 90 y 150 al mes, más el servidor y los mensajes de WhatsApp.

**¿Se conecta con Elite Intel?**
Sí: cada venta cerrada se envía a Elite Intel con el número de orden para cuadrar caja; viene apagado hasta que la dueña lo active.

**¿Y si quiero algo nuevo después?**
Se pide por el canal del proyecto, se responde con impacto y costo en 2 días hábiles y entra en una entrega semanal o en la siguiente fase.

## Lista de verificación antes de presentar

- [ ] élité.com carga en el celular y en el portátil.
- [ ] La consola está abierta con el sonido activado, para que suene el pedido de la demo.
- [ ] Hay un PDF de prueba en el celular para la demo de impresión.
- [ ] `entregaTotal.html` y `demo.html` abren sin internet.
- [ ] Después de la demo, borrar los pedidos de prueba de producción.
- [ ] Tarjeta y panfleto impresos para mostrarlos.
- [ ] El PRD impreso o a mano, en la sección de términos económicos.
