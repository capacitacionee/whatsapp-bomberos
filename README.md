# 🔥 Academia Bomberos — Bot WhatsApp Business API

Bot de WhatsApp con Instructor IA para el Cuerpo de Bomberos. Responde consultas sobre técnicas, protocolos y operaciones basándose en el material que cargues.

---

## ✅ REQUISITOS PREVIOS

- [Node.js](https://nodejs.org) v18 o superior
- Cuenta de [Meta for Developers](https://developers.facebook.com)
- API Key de [Anthropic](https://console.anthropic.com)
- [ngrok](https://ngrok.com) (gratuito, para exponer el servidor local)

---

## 🚀 INSTALACIÓN PASO A PASO

### 1. Instalar dependencias

```bash
cd whatsapp-bomberos
npm install
```

### 2. Configurar variables de entorno

```bash
cp .env.example .env
```

Editá el archivo `.env` con tus credenciales:

```env
ANTHROPIC_API_KEY=sk-ant-XXXXXXX       # Tu API key de Anthropic
WHATSAPP_TOKEN=EAAxxxxxxxxxxxxxxx       # Token de WhatsApp Business
WHATSAPP_PHONE_ID=123456789012345       # ID del número de WA Business
WEBHOOK_VERIFY_TOKEN=bomberos_secreto   # Cualquier string que elijas
PORT=3000
```

### 3. Agregar material del curso (opcional)

Creá la carpeta `material/` y colocá archivos `.txt` con el contenido del curso:

```
whatsapp-bomberos/
  material/
    bombas.txt          ← contenido sobre bombas
    protocolos.txt      ← protocolos de seguridad
    tecnicas.txt        ← técnicas de extinción
```

Si no hay material, el bot responde con conocimiento general de bomberos.

### 4. Iniciar el servidor

```bash
npm start
```

Vas a ver:
```
✅ Servidor corriendo en http://localhost:3000
📡 Webhook URL local: http://localhost:3000/webhook
```

---

## 🌐 CONFIGURAR WHATSAPP BUSINESS API EN META

### Paso 1 — Crear la app en Meta for Developers

1. Ir a https://developers.facebook.com/apps
2. Clic en **"Crear app"**
3. Tipo: **Empresa** → Siguiente
4. Nombre: `Academia Bomberos` → Crear
5. Agregar producto: **WhatsApp** → Configurar

### Paso 2 — Obtener credenciales

En el panel de WhatsApp:

| Credencial | Dónde está |
|---|---|
| `WHATSAPP_PHONE_ID` | API Setup → Phone number ID |
| `WHATSAPP_TOKEN` | API Setup → Temporary access token (o crear token permanente) |

### Paso 3 — Exponer el servidor local con ngrok

En una terminal nueva:

```bash
# Instalar ngrok si no lo tenés
npm install -g ngrok

# Exponer el puerto 3000
ngrok http 3000
```

Ngrok te da una URL pública como:
```
https://abc123.ngrok-free.app
```

### Paso 4 — Configurar el Webhook en Meta

1. En Meta → WhatsApp → Configuration → **Webhook**
2. Clic en **Edit**
3. Completar:
   - **Callback URL:** `https://abc123.ngrok-free.app/webhook`
   - **Verify token:** el mismo que pusiste en `.env` (ej: `bomberos_secreto`)
4. Clic en **Verify and Save**
5. Suscribirse a: `messages` ✅

### Paso 5 — Agregar número de prueba

En Meta → WhatsApp → API Setup:
1. Agregar tu número personal como destinatario de prueba
2. Seguir las instrucciones de verificación

---

## 💬 USO DEL BOT

Una vez configurado, el bot responde automáticamente en WhatsApp:

| Mensaje | Respuesta |
|---|---|
| `hola` | Saludo y presentación |
| `menu` o `ayuda` | Menú de opciones |
| `resumen` | Resumen del material cargado |
| Cualquier pregunta | Respuesta del Instructor IA |

### Ejemplos de consultas:
- *"¿Cómo opero la bomba con agua del tanque?"*
- *"Explicame qué es la cavitación"*
- *"¿Cuáles son los pasos para operación por succión?"*
- *"¿Qué presión necesita una lanza regulable?"*

---

## 📁 ESTRUCTURA DEL PROYECTO

```
whatsapp-bomberos/
├── index.js          ← Servidor principal
├── package.json      ← Dependencias
├── .env              ← Variables de entorno (¡no subir a git!)
├── .env.example      ← Plantilla de configuración
├── .gitignore        ← Excluir .env y node_modules
├── README.md         ← Esta guía
└── material/         ← Archivos .txt con el contenido del curso
    └── bombas.txt
```

---

## 🔄 PARA PRODUCCIÓN (servidor real)

Si querés que el bot corra 24/7 sin depender de ngrok:

1. **Railway** (gratis): https://railway.app → Deploy desde GitHub
2. **Render** (gratis): https://render.com → Web Service
3. **VPS** (DigitalOcean, Linode): usar PM2 para mantener el proceso

Con cualquiera de estos, reemplazás la URL de ngrok por la URL del servidor en el Webhook de Meta.

---

## ⚠️ SOLUCIÓN DE PROBLEMAS

| Problema | Solución |
|---|---|
| Webhook no verifica | Verificar que el `WEBHOOK_VERIFY_TOKEN` en `.env` coincida exactamente con el configurado en Meta |
| Bot no responde | Verificar que ngrok esté corriendo y la URL sea la correcta en Meta |
| Error de token | El token temporal de Meta expira en 24hs — crear un token permanente de sistema |
| "No hay material" | Crear carpeta `material/` y agregar archivos `.txt` |

---

## 📞 SOPORTE

Panel de estado: http://localhost:3000 (mientras el servidor esté corriendo)
