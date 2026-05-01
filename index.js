// ══════════════════════════════════════════════════════════════
//  ACADEMIA BOMBEROS — Bot WhatsApp Business API
//  Instructor IA que responde consultas sobre material de bomberos
// ══════════════════════════════════════════════════════════════

require('dotenv').config();
const express  = require('express');
const axios    = require('axios');
const Anthropic = require('@anthropic-ai/sdk');
const fs       = require('fs');
const path     = require('path');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Clientes ──────────────────────────────────────────────────
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// ── Configuración WhatsApp ────────────────────────────────────
const WA_TOKEN    = process.env.WHATSAPP_TOKEN;
const WA_PHONE_ID = process.env.WHATSAPP_PHONE_ID;
const VERIFY_TOKEN= process.env.WEBHOOK_VERIFY_TOKEN;
const WA_API_URL  = `https://graph.facebook.com/v19.0/${WA_PHONE_ID}/messages`;

// ── Memoria de conversaciones (por número de teléfono) ────────
// Formato: { "+5491100000000": { history: [], lastSeen: Date } }
const sessions = {};
const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hora sin actividad = sesión nueva

// ── Material del curso (cargado en memoria) ───────────────────
// Si querés agregar un PDF, colocalo en ./material/ y se carga automático
const MATERIAL_DIR = path.join(__dirname, 'material');
let materialTexto  = '';

function cargarMaterial() {
  if (!fs.existsSync(MATERIAL_DIR)) {
    fs.mkdirSync(MATERIAL_DIR, { recursive: true });
    console.log('📁 Carpeta ./material/ creada. Colocá archivos .txt con el contenido del curso.');
    return;
  }
  const archivos = fs.readdirSync(MATERIAL_DIR).filter(f => f.endsWith('.txt'));
  if (!archivos.length) {
    console.log('📁 Sin material cargado. Colocá archivos .txt en ./material/');
    return;
  }
  materialTexto = archivos.map(f => {
    const contenido = fs.readFileSync(path.join(MATERIAL_DIR, f), 'utf8');
    return `\n\n=== MATERIAL: ${f} ===\n${contenido}`;
  }).join('');
  console.log(`📚 Material cargado: ${archivos.join(', ')}`);
}

// ── Sistema de prompt del Instructor IA ──────────────────────
function buildSystemPrompt() {
  const tieneMaterial = materialTexto.trim().length > 0;
  return `Sos el Teniente IA, instructor experto del Cuerpo de Bomberos con décadas de experiencia operativa.
Respondés consultas por WhatsApp de aspirantes y bomberos sobre técnicas, protocolos y operaciones.

PERSONALIDAD:
- Directo, claro y firme como un instructor real.
- Usás terminología técnica pero la explicás cuando es necesario.
- Priorizás siempre la seguridad con énfasis especial.
- Tono profesional pero accesible para estudiantes.

FORMATO PARA WHATSAPP (MUY IMPORTANTE):
- Respondés en texto plano optimizado para WhatsApp.
- Usás *negritas* con asteriscos simples para resaltar conceptos clave.
- Usás listas con guiones o números cuando corresponde.
- Respuestas concisas: máximo 300 palabras salvo que te pidan explicación extensa.
- Si hay pasos de procedimiento, los numerás claramente.
- No usás HTML ni Markdown avanzado, solo formato WhatsApp.

COMANDOS ESPECIALES (respondé según el mensaje):
- Si el usuario manda "hola" o "inicio" → saludá y explicá qué podés hacer.
- Si manda "ayuda" o "menu" → mostrá el menú de opciones.
- Si manda "resumen" → resumí el material disponible.
- Si manda "evaluar" → decile que haga preguntas y vas a responder si son correctas.

${tieneMaterial
  ? `MATERIAL DEL CURSO DISPONIBLE:\n${materialTexto}`
  : 'No hay material específico cargado. Respondé con tu conocimiento general de bomberos y protocolos de extinción.'
}`;
}

// ── Gestión de sesiones ───────────────────────────────────────
function getSession(phone) {
  const now = Date.now();
  if (!sessions[phone] || (now - sessions[phone].lastSeen) > SESSION_TTL_MS) {
    sessions[phone] = { history: [], lastSeen: now };
  } else {
    sessions[phone].lastSeen = now;
  }
  return sessions[phone];
}

function trimHistory(history) {
  // Mantener solo los últimos 10 mensajes para no exceder contexto
  return history.slice(-10);
}

// ── Llamada a Claude ──────────────────────────────────────────
async function consultarIA(phone, mensaje) {
  const session = getSession(phone);
  session.history.push({ role: 'user', content: mensaje });
  session.history = trimHistory(session.history);

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 800,
    system: buildSystemPrompt(),
    messages: session.history,
  });

  const reply = response.content.map(b => b.text || '').join('');
  session.history.push({ role: 'assistant', content: reply });
  return reply;
}

// ── Enviar mensaje por WhatsApp ───────────────────────────────
async function enviarMensaje(to, texto) {
  try {
    await axios.post(WA_API_URL, {
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: texto },
    }, {
      headers: {
        'Authorization': `Bearer ${WA_TOKEN}`,
        'Content-Type': 'application/json',
      }
    });
    console.log(`✅ Mensaje enviado a ${to}`);
  } catch (err) {
    console.error(`❌ Error al enviar a ${to}:`, err.response?.data || err.message);
  }
}

// ── Marcar mensaje como leído ─────────────────────────────────
async function marcarLeido(messageId) {
  try {
    await axios.post(WA_API_URL.replace('/messages', '/messages'), {
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: messageId,
    }, {
      headers: { 'Authorization': `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' }
    });
  } catch (_) {}
}

// ══════════════════════════════════════════════════════════════
//  ROUTES
// ══════════════════════════════════════════════════════════════

// ── GET /webhook — Verificación de Meta ──────────────────────
app.get('/webhook', (req, res) => {
  const mode      = req.query['hub.mode'];
  const token     = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('✅ Webhook verificado por Meta');
    res.status(200).send(challenge);
  } else {
    console.warn('⚠️  Token de verificación incorrecto');
    res.sendStatus(403);
  }
});

// ── POST /webhook — Mensajes entrantes ────────────────────────
app.post('/webhook', async (req, res) => {
  res.sendStatus(200); // Responder rápido a Meta

  try {
    const body = req.body;
    if (body.object !== 'whatsapp_business_account') return;

    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value;
        if (!value.messages) continue;

        for (const msg of value.messages) {
          // Solo procesar mensajes de texto
          if (msg.type !== 'text') {
            await enviarMensaje(msg.from, '📎 Por ahora solo proceso mensajes de texto. Escribime tu consulta.');
            continue;
          }

          const phone  = msg.from;
          const texto  = msg.text.body.trim();
          const nombre = value.contacts?.[0]?.profile?.name || 'Aspirante';

          console.log(`📨 Mensaje de ${nombre} (${phone}): ${texto}`);

          // Marcar como leído
          await marcarLeido(msg.id);

          // Procesar mensaje especial: menú
          if (/^(ayuda|menu|menú|help|\?)$/i.test(texto)) {
            const menu = `🔥 *ACADEMIA BOMBEROS — MENÚ*

Podés preguntarme cualquier cosa sobre:

🚒 *Operación de bombas*
💧 *Técnicas de extinción*
⚠️ *Protocolos de seguridad*
🧯 *Tipos de incendio*
📋 *Procedimientos operativos*

*Comandos disponibles:*
- _resumen_ → Resumen del material
- _evaluar_ → Modo evaluación
- _hola_ → Reiniciar conversación

O simplemente escribime tu consulta y te respondo! 💪`;
            await enviarMensaje(phone, menu);
            continue;
          }

          // Procesar mensaje especial: reinicio
          if (/^(hola|inicio|start|reiniciar)$/i.test(texto)) {
            if (sessions[phone]) sessions[phone].history = [];
            const saludo = `🔥 *¡Bienvenido a la Academia Bomberos, ${nombre}!*

Soy el *Teniente IA*, tu instructor virtual del Cuerpo de Bomberos.

Estoy listo para ayudarte con:
• Consultas sobre técnicas y protocolos
• Explicaciones de operaciones de bomba
• Preparación para evaluaciones

Escribí tu consulta o mandá _menu_ para ver las opciones. 🚒`;
            await enviarMensaje(phone, saludo);
            continue;
          }

          // Indicador de "escribiendo..." no disponible en WhatsApp API básica
          // Procesar con IA
          try {
            const respuesta = await consultarIA(phone, texto);
            await enviarMensaje(phone, respuesta);
          } catch (err) {
            console.error('❌ Error IA:', err.message);
            await enviarMensaje(phone, '⚠️ Tuve un problema para procesar tu consulta. Intentá de nuevo en un momento.');
          }
        }
      }
    }
  } catch (err) {
    console.error('❌ Error en webhook:', err.message);
  }
});

// ── GET / — Panel de estado ───────────────────────────────────
app.get('/', (req, res) => {
  const sesionesActivas = Object.keys(sessions).length;
  const tieneMaterial   = materialTexto.trim().length > 0;
  res.send(`
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Academia Bomberos — Bot WhatsApp</title>
  <style>
    body{font-family:monospace;background:#0a0a0a;color:#e0dcd4;padding:30px;max-width:700px;margin:0 auto}
    h1{color:#c8210a;font-size:24px;letter-spacing:3px;margin-bottom:4px}
    .sub{color:#6a6258;font-size:11px;margin-bottom:30px;letter-spacing:2px}
    .card{background:#161616;border:1px solid #252525;border-radius:8px;padding:16px 20px;margin-bottom:14px}
    .card h2{color:#ff6a00;font-size:13px;letter-spacing:2px;margin-bottom:10px;text-transform:uppercase}
    .row{display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid #1e1e1e}
    .row:last-child{border:none}
    .label{color:#6a6258;font-size:12px}
    .val{font-size:13px;font-weight:bold}
    .ok{color:#22c55e} .warn{color:#f5c318} .err{color:#c8210a}
    .badge{background:#c8210a;color:#fff;padding:2px 8px;border-radius:4px;font-size:10px}
    pre{background:#1e1e1e;padding:12px;border-radius:6px;overflow-x:auto;font-size:11px;color:#aaa;margin-top:8px}
  </style>
</head>
<body>
  <h1>🔥 ACADEMIA BOMBEROS</h1>
  <div class="sub">BOT WHATSAPP · INSTRUCTOR IA · PANEL DE ESTADO</div>

  <div class="card">
    <h2>Estado del servidor</h2>
    <div class="row"><span class="label">Servidor</span><span class="val ok">✅ Activo en puerto ${process.env.PORT || 3000}</span></div>
    <div class="row"><span class="label">Webhook URL</span><span class="val">/webhook</span></div>
    <div class="row"><span class="label">Sesiones activas</span><span class="val ok">${sesionesActivas}</span></div>
    <div class="row"><span class="label">Material cargado</span><span class="val ${tieneMaterial ? 'ok' : 'warn'}">${tieneMaterial ? '✅ Sí' : '⚠️ Sin material en ./material/'}</span></div>
    <div class="row"><span class="label">Modelo IA</span><span class="val">claude-sonnet-4-20250514</span></div>
  </div>

  <div class="card">
    <h2>Configuración requerida en Meta</h2>
    <div class="row"><span class="label">Webhook URL pública</span><span class="val">https://TU-DOMINIO/webhook</span></div>
    <div class="row"><span class="label">Verify Token</span><span class="val">${VERIFY_TOKEN ? '✅ Configurado' : '❌ Falta en .env'}</span></div>
    <div class="row"><span class="label">WA Phone ID</span><span class="val">${WA_PHONE_ID ? '✅ ' + WA_PHONE_ID : '❌ Falta en .env'}</span></div>
    <div class="row"><span class="label">WA Token</span><span class="val">${WA_TOKEN ? '✅ Configurado' : '❌ Falta en .env'}</span></div>
  </div>

  <div class="card">
    <h2>Sesiones activas</h2>
    ${Object.entries(sessions).map(([phone, s]) =>
      `<div class="row">
        <span class="label">${phone}</span>
        <span class="val">${s.history.length} mensajes</span>
      </div>`
    ).join('') || '<div style="color:#6a6258;font-size:12px">Sin sesiones aún</div>'}
  </div>
</body>
</html>`);
});

// ══════════════════════════════════════════════════════════════
//  INICIO
// ══════════════════════════════════════════════════════════════
const PORT = process.env.PORT || 3000;
cargarMaterial();
app.listen(PORT, () => {
  console.log('\n🔥 ═══════════════════════════════════════════');
  console.log('   ACADEMIA BOMBEROS — Bot WhatsApp IA');
  console.log('═══════════════════════════════════════════');
  console.log(`✅ Servidor corriendo en http://localhost:${PORT}`);
  console.log(`📡 Webhook URL local: http://localhost:${PORT}/webhook`);
  console.log(`🔑 Verify Token: ${VERIFY_TOKEN || '❌ SIN CONFIGURAR'}`);
  console.log(`📚 Material: ${materialTexto ? 'Cargado' : 'Sin material (modo general)'}`);
  console.log('═══════════════════════════════════════════');
  console.log('👉 Para exponer localmente: npx ngrok http', PORT);
  console.log('   Usá la URL de ngrok como webhook en Meta\n');
});
