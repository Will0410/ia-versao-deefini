// backend/cron/whatsappCron.js
import DeliveryLog from "../models/DeliveryLog.js";
import { sendWithRetry } from "../services/deliveryService.js";

console.log("✅ whatsappCron carregado");

let _timer = null;

export function startWhatsappScheduler() {
  if (_timer) {
    console.log("⚠️ WhatsApp Scheduler já estava rodando. Ignorando start duplicado.");
    return;
  }

  const intervalSeconds = Number(process.env.WHATSAPP_CRON_SECONDS || 15);
  const intervalMs = Math.max(5, intervalSeconds) * 1000;

  console.log(`⏳ WhatsApp Scheduler iniciado (a cada ${intervalMs / 1000}s)...`);

  _timer = setInterval(async () => {
    const now = new Date();

    try {
      // ✅ pega tanto agendados vencidos quanto retries vencidos
      const items = await DeliveryLog.find({
        channel: "whatsapp",
        $or: [
          { status: "scheduled", scheduledFor: { $ne: null, $lte: now } },
          { status: "retrying", nextRetryAt: { $ne: null, $lte: now } },
        ],
      })
        .sort({ scheduledFor: 1, nextRetryAt: 1 })
        .limit(50);

      if (!items.length) return;

      console.log(`📌 WhatsApp Scheduler: ${items.length} item(ns) para processar`, now.toISOString());

      for (const log of items) {
        // ✅ lock atômico (scheduled/retrying -> pending)
        const locked = await DeliveryLog.findOneAndUpdate(
          {
            _id: log._id,
            channel: "whatsapp",
            status: { $in: ["scheduled", "retrying"] },
          },
          {
            $set: {
              status: "pending",
              nextRetryAt: null, // limpa, vai recalcular se falhar
            },
          },
          { new: true }
        );

        if (!locked) continue;

        console.log(
          "📤 Disparando:",
          String(locked._id),
          "to:",
          locked.to,
          "status:",
          locked.status,
          "scheduledFor:",
          locked.scheduledFor ? new Date(locked.scheduledFor).toISOString() : "-"
        );

        Promise.resolve()
          .then(() => sendWithRetry(locked._id))
          .catch((e) => console.error("❌ sendWithRetry falhou:", e?.message || e));
      }
    } catch (err) {
      console.error("❌ WhatsApp Cron error:", err?.message || err);
    }
  }, intervalMs);

  if (typeof _timer.unref === "function") _timer.unref();
}

export function stopWhatsappScheduler() {
  if (_timer) {
    clearInterval(_timer);
    _timer = null;
    console.log("🛑 WhatsApp Scheduler parado.");
  }
}

export default startWhatsappScheduler;
