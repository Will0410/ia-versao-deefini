// backend/scheduler.js (ESM)
// Scheduler único para DeliveryLog:
// - scheduled vencidos
// - retrying vencidos
// - pending
// O lock (pending/scheduled/retrying -> sending) é feito no deliveryService.

import cron from "node-cron";
import DeliveryLog from "./models/DeliveryLog.js";
import { processDelivery } from "./services/deliveryService.js";

let started = false;

// Quantos itens por tick (para não sobrecarregar provedor)
const LIMIT = Number(process.env.SCHEDULER_DUE_LIMIT || 50);

// Intervalo em segundos (cron com segundos)
const TICK_SECONDS = Number(process.env.SCHEDULER_MAIN_SECONDS || 10);

// Debug
const DEBUG = String(process.env.SCHEDULER_DEBUG || "").toLowerCase() === "true";

function dbg(...args) {
  if (DEBUG) console.log("[scheduler]", ...args);
}

function toCronEverySeconds(sec) {
  const s = Math.max(1, Math.floor(sec));
  return `*/${s} * * * * *`;
}

async function safe(fn, label) {
  try {
    await fn();
  } catch (err) {
    console.error(`[scheduler] ${label} error:`, err?.message || err);
  }
}

/**
 * Pega um lote do que está "due" e tenta processar.
 * IMPORTANTE:
 * - processDelivery faz lock atômico em "sending"
 * - então chamar processDelivery várias vezes é seguro
 */
async function tickOnce() {
  const now = new Date();

  // busca "due": pending OR retrying vencido OR scheduled vencido
  const docs = await DeliveryLog.find({
    $or: [
      { status: "pending" },

      {
        status: "retrying",
        $or: [{ nextRetryAt: null }, { nextRetryAt: { $lte: now } }],
      },

      {
        status: "scheduled",
        $or: [
          // novo padrão
          { scheduledFor: { $ne: null, $lte: now } },
          // compat legado (scheduledFor null e scheduledAt vencido)
          { scheduledFor: null, scheduledAt: { $ne: null, $lte: now } },
        ],
      },
    ],
  })
    .sort({
      // prioridade: scheduled mais antigo primeiro, depois retry, depois pending
      scheduledFor: 1,
      scheduledAt: 1,
      nextRetryAt: 1,
      createdAt: 1,
    })
    .limit(LIMIT)
    .select("_id status channel to scheduledFor scheduledAt nextRetryAt attempts"); // leve

  if (!docs.length) return;

  dbg(
    `tick: due=${docs.length} now=${now.toISOString()} limit=${LIMIT}`
  );

  // Processa em "concorrência leve" (não explode o WhatsApp/SMTP)
  // Se quiser mais paralelo, aumente CONCURRENCY, mas cuidado com rate-limit.
  const CONCURRENCY = Number(process.env.SCHEDULER_CONCURRENCY || 3);
  const queue = docs.map((d) => String(d._id));

  let idx = 0;
  async function worker(w) {
    while (idx < queue.length) {
      const my = queue[idx++];
      try {
        await processDelivery(my); // lock é interno (sending)
      } catch (e) {
        console.error(`[scheduler] worker${w} processDelivery:`, e?.message || e);
      }
    }
  }

  const workers = [];
  for (let w = 1; w <= CONCURRENCY; w++) workers.push(worker(w));
  await Promise.all(workers);
}

export function startScheduler() {
  if (started) {
    console.log("⚠️ Scheduler já estava rodando. Ignorando start duplicado.");
    return;
  }
  started = true;

  const expr = toCronEverySeconds(TICK_SECONDS);
  if (!cron.validate(expr)) {
    console.warn("⚠️ Cron inválido para scheduler. Usando */10s.");
  }

  cron.schedule(expr, async () => {
    await safe(async () => {
      await tickOnce();
    }, "tick");
  });

  console.log(
    `✅ Scheduler iniciado | a cada ${TICK_SECONDS}s | limit=${LIMIT} | debug=${DEBUG}`
  );
}

export default startScheduler;
