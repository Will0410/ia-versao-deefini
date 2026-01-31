// backend/models/DeliveryLog.js
import mongoose from "mongoose";

const { Schema } = mongoose;

const DeliveryLogSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: false },
    subscriptionId: { type: Schema.Types.ObjectId, ref: "Subscription", required: false },

    channel: {
      type: String,
      enum: ["whatsapp", "email", "webhook"],
      required: true,
      index: true,
    },

    to: { type: String, default: "", index: true },

    // whatsapp: { body: "..." }
    // email: { subject: "...", body: "..." }
    // webhook: { ... }
    payload: { type: Schema.Types.Mixed, default: {} },

    /**
     * pending: pronto para processar agora
     * scheduled: aguardando data/hora
     * sending: lock (evita duplicar processamento)
     * retrying: aguardando próxima tentativa
     * sent: enviado
     * failed: falhou definitivo
     */
    status: {
      type: String,
      enum: ["pending", "scheduled", "sending", "retrying", "sent", "failed"],
      default: "pending",
      index: true,
    },

    attempts: { type: Number, default: 0 },

    // novo padrão
    scheduledFor: { type: Date, default: null, index: true },

    // compat legado
    scheduledAt: { type: Date, default: null },

    nextRetryAt: { type: Date, default: null, index: true },

    pickedAt: { type: Date, default: null },

    lastError: { type: Schema.Types.Mixed, default: null },
    response: { type: Schema.Types.Mixed, default: null },
  },
  {
    timestamps: true, // createdAt e updatedAt automáticos
  }
);

// mantém scheduledAt <-> scheduledFor sempre coerentes
DeliveryLogSchema.pre("validate", function (next) {
  if (this.scheduledAt && !this.scheduledFor) this.scheduledFor = this.scheduledAt;
  if (this.scheduledFor && !this.scheduledAt) this.scheduledAt = this.scheduledFor;
  next();
});

// índices para performance do scheduler
DeliveryLogSchema.index({ status: 1, scheduledFor: 1 });
DeliveryLogSchema.index({ status: 1, nextRetryAt: 1 });
DeliveryLogSchema.index({ channel: 1, status: 1, scheduledFor: 1 });

export default mongoose.model("DeliveryLog", DeliveryLogSchema);
