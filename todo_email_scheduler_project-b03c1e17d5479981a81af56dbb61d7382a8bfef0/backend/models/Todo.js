// backend/models/Todo.js
import mongoose from "mongoose";

const TodoSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Título é obrigatório"],
      trim: true,
      minlength: [2, "Título muito curto"],
      maxlength: [120, "Título muito longo"],
    },

    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: [2000, "Descrição muito longa"],
    },

    due: {
      type: Date,
      required: [true, "Data limite é obrigatória"],
      validate: {
        validator: (v) => v instanceof Date && !Number.isNaN(v.getTime()),
        message: "Data limite inválida",
      },
    },

    // ✅ Mantém exatamente como seu front usa
    priority: {
      type: String,
      enum: ["Alta", "Média", "Baixa"],
      default: "Média",
    },

    tags: {
      type: [String],
      default: [],
      set: (arr) => {
        const list = Array.isArray(arr) ? arr : [];
        return [...new Set(list.map((t) => String(t).trim()).filter(Boolean))];
      },
    },

    email: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
      validate: {
        validator: (v) => {
          if (!v) return true; // opcional
          return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
        },
        message: "Email inválido",
      },
    },

    // ✅ Agora salva no Mongo + normaliza o número
    // Aceita "5511999999999" ou "+5511999999999" e remove caracteres ( ) - espaços
    whatsapp: {
      type: String,
      default: "",
      trim: true,
      set: (v) => {
        const s = String(v || "").trim();
        if (!s) return "";
        // remove tudo que não for número, exceto +
        const cleaned = s.replace(/[^\d+]/g, "");
        // se veio com +, mantém. Se veio sem, mantém só dígitos.
        return cleaned.startsWith("+") ? "+" + cleaned.slice(1).replace(/\D/g, "") : cleaned.replace(/\D/g, "");
      },
      validate: {
        validator: (v) => {
          if (!v) return true; // opcional
          // + e 10-15 dígitos (E.164) ou só dígitos (10-15)
          return /^(\+?\d{10,15})$/.test(v);
        },
        message: "WhatsApp inválido (use DDI+DDD+Número, ex: 5511999999999)",
      },
    },

    repeat: {
      type: String,
      enum: ["nenhum", "diario", "semanal", "mensal"],
      default: "nenhum",
    },

    notified: { type: Boolean, default: false },
    completed: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    strict: true, // mantém o padrão (campos não declarados não entram)
  }
);

// ✅ Índice útil (opcional): ordenação por data limite
TodoSchema.index({ due: 1 });

export default mongoose.model("Todo", TodoSchema);
