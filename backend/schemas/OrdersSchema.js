const { Schema } = require("mongoose");

const OrdersSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    qty: {
      type: Number,
      required: true,
      min: 1,
    },
    price: {
      type: Number,
      required: true,
      min: 0.01,
    },
    mode: {
      type: String,
      required: true,
      enum: ["BUY", "SELL"],
    },
    status: {
      type: String,
      enum: ["EXECUTED", "QUEUED", "CANCELLED"],
      default: "EXECUTED",
    },
    committedAmount: {
      type: Number,
      default: null,
    },
    settledAt: {
      type: Date,
      default: null,
    },
    note: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

OrdersSchema.index({ userId: 1, _id: -1 });
OrdersSchema.index({ status: 1, createdAt: 1 });

module.exports = { OrdersSchema };
