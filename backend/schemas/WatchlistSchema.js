const { Schema } = require("mongoose");

const WatchlistSchema = new Schema({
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
  source: {
    type: String,
    enum: ["demo", "custom"],
    default: "custom",
  },
});

WatchlistSchema.index({ userId: 1, name: 1 }, { unique: true });

module.exports = { WatchlistSchema };
