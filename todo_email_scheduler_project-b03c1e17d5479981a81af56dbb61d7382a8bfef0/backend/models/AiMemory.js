import mongoose from "mongoose";

const AiMemorySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", unique: true, required: true },
    defaultWhatsapp: { type: String, default: "" },
    defaultEmail: { type: String, default: "" },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.model("AiMemory", AiMemorySchema);
