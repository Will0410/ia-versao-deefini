import mongoose from "mongoose";

const AiHistorySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    text: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.model("AiHistory", AiHistorySchema);
