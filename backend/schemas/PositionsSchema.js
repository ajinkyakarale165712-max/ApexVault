const { Schema } = require("mongoose");

const PositionsSchema = new Schema({
  userId: {
    type: Schema.Types.ObjectId,
    ref: "user",
    required: true,
  },
  product: {
    type: String,
    default: "CNC",
    trim: true,
    uppercase: true,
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
    min: 0,
  },
  avg: {
    type: Number,
    required: true,
    min: 0,
  },
  price: {
    type: Number,
    required: true,
    min: 0,
  },
  net: String,
  day: String,
  isLoss: {
    type: Boolean,
    default: false,
  },
});

PositionsSchema.index({ userId: 1, name: 1 }, { unique: true });

module.exports = { PositionsSchema };
