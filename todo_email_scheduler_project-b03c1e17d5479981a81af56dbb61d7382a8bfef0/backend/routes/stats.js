// backend/routes/stats.js
import express from "express";
import Todo from "../models/Todo.js";
import DeliveryLog from "../models/DeliveryLog.js";
import { authMiddleware } from "../middleware/auth.js";

const router = express.Router();

// protege tudo nesse router
router.use(authMiddleware);

/**
 * GET /api/stats/overview
 * Retorna estatísticas para o dashboard
 */
router.get("/overview", async (req, res) => {
  try {
    const now = new Date();
    const next24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    // TODOS
    const total = await Todo.countDocuments();
    const completed = await Todo.countDocuments({ completed: true });
    const pending = await Todo.countDocuments({ completed: { $ne: true } });

    const dueSoon = await Todo.countDocuments({
      completed: { $ne: true },
      due: { $gte: now, $lte: next24h },
    });

    // LOGS (WhatsApp/Email)
    const logsTotal = await DeliveryLog.countDocuments();
    const logsPending = await DeliveryLog.countDocuments({ status: "pending" });
    const logsScheduled = await DeliveryLog.countDocuments({ status: "scheduled" });
    const logsSent = await DeliveryLog.countDocuments({ status: "sent" });
    const logsFailed = await DeliveryLog.countDocuments({ status: "failed" });

    // últimos 10 logs
    const latestLogs = await DeliveryLog.find()
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    res.json({
      ok: true,
      todos: { total, completed, pending, dueSoon },
      delivery: {
        total: logsTotal,
        pending: logsPending,
        scheduled: logsScheduled,
        sent: logsSent,
        failed: logsFailed,
        latest: latestLogs,
      },
    });
  } catch (err) {
    console.error("STATS /overview error:", err);
    res.status(500).json({ error: "Erro ao gerar stats" });
  }
});

export default router;
