const mongoose = require("mongoose");

class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const assertValidObjectId = (id, label = "ID") => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(`Invalid ${label}.`, 400);
  }
};

const round2 = (num) => Math.round((Number(num) || 0) * 100) / 100;

// Serializes balance-mutating actions per user to prevent concurrent race conditions
const userLocks = new Map();
const withUserLock = (userId, task) => {
  const key = String(userId);
  const previous = userLocks.get(key) || Promise.resolve();
  const next = previous
    .catch(() => {})
    .then(() => task())
    .finally(() => {
      if (userLocks.get(key) === next) {
        userLocks.delete(key);
      }
    });
  userLocks.set(key, next);
  return next;
};

const globalErrorHandler = (err, req, res, next) => {
  if (err instanceof AppError || err.isOperational) {
    return res
      .status(err.statusCode || 400)
      .json({ message: err.message || "Request failed." });
  }

  if (err.name === "CastError") {
    return res.status(400).json({ message: `Invalid ${err.path || "ID"}.` });
  }

  if (err.name === "ValidationError") {
    const firstMessage =
      Object.values(err.errors || {})[0]?.message || "Invalid input data.";
    return res.status(400).json({ message: firstMessage });
  }

  if (err.code === 11000) {
    return res.status(400).json({ message: "Duplicate record already exists." });
  }

  console.error("Unhandled server error:", err);
  const statusCode = err.status || err.statusCode || 500;
  return res.status(statusCode).json({
    message:
      statusCode >= 500
        ? "Internal server error."
        : err.message || "Request failed.",
  });
};

module.exports = {
  AppError,
  asyncHandler,
  assertValidObjectId,
  round2,
  withUserLock,
  globalErrorHandler,
};
