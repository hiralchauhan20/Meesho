import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    date: {
      type: Date,
      default: Date.now,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    shopName: {
      type: String,
      required: true,
      trim: true,
    },
    shopPlatform: {
      type: String,
      default: "Meesho",
    },
    paymentMethod: {
      type: String,
      default: "UPI",
    },
    upiApp: {
      type: String,
      default: "UPI", // e.g. PhonePe, GPay, Paytm, BHIM, Bank UPI
      trim: true,
    },
    referenceId: {
      type: String,
      default: "", // UTR No / Reference No
      trim: true,
    },
    bankName: {
      type: String,
      default: "", // Bank Account / Branch name
      trim: true,
    },
    note: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

paymentSchema.index({ userId: 1, date: -1 });
paymentSchema.index({ userId: 1, shopName: 1 });

const Payment = mongoose.model("Payment", paymentSchema);

export default Payment;
