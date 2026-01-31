// backend/routes/admin.js
import express from "express";
import Todo from "../models/Todo.js";
import DeliveryLog from "../models/DeliveryLog.js";

const router = express.Router();

/**
 * GET /api/admin/overview
 * Retorna métricas gerais para dashboard admin
 */
router.get("/overview", async (_req, res) => {
  try {
    const [
      totalTodos,
      completedTodos,
      pendingTodos,
      totalLogs,
      pendingLogs,
      scheduledLogs,
      sentLogs,
      failedLogs,
    ] = await Promise.all([
      Todo.countDocuments({}),
      Todo.countDocuments({ completed: true }),
      Todo.countDocuments({ completed: { $ne: true } }),

      DeliveryLog.countDocuments({}),
      DeliveryLog.countDocuments({ status: "pending" }),
      DeliveryLog.countDocuments({ status: "scheduled" }),
      DeliveryLog.countDocuments({ status: "sent" }),
      DeliveryLog.countDocuments({ status: "failed" }),
    ]);

    // últimos 7 dias (para gráfico simples)
    const last7days = new Date();
    last7days.setDate(last7days.getDate() - 7);

    const logsByDay = await DeliveryLog.aggregate([
      { $match: { createdAt: { $gte: last7days } } },
      {
        $group: {
          _id: {
            y: { $year: "$createdAt" },
            m: { $month: "$createdAt" },
            d: { $dayOfMonth: "$createdAt" },
            status: "$status",
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { "_id.y": 1, "_id.m": 1, "_id.d": 1 } },
    ]);

    res.json({
      ok: true,
      todos: {
        total: totalTodos,
        completed: completedTodos,
        pending: pendingTodos,
      },
      deliveries: {
        total: totalLogs,
        pending: pendingLogs,
        scheduled: scheduledLogs,
        sent: sentLogs,
        failed: failedLogs,
      },
      charts: {
        logsByDay,
      },
    });
  } catch (err) {
    console.error("ADMIN /overview error:", err.message);
    res.status(500).json({ ok: false, error: "Erro ao carregar overview" });
  }
});

/**
 * GET /api/admin/logs
 * Lista logs (WhatsApp/email) para auditoria
 */
router.get("/logs", async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit || 50), 300);
    const status = req.query.status ? String(req.query.status) : null;
    const channel = req.query.channel ? String(req.query.channel) : null;

    const filter = {};
    if (status) filter.status = status;
    if (channel) filter.channel = channel;

    const logs = await DeliveryLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit);

    res.json({ ok: true, logs });
  } catch (err) {
    console.error("ADMIN /logs error:", err.message);
    res.status(500).json({ ok: false, error: "Erro ao carregar logs" });
  }
});

/**
 * GET /api/admin/conversations
 * Se você ainda não tem model de conversa/histórico, devolve vazio sem quebrar.
 * (depois a gente liga no seu History/AI logs)
 */
router.get("/conversations", async (_req, res) => {
  try {
    // Se você tiver coleção/model depois, conectamos aqui.
    // Por enquanto, não quebra o frontend:
    res.json({ ok: true, conversations: [] });
  } catch (err) {
    console.error("ADMIN /conversations error:", err.message);
    res.status(500).json({ ok: false, error: "Erro ao carregar conversas" });
  }
});

export default router;
