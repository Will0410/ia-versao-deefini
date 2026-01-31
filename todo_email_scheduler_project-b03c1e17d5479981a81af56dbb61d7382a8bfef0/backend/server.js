// backend/server.js (ESM)
import dotenv from "dotenv";
dotenv.config();

import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import path from "path";
import fs from "fs";
import nodemailer from "nodemailer";
import { fileURLToPath, pathToFileURL } from "url";

import Todo from "./models/Todo.js";
import DeliveryLog from "./models/DeliveryLog.js";

import aiChatbotRoutes from "./routes/aiChatbot.js";
import authRoutes from "./routes/auth.js";
import subsRoutes from "./routes/subscriptions.js";
import historyRoutes from "./routes/history.js";
import statsRoutes from "./routes/stats.js";

import { sendWithRetry } from "./services/deliveryService.js";
import { startScheduler } from "./scheduler.js";

// ==========================
// FIX __dirname (ESM)
// ==========================
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ==========================
// ENV SANITIZER
// ==========================
const clean = (v) => String(v || "").replace(/"/g, "").trim();

const SMTP_HOST = clean(process.env.SMTP_HOST);
const SMTP_PORT = Number(clean(process.env.SMTP_PORT || 587));
const MAIL_USER = clean(process.env.MAIL_USER);
const MAIL_PASS = clean(process.env.MAIL_PASS);

const PORT = Number(clean(process.env.PORT || 5000));
const MONGO_URI = clean(process.env.MONGO_URI);

if (!MONGO_URI) {
  console.error("❌ MONGO_URI não definido no .env");
  process.exit(1);
}

// ==========================
// SMTP DEBUG
// ==========================
console.log("🔎 SMTP DEBUG:");
console.log("HOST:", SMTP_HOST);
console.log("PORT:", SMTP_PORT);
console.log("USER:", MAIL_USER);
console.log("PASS:", MAIL_PASS ? "OK" : "❌ MISSING");

// ==========================
// EXPRESS
// ==========================
const app = express();

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",").map((s) => s.trim()) : true,
    credentials: false,
  })
);
app.use(express.json({ limit: "1mb" }));

// ==========================
// SMTP TRANSPORT (Brevo/Gmail/SMTP)
// ==========================
export const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port: SMTP_PORT,
  secure: false, // STARTTLS
  auth: { user: MAIL_USER, pass: MAIL_PASS },
  authMethod: "LOGIN",
  tls: { rejectUnauthorized: false },
});

// TEST SMTP (não derruba server)
transporter.verify((err) => {
  if (err) console.error("❌ SMTP ERROR:", err.message);
  else console.log("✅ SMTP conectado com sucesso!");
});

// ==========================
// OPTIONAL ROUTE LOADER
// ==========================
async function loadOptionalRoute(relativePath) {
  try {
    const abs = path.join(__dirname, relativePath);
    if (!fs.existsSync(abs)) return null;
    const mod = await import(pathToFileURL(abs).href);
    return mod.default || null;
  } catch (e) {
    console.warn(`⚠️ Falha ao carregar ${relativePath}:`, e?.message || e);
    return null;
  }
}

// ==========================
// WHATSAPP CRON LOADER (opcional)
// ==========================
async function loadWhatsappScheduler() {
  const abs = path.join(__dirname, "cron", "whatsappCron.js");
  if (!fs.existsSync(abs)) return null;
  try {
    const mod = await import(pathToFileURL(abs).href);
    return mod.startWhatsappScheduler || mod.default || null;
  } catch (e) {
    console.warn("⚠️ Erro ao importar whatsappCron.js:", e?.message || e);
    return null;
  }
}

// ==========================
// API ROUTES
// ==========================
app.use("/api/ai", aiChatbotRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/subscriptions", subsRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/stats", statsRoutes);

// ==========================
// HEALTHCHECK
// ==========================
app.get("/api/health", async (_req, res) => {
  const mongoOk = mongoose.connection?.readyState === 1;
  res.json({
    ok: true,
    uptime: process.uptime(),
    mongoOk,
    timestamp: new Date().toISOString(),
  });
});

// ==========================
// Helpers
// ==========================
function normalizePhone(raw) {
  const s = String(raw || "").trim();
  return s.replace(/[^\d]/g, "");
}

function parseWhenISO(body) {
  return (
    body?.whenISO ||
    body?.when ||
    body?.due ||
    body?.scheduledFor ||
    body?.scheduledAt ||
    null
  );
}

function pickText(body) {
  return String(body?.text ?? body?.body ?? body?.message ?? "").trim();
}

function pickTo(body) {
  return normalizePhone(body?.to ?? body?.phone ?? body?.number ?? body?.whatsapp);
}

function isValidFutureDate(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return false;
  // tolerância -2s
  return d.getTime() >= Date.now() - 2000;
}

function hasTimezoneInfo(iso) {
  // tem Z ou +hh:mm ou -hh:mm
  return /Z$|[+-]\d{2}:\d{2}$/.test(String(iso || ""));
}

function toSaoPauloISO(isoLike) {
  // Se já tiver timezone, não mexe
  const s = String(isoLike || "").trim();
  if (!s) return null;

  if (hasTimezoneInfo(s)) return s;

  // Se vier "2026-01-30T19:24" ou "2026-01-30T19:24:00"
  // assume horário do Brasil (-03:00)
  const withSeconds = s.length === 16 ? `${s}:00` : s;
  return `${withSeconds}-03:00`;
}

// ==========================
// WHATSAPP SEND (IMEDIATO)
// POST /api/send-whatsapp  { to|phone|number|whatsapp, text|body|message }
// ==========================
app.post("/api/send-whatsapp", async (req, res) => {
  try {
    const to = pickTo(req.body);
    const text = pickText(req.body);

    if (!to || !text) {
      return res.status(400).json({
        error: "Campos obrigatórios: to e text/body/message",
        received: { to: !!to, text: !!text },
      });
    }

    const log = await DeliveryLog.create({
      channel: "whatsapp",
      to,
      payload: { body: text },
      status: "pending",
      attempts: 0,
      scheduledFor: null,
      scheduledAt: null,
      nextRetryAt: null,
      lastError: null,
      response: null,
    });

    // dispara async (não trava request)
    sendWithRetry(log._id).catch((e) =>
      console.error("sendWithRetry(whatsapp) error:", e?.message || e)
    );

    res.json({ ok: true, queued: true, logId: String(log._id) });
  } catch (err) {
    console.error("❌ SEND WHATSAPP:", err?.message || err);
    res.status(500).json({ error: "Erro ao enviar WhatsApp" });
  }
});

// ✅ Alias: /api/whatsapp/send
app.post("/api/whatsapp/send", (req, res) => {
  req.url = "/api/send-whatsapp";
  return app._router.handle(req, res, () => {});
});

// ==========================
// WHATSAPP SCHEDULE (AGENDADO)
// POST /api/whatsapp/schedule
// body: { to|phone|number|whatsapp, text|body|message, whenISO|when|due|scheduledFor }
// ==========================
app.post("/api/whatsapp/schedule", async (req, res) => {
  try {
    const to = pickTo(req.body);
    const text = pickText(req.body);
    const rawWhenISO = parseWhenISO(req.body);

    if (!to || !text || !rawWhenISO) {
      return res.status(400).json({
        error:
          "Campos obrigatórios: to, text/body/message, whenISO/when/due/scheduledFor",
        received: { to: !!to, text: !!text, whenISO: !!rawWhenISO },
      });
    }

    // ✅ Corrige timezone automaticamente para BR caso venha sem offset
    const fixedISO = toSaoPauloISO(rawWhenISO);
    const when = new Date(fixedISO);

    if (!isValidFutureDate(when)) {
      return res.status(400).json({
        error: "Data inválida ou no passado. Envie um ISO válido e futuro.",
        rawWhenISO,
        parsedWhenISO: fixedISO,
        nowBR: new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }),
        nowUTC: new Date().toISOString(),
      });
    }

    const log = await DeliveryLog.create({
      channel: "whatsapp",
      to,
      payload: { body: text },
      status: "scheduled",
      attempts: 0,
      scheduledFor: when,
      scheduledAt: when, // compat
      nextRetryAt: null,
      lastError: null,
      response: null,
    });

    res.json({
      ok: true,
      scheduled: true,
      logId: String(log._id),
      receivedWhenISO: rawWhenISO,
      parsedWhenISO: fixedISO,
      scheduledForUTC: when.toISOString(),
      scheduledForBR: when.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }),
    });
  } catch (err) {
    console.error("❌ SCHEDULE WHATSAPP:", err?.message || err);
    res.status(500).json({ error: "Erro ao agendar WhatsApp" });
  }
});

// ==========================
// EMAIL SEND (IMEDIATO) — teste SMTP rápido
// POST /api/email/send { to, subject, text|body }
// ==========================
app.post("/api/email/send", async (req, res) => {
  try {
    const to = String(req.body?.to || "").trim();
    const subject = String(req.body?.subject || "Mensagem").trim();
    const text = String(req.body?.text ?? req.body?.body ?? "").trim();

    if (!to || !text) {
      return res.status(400).json({
        error: "Campos obrigatórios: to, text/body",
        received: { to: !!to, text: !!text },
      });
    }

    const log = await DeliveryLog.create({
      channel: "email",
      to,
      payload: { subject, body: text },
      status: "pending",
      attempts: 0,
      scheduledFor: null,
      scheduledAt: null,
      nextRetryAt: null,
      lastError: null,
      response: null,
    });

    sendWithRetry(log._id).catch((e) =>
      console.error("sendWithRetry(email) error:", e?.message || e)
    );

    res.json({ ok: true, queued: true, logId: String(log._id) });
  } catch (err) {
    console.error("❌ SEND EMAIL:", err?.message || err);
    res.status(500).json({ error: "Erro ao enviar Email" });
  }
});

// ==========================
// EMAIL SCHEDULE (AGENDADO)
// POST /api/email/schedule { to, subject, text|body, whenISO|when|due }
// ==========================
app.post("/api/email/schedule", async (req, res) => {
  try {
    const to = String(req.body?.to || "").trim();
    const subject = String(req.body?.subject || "Mensagem").trim();
    const text = String(req.body?.text ?? req.body?.body ?? "").trim();

    const rawWhenISO = parseWhenISO(req.body);
    if (!to || !text || !rawWhenISO) {
      return res.status(400).json({
        error: "Campos obrigatórios: to, text/body, whenISO/when/due",
        received: { to: !!to, text: !!text, whenISO: !!rawWhenISO },
      });
    }

    const fixedISO = toSaoPauloISO(rawWhenISO);
    const when = new Date(fixedISO);

    if (!isValidFutureDate(when)) {
      return res.status(400).json({
        error: "Data inválida ou no passado. Envie um ISO válido e futuro.",
        rawWhenISO,
        parsedWhenISO: fixedISO,
        nowBR: new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }),
        nowUTC: new Date().toISOString(),
      });
    }

    const log = await DeliveryLog.create({
      channel: "email",
      to,
      payload: { subject, body: text },
      status: "scheduled",
      attempts: 0,
      scheduledFor: when,
      scheduledAt: when, // compat
      nextRetryAt: null,
      lastError: null,
      response: null,
    });

    res.json({
      ok: true,
      scheduled: true,
      logId: String(log._id),
      receivedWhenISO: rawWhenISO,
      parsedWhenISO: fixedISO,
      scheduledForUTC: when.toISOString(),
      scheduledForBR: when.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }),
    });
  } catch (err) {
    console.error("❌ SCHEDULE EMAIL:", err?.message || err);
    res.status(500).json({ error: "Erro ao agendar Email" });
  }
});

// ==========================
// DEBUG DELIVERY (ver por que não enviou)
// ==========================
app.get("/api/delivery/last", async (_req, res) => {
  const docs = await DeliveryLog.find().sort({ createdAt: -1 }).limit(50);
  res.json(docs);
});

app.get("/api/delivery/:id", async (req, res) => {
  const doc = await DeliveryLog.findById(req.params.id);
  if (!doc) return res.status(404).json({ error: "DeliveryLog não encontrado" });
  res.json(doc);
});

// ✅ forçar processar uma entrega (debug)
app.post("/api/delivery/:id/process", async (req, res) => {
  try {
    const id = req.params.id;
    const r = await sendWithRetry(id);
    res.json({ ok: true, result: r });
  } catch (err) {
    res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
});

// ==========================
// TODO CRUD
// ==========================
app.get("/todos", async (_req, res) => {
  res.json(await Todo.find().sort({ createdAt: -1 }));
});

app.post("/todos", async (req, res) => {
  res.status(201).json(await Todo.create(req.body));
});

app.put("/todos/:id", async (req, res) => {
  res.json(await Todo.findByIdAndUpdate(req.params.id, req.body, { new: true }));
});

app.delete("/todos/:id", async (req, res) => {
  await Todo.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});

// ==========================
// FRONTEND BUILD
// ==========================
const frontendDist = path.join(__dirname, "..", "frontend", "dist");
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get("*", (_req, res) => res.sendFile(path.join(frontendDist, "index.html")));
  console.log("📁 Frontend build servido");
}

// ==========================
// BOOTSTRAP
// ==========================
async function bootstrap() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log("✅ MongoDB conectado");
  } catch (err) {
    console.error("❌ MongoDB ERROR:", err?.message || err);
    process.exit(1);
  }

  // admin route (opcional)
  const adminRoutes = await loadOptionalRoute(path.join("routes", "admin.js"));
  if (adminRoutes) {
    app.use("/api/admin", adminRoutes);
    console.log("✅ /api/admin carregado");
  } else {
    console.warn("⚠️ routes/admin.js não encontrado — /api/admin desativado.");
  }

  // ✅ Scheduler único (scheduled + retrying + pending)
  try {
    startScheduler();
    console.log("✅ Scheduler iniciado");
  } catch (e) {
    console.warn("⚠️ Falha ao iniciar startScheduler():", e?.message || e);
  }

  // ⚠️ WhatsApp cron LEGADO (desativável)
  // Se você deixar os dois rodando, pode dar conflito.
  const ENABLE_LEGACY_WA_CRON =
    String(process.env.ENABLE_LEGACY_WA_CRON || "").toLowerCase() === "true";

  if (ENABLE_LEGACY_WA_CRON) {
    const startWhatsappScheduler = await loadWhatsappScheduler();
    if (typeof startWhatsappScheduler === "function") {
      try {
        startWhatsappScheduler();
        console.log("✅ WhatsApp Cron (legado) iniciado (ENABLE_LEGACY_WA_CRON=true)");
      } catch (e) {
        console.warn("⚠️ Falha ao iniciar WhatsApp Cron:", e?.message || e);
      }
    } else {
      console.warn("⚠️ WhatsApp Cron não disponível (export/falta arquivo).");
    }
  } else {
    console.log("ℹ️ WhatsApp Cron legado DESATIVADO (use apenas scheduler.js).");
  }

  app.listen(PORT, () => {
    console.log(`🚀 Server rodando na porta ${PORT}`);
  });
}

bootstrap();
