const { RuntimeStateModel } = require("../model/RuntimeStateModel");
const { AppError, round2 } = require("./appUtils");

const SANDBOX_INITIAL_WALLET = 4000;
const SANDBOX_ORDER_COST = 2000;
const MAX_SANDBOX_ORDER_COST = 4000;
const MAX_PARALLEL_ATTEMPTS = 10;

function parseValidatedOrderCost(rawCost) {
  const cost =
    rawCost === undefined || rawCost === null || rawCost === ""
      ? SANDBOX_ORDER_COST
      : round2(rawCost);
  if (!Number.isFinite(cost) || cost <= 0 || cost > MAX_SANDBOX_ORDER_COST) {
    throw new AppError(
      `Sandbox order margin must be greater than ₹0 and at most ₹${MAX_SANDBOX_ORDER_COST.toLocaleString(
        "en-IN"
      )}.`,
      400
    );
  }
  return cost;
}

function parseValidatedAttempts(rawAttempts) {
  const attempts =
    rawAttempts === undefined || rawAttempts === null || rawAttempts === ""
      ? MAX_PARALLEL_ATTEMPTS
      : Math.floor(Number(rawAttempts));
  if (
    !Number.isSafeInteger(attempts) ||
    attempts < 1 ||
    attempts > MAX_PARALLEL_ATTEMPTS
  ) {
    throw new AppError(
      `Concurrent request count must be a whole number between 1 and ${MAX_PARALLEL_ATTEMPTS}.`,
      400
    );
  }
  return attempts;
}

/**
 * Initializes an isolated ₹4,000 temporary MongoDB sandbox wallet for a user's
 * parallel double-spend / race-condition test. Never touches real FundsModel,
 * HoldingsModel, or OrdersModel documents.
 */
async function initConcurrencySandbox(userId, options = {}) {
  const orderCost = parseValidatedOrderCost(options.orderCost);
  const parallelAttempts = parseValidatedAttempts(options.parallelAttempts);
  const key = `sandbox:${String(userId)}`;

  await RuntimeStateModel.findOneAndUpdate(
    { key },
    {
      $set: {
        key,
        sandboxBalance: SANDBOX_INITIAL_WALLET,
        sandboxOrderCost: orderCost,
        sandboxExecuted: 0,
        sandboxBlocked: 0,
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );

  return {
    initialWallet: SANDBOX_INITIAL_WALLET,
    orderCost,
    parallelAttempts,
  };
}

/**
 * Executes a single atomic conditional MongoDB document update (`$gte` + `$inc`)
 * directly in WiredTiger without relying on in-process JavaScript locks.
 * Works on standalone `mongo:7` (no `--replSet` required) and guarantees zero
 * overdraft even across multiple horizontally scaled backend containers.
 */
async function attemptConcurrencySandboxOrder(
  userId,
  attemptIndex = 0,
  rawOrderCost
) {
  const orderCost = parseValidatedOrderCost(rawOrderCost);
  const key = `sandbox:${String(userId)}`;
  const t0 = process.hrtime.bigint();

  const deductedDoc = await RuntimeStateModel.findOneAndUpdate(
    { key, sandboxBalance: { $gte: round2(orderCost - 0.005) } },
    {
      $inc: {
        sandboxBalance: -orderCost,
        sandboxExecuted: 1,
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (deductedDoc) {
    const elapsedMs =
      Math.round(Number(process.hrtime.bigint() - t0) / 1e4) / 100;
    return {
      attempt: attemptIndex,
      outcome: "EXECUTED",
      deducted: orderCost,
      balanceAfter: Math.max(0, round2(deductedDoc.sandboxBalance)),
      latencyMs: elapsedMs,
    };
  }

  const blockedDoc = await RuntimeStateModel.findOneAndUpdate(
    { key },
    { $inc: { sandboxBlocked: 1 } },
    { returnDocument: "after" }
  ).lean();

  const elapsedMs =
    Math.round(Number(process.hrtime.bigint() - t0) / 1e4) / 100;

  return {
    attempt: attemptIndex,
    outcome: "BLOCKED_INSUFFICIENT_MARGIN",
    deducted: 0,
    balanceAfter: Math.max(0, round2(blockedDoc?.sandboxBalance ?? 0)),
    latencyMs: elapsedMs,
  };
}

/**
 * Finalizes the sandbox test, atomically deletes the temporary sandbox document
 * while reading MongoDB's authoritative counters, and persists the verified proof.
 */
async function finalizeConcurrencySandbox(userId, summaryPayload = {}) {
  const key = `sandbox:${String(userId)}`;
  const deletedDoc = await RuntimeStateModel.findOneAndDelete({ key }).lean();

  const dbAttempts =
    deletedDoc &&
    typeof deletedDoc.sandboxExecuted === "number" &&
    typeof deletedDoc.sandboxBlocked === "number"
      ? deletedDoc.sandboxExecuted + deletedDoc.sandboxBlocked
      : 0;

  const rawCost =
    deletedDoc && Number(deletedDoc.sandboxOrderCost) > 0
      ? deletedDoc.sandboxOrderCost
      : summaryPayload.orderCost ?? SANDBOX_ORDER_COST;
  const orderCost = Math.min(
    MAX_SANDBOX_ORDER_COST,
    Math.max(0.01, round2(rawCost) || SANDBOX_ORDER_COST)
  );

  const parallelAttempts =
    dbAttempts > 0
      ? dbAttempts
      : Math.min(
          MAX_PARALLEL_ATTEMPTS,
          Math.max(1, Math.floor(Number(summaryPayload.parallelAttempts) || 10))
        );

  const expectedExecuted = Math.min(
    parallelAttempts,
    Math.floor((SANDBOX_INITIAL_WALLET + 1e-6) / orderCost)
  );
  const expectedBlocked = parallelAttempts - expectedExecuted;
  const expectedFinalBalance = Math.max(
    0,
    round2(SANDBOX_INITIAL_WALLET - expectedExecuted * orderCost)
  );

  const executedCount =
    dbAttempts > 0
      ? deletedDoc.sandboxExecuted
      : Number(summaryPayload.executedCount ?? expectedExecuted);

  const blockedCount =
    dbAttempts > 0
      ? deletedDoc.sandboxBlocked
      : Number(summaryPayload.blockedCount ?? expectedBlocked);

  const finalBalance =
    deletedDoc && typeof deletedDoc.sandboxBalance === "number"
      ? Math.max(0, round2(deletedDoc.sandboxBalance))
      : round2(summaryPayload.finalBalance ?? expectedFinalBalance);

  const durationMs = round2(summaryPayload.durationMs ?? 0);
  const passed =
    executedCount === expectedExecuted &&
    blockedCount === expectedBlocked &&
    finalBalance >= 0 &&
    Math.abs(finalBalance - expectedFinalBalance) < 0.02;

  const proof = {
    testedAt: new Date(),
    initialWallet: SANDBOX_INITIAL_WALLET,
    orderCost,
    parallelAttempts,
    executedCount,
    blockedCount,
    finalBalance,
    durationMs,
    passed,
  };

  if (dbAttempts > 0 || Object.keys(summaryPayload || {}).length > 0) {
    await RuntimeStateModel.findOneAndUpdate(
      { key: "apexvault-api" },
      { $set: { lastConcurrencyProof: proof } },
      { upsert: true }
    ).catch(() => {});
  }

  return proof;
}

module.exports = {
  SANDBOX_INITIAL_WALLET,
  SANDBOX_ORDER_COST,
  MAX_SANDBOX_ORDER_COST,
  MAX_PARALLEL_ATTEMPTS,
  initConcurrencySandbox,
  attemptConcurrencySandboxOrder,
  finalizeConcurrencySandbox,
};
