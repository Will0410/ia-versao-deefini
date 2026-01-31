// backend/services/deliveryService.js
import dotenv from "dotenv";
dotenv.config();

import DeliveryLog from "../models/DeliveryLog.js";
import nodemailer from "nodemailer";
import axios from "axios";

const MAX_RETRIES = Number(process.env.MAX_RETRIES || 4);

// WHAPI (WhatsApp)
const WHAPI_TOKEN = process.env.WHAPI_TOKEN || "";
const WHAPI_BASE = process.env.WHAPI_BASE || "https://gate.whapi.cloud";
const WHAPI_TEXT_PATH = process.env.WHAPI_TEXT_PATH || "/messages/text";

// Email
const SMTP_HOST = process.env.SMTP_HOST;
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const MAIL_USER = process.env.MAIL_USER;
const MAIL_PASS = process.env.MAIL_PASS;

function now() {
  return new Date();
}

function normalizeAxiosError(err) {
  const status = err?.response?.status;
  const data = err?.response?.data;
  return {
    message: err?.message || "Unknown error",
    code: err?.code,
    status,
    data,
  };
}

// axios client
const http = axios.create({
  timeout: 30_000,
  headers: { "Content-Type": "application/json" },
});

// nodemailer singleton
let _transporter = null;
function getTransporter() {
  if (_transporter) return _transporter;
  _transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: false,
    auth: { user: MAIL_USER, pass: MAIL_PASS },
    authMethod: "LOGIN",
    tls: { rejectUnauthorized: false },
  });
  return _transporter;
}

async function notifyAdmin(subject, text) {
  try {
    const admin = process.env.ALERT_EMAIL || MAIL_USER;
    if (!admin) return;
    const transporter = getTransporter();
    await transporter.sendMail({ from: MAIL_USER, to: admin, subject, text });
  } catch (e) {
    console.error("❌ notifyAdmin error:", e?.message || e);
  }
}

async function sendToWhatsApp({ to, body }) {
  if (!WHAPI_TOKEN) throw new Error("WHAPI_TOKEN ausente no .env");
  if (!to || !body) throw new Error("WhatsApp inválido: precisa { to, body }");

  return http.post(
    `${WHAPI_BASE}${WHAPI_TEXT_PATH}`,
    { to, body },
    { headers: { Authorization: `Bearer ${WHAPI_TOKEN}` } }
  );
}

async function sendToEmail({ to, subject, text }) {
  if (!to) throw new Error("Email inválido: to ausente");
  if (!MAIL_USER || !MAIL_PASS) throw new Error("SMTP inválido: MAIL_USER/MAIL_PASS ausentes");

  const transporter = getTransporter();
  return transporter.sendMail({
    from: MAIL_USER,
    to,
    subject: subject || "Mensagem",
    text: text || "",
  });
}

/**
 * Lock atômico:
 * pega um log e seta status=sending apenas se estiver apto a enviar agora
 */
async function lockForSend(logId) {
  const n = now();

  const retryDue = {
    status: "retrying",
    $or: [{ nextRetryAt: null }, { nextRetryAt: { $lte: n } }],
  };

  const scheduledDue = {
    status: "scheduled",
    $or: [
      { scheduledFor: { $ne: null, $lte: n } },
      { scheduledFor: null, scheduledAt: { $ne: null, $lte: n } }, // compat
    ],
  };

  const locked = await DeliveryLog.findOneAndUpdate(
    {
      _id: logId,
      $or: [{ status: "pending" }, retryDue, scheduledDue],
    },
    {
      $set: { status: "sending", pickedAt: n },
    },
    { new: true }
  );

  return locked; // null => não estava pronto ou já foi pego
}

export async function sendWithRetry(logId) {
  return processDelivery(logId);
}

export async function processDelivery(logId) {
  const log = await lockForSend(logId);
  if (!log) return null;

  try {
    // incrementa attempts na hora do envio
    log.attempts = (log.attempts || 0) + 1;
    await log.save();

    let resp;

    if (log.channel === "whatsapp") {
      const body = String(log.payload?.body ?? "").trim();
      if (!log.to || !body) throw new Error("WhatsApp payload inválido (to e payload.body obrigatórios)");
      resp = await sendToWhatsApp({ to: log.to, body });
    } else if (log.channel === "email") {
      const subject = String(log.payload?.subject ?? "Mensagem").trim();
      const text = String(log.payload?.body ?? "").trim();
      if (!log.to || !text) throw new Error("Email payload inválido (to e payload.body obrigatórios)");
      resp = await sendToEmail({ to: log.to, subject, text });
    } else if (log.channel === "webhook") {
      throw new Error("webhook ainda não implementado");
    } else {
      throw new Error(`Channel not supported: ${log.channel}`);
    }

    log.status = "sent";
    log.response = resp?.data ?? resp;
    log.lastError = null;
    log.nextRetryAt = null;
    await log.save();

    return log;
  } catch (err) {
    const axErr = normalizeAxiosError(err);
    log.lastError = axErr;
    log.response = null;

    // acabou tentativas => failed
    if ((log.attempts || 0) >= MAX_RETRIES) {
      log.status = "failed";
      log.nextRetryAt = null;
      await log.save();

      await notifyAdmin(
        `Falha de envio (${log.channel}) para ${log.to}`,
        [
          `Tentativas: ${log.attempts}`,
          `Erro: ${JSON.stringify(axErr, null, 2)}`,
          `Payload: ${JSON.stringify(log.payload, null, 2)}`,
        ].join("\n\n")
      );

      return log;
    }

    // retry exponencial em minutos: 1,2,4,8...
    const delayMinutes = Math.pow(2, Math.max(0, (log.attempts || 1) - 1));
    log.status = "retrying";
    log.nextRetryAt = new Date(Date.now() + delayMinutes * 60_000);
    await log.save();

    return log;
  }
}

/**
 * Processa em lote tudo que estiver due:
 * - pending
 * - scheduled vencido
 * - retrying vencido
 */
export async function processDueDeliveries({ limit = 50 } = {}) {
  const n = now();

  const due = await DeliveryLog.find({
    $or: [
      { status: "pending" },
      { status: "retrying", $or: [{ nextRetryAt: null }, { nextRetryAt: { $lte: n } }] },
      {
        status: "scheduled",
        $or: [
          { scheduledFor: { $ne: null, $lte: n } },
          { scheduledFor: null, scheduledAt: { $ne: null, $lte: n } },
        ],
      },
    ],
  })
    .sort({ scheduledFor: 1, scheduledAt: 1, nextRetryAt: 1, createdAt: 1 })
    .limit(limit)
    .select("_id");

  const results = [];
  for (const item of due) {
    const r = await processDelivery(item._id);
    if (r) results.push(r);
  }
  return results;
  
}



