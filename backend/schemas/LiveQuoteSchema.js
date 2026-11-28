const { Schema } = require("mongoose");

const LiveQuoteSchema = new Schema(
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
    exchange: {
      type: String,
      default: "NSE",
      trim: true,
      uppercase: true,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    percent: {
      type: String,
      default: "0.00%",
    },
    isDown: {
      type: Boolean,
      default: false,
    },
    provider: {
      type: String,
      default: "Yahoo Finance",
    },
    fetchedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

LiveQuoteSchema.index({ userId: 1, name: 1 }, { unique: true });

module.exports = { LiveQuoteSchema };
