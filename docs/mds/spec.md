# SPEC — Elite Intel Commerce Platform (v0.1)

> Plataforma e-commerce en la nube para Elite Intel que automatiza los servicios que hoy se atienden manualmente en el negocio (recargas, impresiones, catálogo), con un **agente local** en el PC del negocio que ejecuta/asiste cada orden con validación humana.

| Campo | Valor |
|---|---|
| Estado | Borrador |
| Dominio | `elite.com` (placeholder) |
| Fase actual | Fase 1 — Recargas, Impresiones, Catálogo |
| Relacionado | API existente de Elite Intel (ingesta manual de operaciones/transacciones diarias) |

---

## 1. Contexto y objetivo

Hoy el negocio opera desde un PC que usa varios portales web (ej. **Bimóvil** para recargas) y recibe pedidos de impresión por **WhatsApp**. Todo es manual: copiar números, descargar archivos, abrir diálogos de impresión.

**Objetivo:** que el cliente haga su pedido en la web y que la orden llegue al PC del negocio **ya preparada** (página abierta con datos precargados, archivo abierto en el diálogo de impresión). El operador solo **valida y confirma**.

**Principio clave — human-in-the-loop:** ninguna recarga ni impresión se ejecuta sin confirmación del operador en Fase 1.

---

## 2. Alcance

### Fase 1 (este spec)
- [ ] **Recargas** — cliente elige operador, número y paquete; la orden se despacha al agente local, que abre Bimóvil con los datos.
- [ ] **Impresiones** — cliente sube archivos y opciones; el agente descarga y abre el archivo listo para imprimir.
- [ ] **Catálogo** — papelería y accesorios, con carrito y pedido para recoger en tienda.
- [ ] **Panel admin** — cola de órdenes en tiempo real, estados, catálogo, reportes.

### Fuera de alcance (futuras fases)
- Ejecución 100% automática de recargas (sin validación humana).
- Envíos a domicilio.
- Integración de la API existente de Elite Intel más allá de sincronizar transacciones (ver §11).

---

## 3. Actores

| Actor | Descripción | Entrada |
|---|---|---|
| Cliente | Usuario final (con o sin cuenta) | `elite.com` |
| Operador | Personal del negocio que valida y ejecuta | `elite.com/admin` + Agente local |
| Admin | Dueño; gestiona catálogo, precios, usuarios, reportes | `elite.com/admin` |
| Agente local | Servicio en el PC del negocio que recibe órdenes y automatiza el escritorio/navegador | Conexión saliente al gateway |
| Proveedores externos | Bimóvil, pasarela de pago | Web / API |

---

## 4. Requerimientos funcionales

### 4.1 Recargas (RF-REC)
| ID | Requerimiento |
|---|---|
| RF-REC-01 | El cliente selecciona operador (Claro, Movistar, Tigo, WOM, etc.). |
| RF-REC-02 | El cliente ingresa número celular (validación de formato colombiano: 10 dígitos, inicia en 3). |
| RF-REC-03 | El sistema muestra paquetes/planes del operador desde un **catálogo de planes** mantenido por el admin (ver nota). |
| RF-REC-04 | El cliente confirma y paga (o elige "pagar en tienda"). |
| RF-REC-05 | La orden pasa a `PENDING_OPERATOR` y se envía al agente local en tiempo real. |
| RF-REC-06 | El agente abre Bimóvil en el navegador del negocio y precarga operador, número y valor/paquete. |
| RF-REC-07 | El operador verifica y ejecuta la recarga en Bimóvil; luego marca la orden como `COMPLETED` o `FAILED` (con motivo) desde el agente o el panel. |
| RF-REC-08 | El cliente recibe notificación del resultado (web + opcional WhatsApp/SMS/email). |

> **Nota sobre planes:** en Fase 1 los planes se cargan/actualizan en la BD (manual o semiautomático). Extraer planes en vivo desde Bimóvil vía scraping depende de sus términos de uso y es frágil; se evalúa en Fase 2 o se solicita API oficial al proveedor.

### 4.2 Impresiones (RF-IMP)
| ID | Requerimiento |
|---|---|
| RF-IMP-01 | El cliente sube uno o varios archivos (PDF, DOCX, JPG, PNG) desde navegador o móvil. |
| RF-IMP-02 | Por archivo define: copias, rango de páginas, color/B&N, tamaño (carta/oficio), una o doble cara. |
| RF-IMP-03 | El sistema cuenta páginas (PDF) y calcula precio estimado. |
| RF-IMP-04 | La orden queda en cola; el cliente recibe código de retiro. |
| RF-IMP-05 | El agente descarga los archivos, convierte a PDF si aplica y abre el diálogo de impresión con la configuración precargada. |
| RF-IMP-06 | El operador valida páginas/copias, imprime y marca `READY_FOR_PICKUP`. |
| RF-IMP-07 | Los archivos se eliminan automáticamente tras N días (privacidad). |

### 4.3 Catálogo (RF-CAT)
| ID | Requerimiento |
|---|---|
| RF-CAT-01 | Listado de productos con categorías, búsqueda y filtros. |
| RF-CAT-02 | Ficha de producto: fotos, precio, stock, descripción. |
| RF-CAT-03 | Carrito y checkout (pago en línea o en tienda). |
| RF-CAT-04 | Pedido para recoger en tienda; notificación al operador. |
| RF-CAT-05 | Descuento de stock al confirmar; alerta de stock bajo. |

### 4.4 Plataforma / Admin (RF-ADM)
| ID | Requerimiento |
|---|---|
| RF-ADM-01 | Registro/login de clientes (email o teléfono + OTP). Checkout como invitado permitido. |
| RF-ADM-02 | Panel admin con **cola de órdenes en tiempo real** filtrable por servicio y estado. |
| RF-ADM-03 | CRUD de productos, categorías, planes de recarga y tarifas de impresión. |
| RF-ADM-04 | Estado del agente local (online/offline, último heartbeat). |
| RF-ADM-05 | Reportes diarios: ventas por servicio, órdenes fallidas, tiempos de atención. |
| RF-ADM-06 | Historial de pedidos del cliente. |
| RF-ADM-07 | Roles: `customer`, `operator`, `admin`. |

---

## 5. Requerimientos no funcionales

| ID | Categoría | Requerimiento |
|---|---|---|
| RNF-01 | Disponibilidad | Web y API ≥ 99% mensual. Si el agente está offline, las órdenes se encolan sin perderse. |
| RNF-02 | Latencia | Orden visible en el agente en < 3 s tras confirmarse. |
| RNF-03 | Seguridad | HTTPS obligatorio; JWT de corta vida; agente autenticado con token de dispositivo rotativo. |
| RNF-04 | Seguridad | El PC del negocio **no expone puertos**: el agente inicia la conexión saliente (WebSocket/WSS). |
| RNF-05 | Privacidad | Archivos de impresión cifrados en reposo y borrados a los N días. Cumplimiento Ley 1581 de 2012 (habeas data). |
| RNF-06 | Credenciales | Las credenciales de Bimóvil **nunca** salen del PC del negocio ni se guardan en la nube. |
| RNF-07 | Idempotencia | Cada orden tiene `idempotency_key`; el agente no puede procesar dos veces la misma orden. |
| RNF-08 | Auditoría | Log inmutable de cambios de estado (quién, cuándo, desde dónde). |
| RNF-09 | Escalabilidad | Microservicios desplegables de forma independiente (contenedores). |
| RNF-10 | Usabilidad | Mobile-first; flujo de recarga en ≤ 4 pasos. |
| RNF-11 | Observabilidad | Logs centralizados, métricas y alertas (agente offline, cola creciendo). |

---

## 6. Arquitectura

### 6.1 Stack

| Capa | Tecnología | Nota |
|---|---|---|
| Frontend | **React + TypeScript + Vite + Tailwind CSS** | React y Angular son alternativas, no se combinan; se propone React. |
| API Gateway / BFF | **Laravel 12 (PHP 8.3+)** | Auth, rate limiting, enrutamiento a servicios, WebSockets (Laravel Reverb). |
| Microservicios | **Python + FastAPI** | Alternativa: Java + Spring Boot. |
| Mensajería | **Redis Streams** (Fase 1) → RabbitMQ si crece | Eventos entre servicios. |
| BD | **PostgreSQL** (schema por servicio) | |
| Archivos | S3-compatible (MinIO en VPS, o S3/R2) | Impresiones y fotos de catálogo. |
| Agente local | **Node.js + TypeScript + Playwright** | Automatiza navegador (Bimóvil) e impresión. |
| Infra | Docker Compose en VPS → Kubernetes opcional | Caddy/Nginx como reverse proxy con TLS. |

### 6.2 Diagrama general

```mermaid
flowchart LR
  subgraph Cliente
    WEB[React SPA<br/>elite.com]
    ADM[Panel Admin<br/>elite.com/admin]
  end

  subgraph VPS[VPS en la nube]
    GW[API Gateway<br/>Laravel 12]
    WS[Reverb WebSocket]
    AUTH[auth-service]
    ORD[order-service]
    REC[topup-service]
    PRN[print-service]
    CAT[catalog-service]
    PAY[payment-service]
    NOT[notification-service]
    BUS[(Redis Streams)]
    DB[(PostgreSQL)]
    S3[(Object Storage)]
  end

  subgraph Negocio[PC del negocio]
    AG[Agente local<br/>Node + TS + Playwright]
    BR[Navegador → Bimóvil]
    PR[Impresora]
  end

  WEB --> GW
  ADM --> GW
  GW --> AUTH & ORD & REC & PRN & CAT & PAY
  ORD <--> BUS
  REC & PRN & CAT & PAY & NOT <--> BUS
  AUTH & ORD & REC & PRN & CAT & PAY --> DB
  PRN --> S3
  CAT --> S3
  AG -- WSS saliente --> WS
  WS --- GW
  AG --> BR
  AG --> PR
```

### 6.3 Microservicios

| Servicio | Responsabilidad | Eventos que emite |
|---|---|---|
| `auth-service` | Usuarios, roles, OTP, tokens de dispositivo del agente | `user.created` |
| `order-service` | Orden genérica, máquina de estados, auditoría | `order.created`, `order.status_changed` |
| `topup-service` | Operadores, planes, validación de número | `topup.requested` |
| `print-service` | Subida, conteo de páginas, tarifas, retención | `print.requested` |
| `catalog-service` | Productos, categorías, stock | `stock.low` |
| `payment-service` | Pasarela (Wompi / Mercado Pago / Nequi), pago en tienda | `payment.approved`, `payment.failed` |
| `notification-service` | Email, WhatsApp Business API, SMS, push web | — |

### 6.4 Máquina de estados de una orden

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> AWAITING_PAYMENT
  AWAITING_PAYMENT --> PENDING_OPERATOR: pago aprobado / pago en tienda
  AWAITING_PAYMENT --> CANCELLED: expira
  PENDING_OPERATOR --> IN_PROGRESS: agente la toma
  IN_PROGRESS --> COMPLETED: recarga ok
  IN_PROGRESS --> READY_FOR_PICKUP: impresión/catálogo listos
  READY_FOR_PICKUP --> DELIVERED
  IN_PROGRESS --> FAILED
  FAILED --> REFUNDED
  COMPLETED --> [*]
  DELIVERED --> [*]
  REFUNDED --> [*]
```

---

## 7. Flujos principales

### 7.1 Recarga

```mermaid
sequenceDiagram
  actor C as Cliente
  participant W as Web
  participant G as Gateway
  participant T as topup-service
  participant O as order-service
  participant P as payment-service
  participant A as Agente local
  actor Op as Operador

  C->>W: Operador + número + paquete
  W->>G: POST /api/v1/topups
  G->>T: validar número y plan
  T->>O: crear orden
  O->>P: iniciar pago
  P-->>C: checkout
  P->>O: payment.approved
  O->>A: WSS order.dispatch (PENDING_OPERATOR)
  A->>A: Playwright abre Bimóvil y precarga datos
  A->>Op: notificación de escritorio
  Op->>A: verifica y ejecuta en Bimóvil
  A->>G: PATCH /orders/{id} COMPLETED
  G->>C: notificación "recarga exitosa"
```

### 7.2 Impresión

```mermaid
sequenceDiagram
  actor C as Cliente
  participant W as Web
  participant PS as print-service
  participant S3 as Storage
  participant A as Agente local
  actor Op as Operador

  C->>W: sube archivos + opciones
  W->>PS: POST /api/v1/print-jobs (presigned upload)
  W->>S3: PUT archivos
  PS->>PS: cuenta páginas, calcula precio
  PS-->>C: total + código de retiro
  PS->>A: WSS order.dispatch
  A->>S3: descarga (URL firmada, expira)
  A->>A: convierte a PDF y abre diálogo de impresión
  Op->>A: valida páginas/copias e imprime
  A->>PS: READY_FOR_PICKUP
  PS-->>C: "listo para recoger"
```

---

## 8. Contrato de API (resumen)

Base: `https://api.elite.com/api/v1`

| Método | Endpoint | Rol | Descripción |
|---|---|---|---|
| POST | `/auth/otp` | público | Solicitar OTP |
| POST | `/auth/verify` | público | Verificar OTP → JWT |
| GET | `/topups/operators` | público | Listar operadores |
| GET | `/topups/operators/{id}/plans` | público | Planes por operador |
| POST | `/topups` | cliente | Crear orden de recarga |
| POST | `/print-jobs/uploads` | cliente | Obtener URL firmada de subida |
| POST | `/print-jobs` | cliente | Crear orden de impresión |
| GET | `/products` | público | Listar productos (filtros, paginación) |
| GET | `/products/{id}` | público | Detalle |
| POST | `/cart/checkout` | cliente | Crear orden de catálogo |
| GET | `/orders/me` | cliente | Mis órdenes |
| GET | `/orders/{id}` | cliente/operador | Detalle y estado |
| GET | `/admin/orders` | operador | Cola de órdenes |
| PATCH | `/admin/orders/{id}` | operador | Cambiar estado |
| CRUD | `/admin/products`, `/admin/plans`, `/admin/print-rates` | admin | Gestión |
| POST | `/payments/webhook` | pasarela | Confirmación de pago (firma verificada) |
| WSS | `/agent/ws` | agente | Canal de órdenes en tiempo real |

### Ejemplo — crear recarga

```http
POST /api/v1/topups
Authorization: Bearer <jwt>
Idempotency-Key: 7f3c...

{
  "operator": "claro",
  "phone": "3001234567",
  "plan_id": "claro-paq-7d-5gb",
  "payment_method": "online"
}
```

```json
{
  "order_id": "ord_01J9...",
  "status": "AWAITING_PAYMENT",
  "amount": 15000,
  "currency": "COP",
  "checkout_url": "https://..."
}
```

### Mensaje WSS al agente

```json
{
  "type": "order.dispatch",
  "order_id": "ord_01J9...",
  "service": "topup",
  "payload": { "operator": "claro", "phone": "3001234567", "plan_code": "..." },
  "idempotency_key": "7f3c...",
  "issued_at": "2026-09-25T19:04:00Z"
}
```

El agente responde `order.ack` al recibir y `order.result` al terminar.

---

## 9. Modelo de datos (núcleo)

```mermaid
erDiagram
  USER ||--o{ ORDER : places
  ORDER ||--o{ ORDER_EVENT : logs
  ORDER ||--o| TOPUP_DETAIL : has
  ORDER ||--o{ PRINT_FILE : has
  ORDER ||--o{ ORDER_ITEM : has
  ORDER ||--o{ PAYMENT : has
  PRODUCT ||--o{ ORDER_ITEM : in
  CATEGORY ||--o{ PRODUCT : groups
  OPERATOR ||--o{ PLAN : offers
  PLAN ||--o{ TOPUP_DETAIL : used_in
  AGENT_DEVICE ||--o{ ORDER_EVENT : performs

  ORDER {
    uuid id
    string service
    string status
    int amount_cop
    string idempotency_key
    timestamp created_at
  }
  TOPUP_DETAIL { string phone  uuid plan_id }
  PRINT_FILE { string storage_key int pages int copies bool color string size bool duplex }
  PRODUCT { string name int price_cop int stock }
  ORDER_EVENT { string from_status string to_status uuid actor_id timestamp at }
```

---

## 10. Agente local

| Aspecto | Detalle |
|---|---|
| Runtime | Node.js 20+ / TypeScript, empaquetado como servicio de Windows (ej. `node-windows` o NSSM) |
| Conexión | WSS saliente al gateway, reconexión con backoff, heartbeat cada 15 s |
| Auth | Token de dispositivo emitido por `auth-service`, rotación periódica |
| Recargas | Playwright con **perfil de navegador persistente** (sesión de Bimóvil ya iniciada por el operador); precarga campos, **no** hace clic en "confirmar" |
| Impresiones | Descarga → conversión (LibreOffice headless para DOCX) → abre diálogo de impresión / `SumatraPDF -print-dialog` |
| UI | Bandeja del sistema + notificación de escritorio con botones "Completar" / "Fallida" |
| Resiliencia | Cola local (SQLite) para resultados si se cae la conexión |
| Logs | Rotativos en disco + envío al backend |

> **Riesgo:** automatizar la UI de Bimóvil depende de su HTML; cualquier cambio rompe los selectores. Mitigar con selectores robustos, tests de humo diarios y fallback a "abrir Bimóvil + copiar datos al portapapeles". Revisar términos de uso de Bimóvil y, si existe, preferir su API de distribuidor.

---

## 11. Integración con la API existente de Elite Intel

- Cada orden `COMPLETED` / `DELIVERED` emite un evento que un **conector** traduce a una transacción en la API actual de ingesta, eliminando la carga manual diaria.
- Definir: formato de transacción existente, autenticación de esa API, y si se migra o convive. *(pendiente — ver §15)*

---

## 12. Seguridad

- [ ] TLS en todo (Let's Encrypt vía Caddy).
- [ ] Rate limiting por IP/usuario en el gateway.
- [ ] Validación de archivos: tipo MIME real, tamaño máx. (ej. 25 MB), escaneo antivirus (ClamAV).
- [ ] URLs firmadas con expiración corta para descarga de archivos.
- [ ] Webhooks de pago con verificación de firma.
- [ ] Secretos en variables de entorno / gestor de secretos, nunca en el repo.
- [ ] Credenciales de Bimóvil solo en el PC del negocio.
- [ ] Backups diarios de PostgreSQL cifrados y probados.

---

## 13. Plan de trabajo

| Etapa | Entregables | Duración estimada |
|---|---|---|
| 1. Levantamiento | Este spec validado, historias de usuario, wireframes | 1 sem |
| 2. Diseño | UI en Figma/Tailwind, contratos OpenAPI, esquema BD, ADRs | 1–2 sem |
| 3. Construcción — base | Monorepo, CI/CD, gateway, auth, order-service, agente con WSS | 2 sem |
| 4. Construcción — Recargas | topup-service + automatización Bimóvil + pagos | 2 sem |
| 5. Construcción — Impresiones | print-service + storage + flujo de impresión en agente | 2 sem |
| 6. Construcción — Catálogo | catalog-service + carrito + panel admin | 2 sem |
| 7. Pruebas | Unit, integración, E2E (Playwright), prueba piloto en tienda | 1 sem |
| 8. Despliegue | VPS producción, dominio, monitoreo, manual del operador | 1 sem |
| 9. Mantenimiento | Soporte, monitoreo de selectores Bimóvil, mejoras | continuo |

---

## 14. Despliegue y mantenimiento

```text
elite-platform/
├── apps/
│   ├── web/            # React + TS + Tailwind
│   ├── gateway/        # Laravel 12
│   └── agent/          # Node + TS + Playwright
├── services/
│   ├── auth/  order/  topup/  print/  catalog/  payment/  notification/
├── infra/
│   ├── docker-compose.yml
│   ├── caddy/Caddyfile
│   └── k8s/            # opcional
├── docs/
│   ├── spec.md
│   ├── adr/
│   └── openapi/
└── .github/workflows/  # CI/CD
```

- **CI/CD:** GitHub Actions → build de imágenes → push a registry → deploy por SSH/compose en VPS.
- **Entornos:** `dev` (local), `staging` (VPS pequeño), `prod`.
- **Monitoreo:** Uptime Kuma + Grafana/Loki (o Better Stack). Alerta si el agente lleva > 2 min offline o hay órdenes > 10 min en `PENDING_OPERATOR`.
- **Mantenimiento:** test de humo diario del flujo Bimóvil; rotación de tokens; borrado programado de archivos; actualización de dependencias mensual.

---

## 15. Decisiones abiertas

| # | Pregunta | Opción propuesta |
|---|---|---|
| 1 | Backend: ¿Python o Java? | Python/FastAPI (más rápido de iterar) |
| 2 | ¿Gateway en Laravel o solo BFF ligero? | Laravel 12 como gateway + Reverb para WSS |
| 3 | ¿Cloud (VPS) o todo en el PC del negocio? | Cloud para la web/API; PC solo corre el agente |
| 4 | Pasarela de pago | Wompi o Mercado Pago + opción "pagar en tienda" |
| 5 | ¿Cómo se obtienen los planes de recarga? | Carga manual en admin; evaluar API/scraping en Fase 2 |
| 6 | Notificaciones por WhatsApp | WhatsApp Business API (costo por mensaje) |
| 7 | Integración con API actual de Elite Intel | Conector por eventos; falta el contrato |
| 8 | Dominio final | `elite.com` es placeholder |
