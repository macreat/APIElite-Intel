# Despliegue en el servidor del local

Guía paso a paso para poner la plataforma en producción en un computador de la tienda, con dominio propio y HTTPS.
Está pensada para seguirla en orden; cada paso termina con una verificación.

## Qué vas a tener al final

- La tienda en `https://tudominio.com` y el panel en `https://tudominio.com/admin`, con candado HTTPS.
- Todo corriendo en un computador del local, sin pagar servidor en la nube.
- **Sin abrir puertos del router**: el sitio se publica con Cloudflare Tunnel, que sale desde el local hacia Cloudflare.
- El agente en el PC del mostrador recibiendo los pedidos.
- Respaldos diarios de la base de datos.

```
Cliente (celular) ──HTTPS──► Cloudflare ◄──túnel saliente── Servidor del local
                                                           ├─ nginx (tienda y panel)
                                                           ├─ commerce (API)
                                                           ├─ PostgreSQL
                                                           └─ cloudflared
PC del mostrador ── red local ──► Servidor del local (agente, Bemovil, impresora)
```

## Servidor en el local o en la nube

| | Servidor en el local (esta guía) | VPS en la nube |
|---|---|---|
| Costo mensual | Luz e internet que ya pagan | USD 12 a 30 |
| Si se va la luz o internet del local | La tienda en línea se cae | Sigue recibiendo pedidos; el agente los recibe al volver |
| Puertos del router | Ninguno (Cloudflare Tunnel) | No aplica |
| Mantenimiento | Ustedes cuidan el equipo | El proveedor cuida el equipo |

Recomendación: empezar en el local con esta guía durante el piloto.
Si los cortes de luz o internet son frecuentes, mover el mismo `docker compose` a un VPS es cambiar de máquina; los pasos 4 a 8 son iguales.

## Lo que necesitas

| Qué | Detalle | Costo aproximado |
|---|---|---|
| Computador servidor | Mini PC o PC que quede encendido: 4 GB de RAM mínimo (8 GB mejor), disco SSD de 128 GB o más, conectado por cable al router | Reusar uno, o USD 150 a 300 un mini PC |
| UPS (regulador con batería) | Evita que un corte de luz corrompa la base de datos | USD 50 a 100 |
| Dominio | `.com`, `.co` o `.com.co` | Ver paso 1 |
| Cuenta de Cloudflare | Plan gratuito | Gratis |
| Cuenta de GitHub con acceso al repo privado | Para bajar el código | Gratis |

Los precios son referencias; confírmalos al comprar.

---

## Paso 1. Comprar el dominio

1. Elige el nombre. Corto, fácil de dictar por teléfono y sin guiones, por ejemplo `eliteintel.com.co`.
2. Compra el dominio en un registrador:
   - `.com`: Cloudflare Registrar (precio de costo, unos USD 10 a 12 al año), Namecheap o GoDaddy.
   - `.com.co` o `.co`: un registrador que venda dominios de Colombia (por ejemplo los acreditados en `cointernet.com.co`, Namecheap o GoDaddy); unos COP 60.000 a 150.000 al año según la extensión.
3. Activa la renovación automática: si el dominio vence, la tienda desaparece.
4. Usa un correo del negocio que siempre revisen; ahí llegan los avisos de renovación.

**Verificación**: el registrador muestra el dominio como tuyo y activo.

## Paso 2. Poner el dominio en Cloudflare

1. Crea una cuenta en `dash.cloudflare.com` y elige **Add a domain**; escribe tu dominio y el plan **Free**.
2. Cloudflare te da dos *nameservers* (algo como `ana.ns.cloudflare.com`).
3. En el panel del registrador, cambia los nameservers del dominio por esos dos. Si compraste en Cloudflare Registrar, este paso ya está hecho.
4. Espera la confirmación de Cloudflare (de minutos a 24 horas).

**Verificación**: en Cloudflare el dominio aparece como **Active**.

## Paso 3. Preparar el servidor

1. Instala **Ubuntu Server 24.04 LTS** en el computador servidor (una memoria USB con el instalador; opción por defecto, con OpenSSH).
2. Dale una **IP fija en la red local**: en el router, reserva una IP para ese equipo (DHCP reservation), por ejemplo `192.168.1.50`. El PC del mostrador la va a usar.
3. Configura el BIOS para que el equipo **encienda solo al volver la luz** (opción *Restore on AC power loss: Power On*).
4. Instala Docker:

   ```bash
   curl -fsSL https://get.docker.com | sh
   sudo usermod -aG docker $USER   # cierra sesión y vuelve a entrar
   docker compose version          # debe responder v2 o superior
   ```

**Verificación**: `docker run --rm hello-world` imprime el saludo.

## Paso 4. Traer el código

El repositorio es privado, así que el servidor necesita una llave de solo lectura:

```bash
ssh-keygen -t ed25519 -C "servidor-elite" -f ~/.ssh/elite_deploy -N ""
cat ~/.ssh/elite_deploy.pub
```

1. En GitHub: repo `macreat/APIElite-Intel` > **Settings** > **Deploy keys** > **Add deploy key**; pega la llave pública, deja **sin** marcar "Allow write access".
2. En el servidor:

   ```bash
   cat >> ~/.ssh/config <<'EOF'
   Host github-elite
     HostName github.com
     IdentityFile ~/.ssh/elite_deploy
   EOF
   sudo mkdir -p /srv && sudo chown $USER /srv
   git clone git@github-elite:macreat/APIElite-Intel.git /srv/elite
   cd /srv/elite
   ```

**Verificación**: `ls /srv/elite` muestra `docker-compose.yml` y `docker-compose.prod.yml`.

## Paso 5. Configurar los secretos

Crea el archivo `/srv/elite/.env.production` (no se sube a GitHub; está en `.gitignore`):

```bash
cd /srv/elite
cat > .env.production <<EOF
PUBLIC_BASE_URL=https://tudominio.com

POSTGRES_PASSWORD=$(openssl rand -hex 32)
JWT_SECRET=$(openssl rand -hex 32)
SIGNING_SECRET=$(openssl rand -hex 32)
WEBHOOK_SECRET=$(openssl rand -hex 32)

ADMIN_EMAIL=admin@tudominio.com
ADMIN_PASSWORD=CAMBIA-ESTA-CLAVE
OPERATOR_EMAIL=mostrador@tudominio.com
OPERATOR_PASSWORD=CAMBIA-ESTA-CLAVE

CLOUDFLARE_TUNNEL_TOKEN=se-completa-en-el-paso-6
LAN_PORT=3300

ELITE_CONNECTOR_URL=
ELITE_CONNECTOR_TOKEN=

STORE_WHATSAPP=
EOF
chmod 600 .env.production
nano .env.production   # cambia el dominio y las dos claves de acceso
```

- `PUBLIC_BASE_URL` es tu dominio con `https://` y sin barra al final.
- Las claves de administrador y operador deben tener al menos 12 caracteres. Guárdalas en un gestor de contraseñas.
- `STORE_WHATSAPP` es el WhatsApp del local, con indicativo de país y solo dígitos (por ejemplo `573001234567`).
  Los espacios y el signo `+` se ignoran.
  Si lo dejas vacío, la tienda no muestra la opción "Enviar por WhatsApp" en Impresiones.
  Si tiene menos de 10 o más de 15 dígitos, la plataforma no arranca y el error lo explica.
- **Guarda una copia de `.env.production` fuera del servidor** (por ejemplo en el gestor de contraseñas): sin `POSTGRES_PASSWORD` no se pueden restaurar los respaldos.

Qué cambia frente al modo de desarrollo (`docker-compose.prod.yml`):

| En desarrollo | En producción |
|---|---|
| Claves de ejemplo | Claves propias, obligatorias; si falta una, no arranca |
| El código OTP viaja en la respuesta (para pruebas) | Nunca se envía el código en la respuesta |
| Base de datos y API abiertas en el equipo | Solo se publica la tienda, y solo hacia la red local y el túnel |
| Agente de prueba con token fijo | Sin token de arranque; el token se crea desde el panel |
| Pago en línea con pasarela de prueba | Apagado (`ONLINE_PAYMENTS_ENABLED=false`): la tienda solo ofrece "En la tienda" hasta conectar una pasarela real |

## Paso 6. Crear el túnel de Cloudflare

1. En Cloudflare: **Zero Trust** > **Networks** > **Tunnels** > **Create a tunnel** > tipo **Cloudflared**; nómbralo `elite-local`.
2. En la pantalla de instalación, copia solo el **token** (la cadena larga después de `--token`). No instales nada más: el contenedor `cloudflared` ya viene en el proyecto.
3. Pega el token en `.env.production`, en `CLOUDFLARE_TUNNEL_TOKEN`.
4. En la pestaña **Public Hostname** del túnel agrega:

   | Campo | Valor |
   |---|---|
   | Subdomain | vacío (o `www` en una segunda entrada) |
   | Domain | tudominio.com |
   | Service type | HTTP |
   | URL | `frontend:80` |

5. En **SSL/TLS** del dominio, deja el modo **Full**.

Cloudflare maneja HTTPS y los WebSockets del panel y del agente; no hay que abrir ningún puerto en el router.

## Paso 7. Levantar la plataforma

```bash
cd /srv/elite
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.production ps
```

La primera vez tarda unos minutos (construye las imágenes y carga los 139 productos).
Los contenedores tienen `restart: unless-stopped`: si el equipo se reinicia, vuelven solos.

Para no escribir el comando largo, crea un alias:

```bash
echo "alias elite='docker compose -f /srv/elite/docker-compose.yml -f /srv/elite/docker-compose.prod.yml --env-file /srv/elite/.env.production'" >> ~/.bashrc
source ~/.bashrc
elite ps
```

**Verificación**:

- `curl -s http://localhost:3300/health` responde `"status":"ok"`.
- Desde un celular con datos (no con el wifi del local), `https://tudominio.com` abre la tienda con candado.
- `https://tudominio.com/admin` abre la entrada de personal y las claves del paso 5 funcionan.

## Paso 8. Instalar el agente en el PC del mostrador

El agente es el programa que recibe los pedidos en el PC donde se usa Bemovil y la impresora.

1. En el panel: **Agente** > **Nuevo dispositivo** > nombre `PC mostrador` > **Generar token**. Cópialo: se muestra una sola vez.
2. En el PC del mostrador (Windows):
   1. Instala **Node.js 20 LTS** desde `nodejs.org`, **Git**, y **SumatraPDF** (para el diálogo de impresión).
   2. Opcional, para imprimir archivos Word: **LibreOffice**.
   3. En una terminal:

      ```powershell
      git clone https://github.com/macreat/APIElite-Intel.git C:\elite
      cd C:\elite\app\agent
      npm ci
      npx playwright install chromium
      npm run build
      ```

      Si GitHub pide acceso, usa tu usuario o crea otra deploy key como en el paso 4.
   4. Abre el navegador del agente una vez e **inicia sesión en Bemovil** con la cuenta del negocio; la sesión queda guardada en el perfil del agente:

      ```powershell
      npx playwright open --user-data-dir=C:\elite\agent-data\browser-profile https://la-direccion-real-de-bimovil
      ```

3. Haz que el agente arranque con la sesión de Windows del operador, **no como servicio**: un servicio de Windows corre sin escritorio y la ventana de Bemovil nunca aparecería en pantalla.
   1. Crea `C:\elite\agent.cmd` con este contenido (el agente toma su configuración de estas variables):

      ```bat
      @echo off
      set ELITE_SERVER_URL=ws://192.168.1.50:3300/agent/ws
      set ELITE_DEVICE_TOKEN=el-token-del-panel
      set AGENT_MODE=desktop
      set BIMOVIL_URL=https://la-direccion-real-de-bimovil
      set DATA_DIR=C:\elite\agent-data
      cd /d C:\elite\app\agent
      node dist\index.js >> C:\elite\agent-data\agent.log 2>&1
      ```

      `192.168.1.50` es la IP fija del servidor (paso 3): por la red local, el agente no depende de internet para recibir los pedidos.
   2. Abre el **Programador de tareas** de Windows > **Crear tarea**:
      - General: "Ejecutar solo cuando el usuario haya iniciado sesión".
      - Desencadenadores: "Al iniciar la sesión" del usuario del mostrador.
      - Acciones: iniciar `C:\elite\agent.cmd`.
      - Configuración: "Si la tarea falla, reiniciar cada 1 minuto".
   3. Configura Windows para que ese usuario inicie sesión solo al encender (o que el operador inicie sesión al abrir la tienda).
   4. Protege `agent.cmd`: contiene el token del dispositivo. Si se filtra, revócalo en el panel y genera otro.
4. Corre la prueba de humo contra la página real de Bemovil. Usa el perfil donde iniciaste sesión, así que primero detén el agente (en el Programador de tareas, **Finalizar** la tarea); un perfil solo se abre en un navegador a la vez:

   ```powershell
   cd C:\elite\app\agent
   $env:BIMOVIL_SMOKE_URL="https://la-direccion-real-de-bimovil"
   $env:DATA_DIR="C:\elite\agent-data"
   npm test
   ```

   La prueba llena dos recargas de ejemplo y verifica que **nunca** se envíe el formulario. Vuelve a iniciar la tarea del agente al terminar.

   Si falla, copia los selectores reales del formulario en `BIMOVIL_SELECTORS` (una línea más en `agent.cmd`; ver `app/agent/README.md`).
5. En el panel, revoca cualquier otro dispositivo que no uses.

**Verificación**: en el panel, **Cola en vivo** muestra "Agente en línea", y una recarga de prueba abre Bemovil con los datos precargados.

## Paso 9. Primer día

1. En el panel, carga los **planes reales** por operador (**Planes**) y desactiva los de referencia.
2. Carga las **tarifas reales** de impresión (**Tarifas**); al guardar dejan de mostrarse como "valor de referencia".
3. Revisa precios y existencias del catálogo (**Catálogo**).
4. Haz un pedido de cada tipo desde un celular y ciérralo desde el panel.
5. Pon el dominio en el mostrador, en WhatsApp y en Google Business.

---

## Operación

### Respaldos diarios

```bash
sudo mkdir -p /srv/backups && sudo chown $USER /srv/backups
crontab -e
```

Agrega esta línea (respaldo a las 2:00 a. m., guarda 14 días):

```
0 2 * * * docker exec elite_postgres pg_dump -U elite elite | gzip > /srv/backups/elite-$(date +\%F).sql.gz && find /srv/backups -name 'elite-*.sql.gz' -mtime +14 -delete
```

Copia `/srv/backups` fuera del equipo al menos una vez por semana (disco externo o un servicio en la nube con `rclone`).
Un respaldo que solo vive en el mismo computador no protege contra un disco dañado.

Para restaurar:

```bash
gunzip -c /srv/backups/elite-AAAA-MM-DD.sql.gz | docker exec -i elite_postgres psql -U elite elite
```

Prueba una restauración una vez al mes en otro equipo.

### Actualizar a una versión nueva

```bash
cd /srv/elite
git pull
elite up -d --build
elite ps
```

### Borrar los pedidos de prueba antes de abrir

Deja la plataforma limpia para las pruebas en tiempo real.
Borra pedidos, archivos de impresión, notificaciones, mensajes, visitas y cuentas de clientes, y devuelve el inventario a los valores iniciales.
Conserva el catálogo, los planes, las tarifas, los usuarios del personal, el contenido de Conócenos, el QR de pagos y el WhatsApp vinculado.
No se puede deshacer: haz primero el respaldo.

```bash
cd /srv/elite
elite exec -T postgres pg_dump -U elite elite | gzip > ~/backups/elite-antes-de-limpiar-$(date +%Y%m%d-%H%M).sql.gz
elite exec commerce python -m commerce.maintenance reset-test-data --yes
```

El comando imprime cuántas filas borró de cada tabla.

### Ver qué está pasando

```bash
elite logs -f commerce     # API
elite logs -f cloudflared  # túnel
elite ps                   # estado de los contenedores
```

### Si algo falla

| Síntoma | Qué revisar |
|---|---|
| El dominio no abre | `elite logs cloudflared`; en Cloudflare, el túnel debe verse **Healthy** |
| El panel dice "Agente desconectado" | Que el PC del mostrador esté encendido, en la misma red y con la sesión del operador iniciada; revisa `C:\elite\agent-data\agent.log` |
| Se fue la luz | Con UPS y "Power On" en el BIOS, todo vuelve solo; los pedidos pendientes llegan al agente cuando reconecta |
| Se fue internet del local | La tienda en línea no recibe pedidos hasta que vuelva; el mostrador sigue funcionando por la red local |

## Paso 10. WhatsApp, SMS, pagos y Google

### Variables nuevas en `.env.production`

```bash
STORE_WHATSAPP=573001208303          # WhatsApp de la tienda (botón de impresiones, contacto)
STORE_NOTIFY_WHATSAPP=573001208303   # A dónde llegan los avisos de pedidos y pagos
TRANSFER_ACCOUNT=3012667435          # Solo para recibir pagos (Nequi)
TRANSFER_BANK=Nequi
BOT_TOKEN=$(openssl rand -hex 32)    # Secreto entre la API y el bot
SMS_PROVIDER=twilio                  # o none
TWILIO_ACCOUNT_SID=...
TWILIO_AUTH_TOKEN=...
TWILIO_FROM=+1...
# Opcionales: PREPAY_THRESHOLD_COP=10000, DEPOSIT_PERCENT=50, TRANSFER_EXPIRY_HOURS=24
```

Después: `elite up -d --build`.

### Vincular el bot de WhatsApp (una vez)

1. Entra a `https://tudominio.com/admin` con la cuenta de administrador.
2. **Ajustes > WhatsApp y SMS** muestra un código QR.
3. En el celular de la tienda (3001208303): WhatsApp > Ajustes > Dispositivos vinculados > Vincular un dispositivo, y escanea el QR.
4. La página dice **Conectado**. Envía un mensaje de prueba desde ahí mismo.

El bot queda vinculado como un WhatsApp Web; si se desvincula desde el celular, el panel vuelve a mostrar un QR.
Los mensajes que no salen se reintentan durante unos 30 minutos y la tabla de esa página dice qué pasó con cada uno.

### QR de pagos y Conócenos

En **Ajustes > Página de inicio y QR de pagos** sube el QR de Nequi, el video corto del local y la foto de quien atiende.
El QR de Bre-B / Nequi Negocios de la tienda ya viene en `data/seed_payment_qr.jpg` y se publica solo la primera vez que arranca el servidor; desde Ajustes se puede cambiar o quitar.

### Aparecer en Google

El sitio ya trae título, descripción, datos de negocio local (schema.org), `robots.txt` y `sitemap.xml`.
Para que Google lo muestre al buscar "élité" o "Elite Intel Pasto":

1. En [Google Search Console](https://search.google.com/search-console) agrega una propiedad de **dominio** con `xn--lit-9lad.com`; Google da un registro TXT que se agrega en Cloudflare (DNS > Add record > TXT).
2. En **Sitemaps** envía `https://xn--lit-9lad.com/sitemap.xml` y usa **Inspección de URLs > Solicitar indexación** para la página de inicio.
3. Crea o reclama el perfil de **Google Business** con la misma dirección, horario y WhatsApp, y pon el sitio web en el perfil: es lo que más ayuda en búsquedas locales.

## Antes de abrir al público

- [ ] Dominio activo en Cloudflare y renovación automática encendida.
- [ ] `.env.production` con claves propias y copia guardada fuera del servidor.
- [ ] `https://tudominio.com` abre desde datos móviles con candado.
- [ ] Agente en línea y prueba de humo de Bemovil superada con la página real.
- [ ] Planes y tarifas reales cargados; ningún "valor de referencia" visible.
- [ ] Respaldo diario funcionando y una restauración probada.
- [ ] Bot de WhatsApp **Conectado** en Ajustes y un mensaje de prueba recibido.
- [ ] QR de Nequi subido; una transferencia de prueba confirmada desde Pedidos.
- [ ] UPS conectada y encendido automático configurado.

## Lo que falta para la Fase 1

Estos puntos no bloquean el piloto, pero sí una salida comercial completa:

1. ~~Envío de códigos por SMS o WhatsApp~~: hecho (bot de WhatsApp y Twilio, paso 10).
2. **Pasarela de pago real** (Wompi o Mercado Pago). En producción el pago en línea está apagado, porque la pasarela de prueba deja que cualquiera apruebe su propio pago. Al conectar la real, se enciende con `ONLINE_PAYMENTS_ENABLED=true`.
3. ~~Avisos por WhatsApp~~: hecho con el bot vinculado (paso 10).
4. **Conector con Elite Intel** para que las ventas lleguen solas al kardex: llenar `ELITE_CONNECTOR_URL` y `ELITE_CONNECTOR_TOKEN` cuando Elite Intel sea accesible desde el servidor.
5. **Monitoreo** que avise por correo o WhatsApp si el sitio o el agente se caen (por ejemplo Uptime Kuma).
