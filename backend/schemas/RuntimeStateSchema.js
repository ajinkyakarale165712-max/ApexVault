const { Schema } = require("mongoose");

const RestartEventSchema = new Schema(
  {
    recoveredAt: { type: Date, required: true },
    recoveryTtrMs: { type: Number, required: true },
    dbConnectMs: { type: Number, default: 0 },
    trigger: { type: String, default: "CONTAINER_AUTO_RESTART" },
  },
  { _id: false }
);

const OutageRecoverySchema = new Schema(
  {
    recoveredAt: { type: Date, required: true },
    recoveryTtrMs: { type: Number, required: true },
    settledCount: { type: Number, default: 0 },
    cancelledCount: { type: Number, default: 0 },
    reason: { type: String, default: "AUTO_RESET" },
  },
  { _id: false }
);

const ConcurrencyProofSchema = new Schema(
  {
    testedAt: { type: Date, required: true },
    initialWallet: { type: Number, default: 4000 },
    orderCost: { type: Number, default: 2000 },
    parallelAttempts: { type: Number, default: 10 },
    executedCount: { type: Number, default: 2 },
    blockedCount: { type: Number, default: 8 },
    finalBalance: { type: Number, default: 0 },
    durationMs: { type: Number, default: 0 },
    passed: { type: Boolean, default: true },
  },
  { _id: false }
);

const RuntimeStateSchema = new Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "apexvault-api",
    },
    bootCount: {
      type: Number,
      default: 0,
    },
    lastBootAt: {
      type: Date,
      default: null,
    },
    lastDbConnectMs: {
      type: Number,
      default: 0,
    },
    lastStoppedAt: {
      type: Date,
      default: null,
    },
    recentRestarts: {
      type: [RestartEventSchema],
      default: [],
    },
    lastOutageRecovery: {
      type: OutageRecoverySchema,
      default: null,
    },
    lastConcurrencyProof: {
      type: ConcurrencyProofSchema,
      default: null,
    },
    sandboxBalance: {
      type: Number,
      default: 0,
    },
    sandboxOrderCost: {
      type: Number,
      default: 2000,
    },
    sandboxExecuted: {
      type: Number,
      default: 0,
    },
    sandboxBlocked: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

module.exports = { RuntimeStateSchema };
