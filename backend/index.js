require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const passport = require("passport");

const { WatchlistModel } = require("./model/WatchlistModel");
const { LiveQuoteModel } = require("./model/LiveQuoteModel");
const { HoldingsModel } = require("./model/HoldingsModel");
const { FundsModel } = require("./model/FundsModel");
const { PositionsModel } = require("./model/PositionsModel");
const { OrdersModel } = require("./model/OrdersModel");
const { UserModel } = require("./model/UserModel");
const { RuntimeStateModel } = require("./model/RuntimeStateModel");
const {
  initConcurrencySandbox,
  attemptConcurrencySandboxOrder,
  finalizeConcurrencySandbox,
} = require("./utils/systemDiagnostics");
const {
  AppError,
  asyncHandler,
  assertValidObjectId,
  round2,
  withUserLock,
  globalErrorHandler,
} = require("./utils/appUtils");

const PORT = process.env.PORT || 3002;
const uri = process.env.MONGO_URL;
const JWT_SECRET = process.env.JWT_SECRET;

if (!uri || !JWT_SECRET) {
  console.error("FATAL: MONGO_URL and JWT_SECRET must be defined in .env");
  process.exit(1);
}

require("./config/passport")(passport);

const app = express();
app.disable("x-powered-by");

const allowedOrigins = (
  process.env.CLIENT_ORIGIN || "http://localhost:3000,http://localhost:3001"
)
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors((req, callback) => {
    const rawOrigin = req.headers.origin;
    const normalizedOrigin = rawOrigin ? rawOrigin.replace(/\/+$/, "") : "";
    const proto = String(
      req.headers["x-forwarded-proto"] || req.protocol || "http"
    )
      .split(",")[0]
      .trim();
    const host = String(req.headers.host || "").trim();
    const sameOriginHost = host ? `${proto}://${host}`.replace(/\/+$/, "") : "";

    if (
      !normalizedOrigin ||
      allowedOrigins.includes(normalizedOrigin) ||
      (sameOriginHost && normalizedOrigin === sameOriginHost)
    ) {
      return callback(null, { origin: true, credentials: true });
    }
    return callback(new AppError("Not allowed by CORS", 403));
  })
);

app.use(express.json({ limit: "100kb" }));
app.use(passport.initialize());

const serverBootIso = new Date().toISOString();

const telemetryState = {
  totalRequests: 0,
  serverErrors5xx: 0,
  cacheHits: 0,
  cacheMisses: 0,
  latencies: [],
  recentSamples: [],
  lastOutageRecovery: null,
};

function calcPercentile(sorted, percentile) {
  if (!sorted.length) return 0;
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sorted.length) - 1)
  );
  return round2(sorted[index]);
}

// Lightweight structured request-latency logger for CloudWatch & SLA metrics
app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    const latencyMs =
      Math.round(Number(process.hrtime.bigint() - start) / 1e4) / 100;
    const cleanPath = req.originalUrl.split("?")[0];
    const timestamp = new Date().toISOString();

    if (cleanPath !== "/system/events") {
      telemetryState.totalRequests += 1;
      const isUpstreamSync = cleanPath === "/market/live/sync";
      const isIntentionalDrillBlock =
        res.statusCode === 503 &&
        isUpstreamSync &&
        Boolean(failSafeState?.active);
      if (res.statusCode >= 500 && !isUpstreamSync && !isIntentionalDrillBlock) {
        telemetryState.serverErrors5xx += 1;
      }

      // Measure internal server + MongoDB SLA separately from external Yahoo batch pacing
      if (!isUpstreamSync) {
        telemetryState.latencies.push(latencyMs);
        if (telemetryState.latencies.length > 200) {
          telemetryState.latencies.shift();
        }
      }

      telemetryState.recentSamples.push({
        method: req.method,
        path: cleanPath,
        status: res.statusCode,
        latencyMs,
        upstream: isUpstreamSync,
        drillSimulated: isIntentionalDrillBlock,
        timestamp,
      });
      if (telemetryState.recentSamples.length > 25) {
        telemetryState.recentSamples.shift();
      }
    }

    console.log(
      JSON.stringify({
        type: "http_request",
        service: "apexvault-api",
        method: req.method,
        path: cleanPath,
        status: res.statusCode,
        latencyMs,
        timestamp,
      })
    );
  });
  next();
});

const requireAuth = passport.authenticate("jwt", { session: false });

const calcAvailableMargin = (funds) =>
  round2(funds.openingBalance + funds.payin - funds.usedMargin);

const signUserToken = (user) =>
  jwt.sign(
    { id: user._id, email: user.email, name: user.name },
    JWT_SECRET,
    { expiresIn: "7d" }
  );

const formatNetPercent = (avgPrice, currentPrice) => {
  if (!avgPrice || avgPrice <= 0) return "+0.00%";
  const pct = ((currentPrice - avgPrice) / avgPrice) * 100;
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
};

const DEFAULT_WATCHLIST = [
  { name: "INFY", price: 1555.45, percent: "-1.60%", isDown: true, source: "demo" },
  { name: "ONGC", price: 116.8, percent: "-0.09%", isDown: true, source: "demo" },
  { name: "TCS", price: 3194.8, percent: "-0.25%", isDown: true, source: "demo" },
  { name: "KPITTECH", price: 266.45, percent: "3.54%", isDown: false, source: "demo" },
  { name: "QUICKHEAL", price: 308.55, percent: "-0.15%", isDown: true, source: "demo" },
  { name: "WIPRO", price: 577.75, percent: "0.32%", isDown: false, source: "demo" },
  { name: "M&M", price: 779.8, percent: "-0.01%", isDown: true, source: "demo" },
  { name: "RELIANCE", price: 2112.4, percent: "1.44%", isDown: false, source: "demo" },
  { name: "HUL", price: 512.4, percent: "1.04%", isDown: false, source: "demo" },
];

const DEFAULT_WATCHLIST_NAMES = DEFAULT_WATCHLIST.map((s) => s.name);

const LIVE_NSE_SYMBOLS = [
  { name: "RELIANCE", yahooSymbol: "RELIANCE.NS" },
  { name: "TCS", yahooSymbol: "TCS.NS" },
  { name: "HDFCBANK", yahooSymbol: "HDFCBANK.NS" },
  { name: "ICICIBANK", yahooSymbol: "ICICIBANK.NS" },
  { name: "INFY", yahooSymbol: "INFY.NS" },
  { name: "BHARTIARTL", yahooSymbol: "BHARTIARTL.NS" },
  { name: "SBIN", yahooSymbol: "SBIN.NS" },
  { name: "ITC", yahooSymbol: "ITC.NS" },
  { name: "LT", yahooSymbol: "LT.NS" },
  { name: "HINDUNILVR", yahooSymbol: "HINDUNILVR.NS" },
  { name: "BAJFINANCE", yahooSymbol: "BAJFINANCE.NS" },
  { name: "KOTAKBANK", yahooSymbol: "KOTAKBANK.NS" },
  { name: "AXISBANK", yahooSymbol: "AXISBANK.NS" },
  { name: "MARUTI", yahooSymbol: "MARUTI.NS" },
  { name: "SUNPHARMA", yahooSymbol: "SUNPHARMA.NS" },
  { name: "TITAN", yahooSymbol: "TITAN.NS" },
  { name: "HCLTECH", yahooSymbol: "HCLTECH.NS" },
  { name: "WIPRO", yahooSymbol: "WIPRO.NS" },
  { name: "NTPC", yahooSymbol: "NTPC.NS" },
  { name: "ONGC", yahooSymbol: "ONGC.NS" },
  { name: "POWERGRID", yahooSymbol: "POWERGRID.NS" },
  { name: "ULTRACEMCO", yahooSymbol: "ULTRACEMCO.NS" },
  { name: "ASIANPAINT", yahooSymbol: "ASIANPAINT.NS" },
  { name: "NESTLEIND", yahooSymbol: "NESTLEIND.NS" },
  { name: "TATASTEEL", yahooSymbol: "TATASTEEL.NS" },
  { name: "TRENT", yahooSymbol: "TRENT.NS" },
  { name: "JSWSTEEL", yahooSymbol: "JSWSTEEL.NS" },
  { name: "ADANIPORTS", yahooSymbol: "ADANIPORTS.NS" },
  { name: "ADANIENT", yahooSymbol: "ADANIENT.NS" },
  { name: "COALINDIA", yahooSymbol: "COALINDIA.NS" },
  { name: "DRREDDY", yahooSymbol: "DRREDDY.NS" },
  { name: "CIPLA", yahooSymbol: "CIPLA.NS" },
  { name: "TECHM", yahooSymbol: "TECHM.NS" },
  { name: "HINDALCO", yahooSymbol: "HINDALCO.NS" },
  { name: "INDUSINDBK", yahooSymbol: "INDUSINDBK.NS" },
  { name: "GRASIM", yahooSymbol: "GRASIM.NS" },
  { name: "BPCL", yahooSymbol: "BPCL.NS" },
  { name: "EICHERMOT", yahooSymbol: "EICHERMOT.NS" },
  { name: "HEROMOTOCO", yahooSymbol: "HEROMOTOCO.NS" },
  { name: "APOLLOHOSP", yahooSymbol: "APOLLOHOSP.NS" },
];

const LIVE_SYMBOL_MAP = new Map(
  LIVE_NSE_SYMBOLS.map((entry) => [entry.name, entry])
);

const LIVE_BATCH_SIZE = 8;
const LIVE_BATCH_DELAY_MS = 120;
const LIVE_CACHE_TTL_MS = 60 * 1000;
const FAILSAFE_DRILL_DURATION_MS = 20 * 1000;
const FAILSAFE_DRILL_COOLDOWN_MS = 25 * 1000;
const MAX_SSE_CLIENTS = 200;

let sharedLiveCache = {
  quotes: [],
  fetchedAtMs: 0,
};
let inFlightLiveSync = null;

const failSafeState = {
  active: false,
  startedAt: null,
  endsAt: null,
  triggeredBy: "",
  cooldownUntil: 0,
  timer: null,
};

const sseClients = new Set();

function isServerLiveApiEnabled() {
  return process.env.ENABLE_LIVE_API !== "false";
}

function isLiveApiDisconnected() {
  return !isServerLiveApiEnabled() || failSafeState.active;
}

function getFailSafeStatusPayload() {
  const now = Date.now();
  const serverEnabled = isServerLiveApiEnabled();
  const drillActive = Boolean(failSafeState.active);
  const disconnected = !serverEnabled || drillActive;

  let reason = "ONLINE";
  if (!serverEnabled) reason = "SERVER_DISABLED";
  else if (drillActive) reason = "DRILL_ACTIVE";

  return {
    liveApiEnabled: serverEnabled,
    failSafeActive: drillActive,
    isLiveDisconnected: disconnected,
    reason,
    startedAt: failSafeState.startedAt,
    endsAt: failSafeState.endsAt,
    remainingMs:
      drillActive && failSafeState.endsAt
        ? Math.max(0, failSafeState.endsAt - now)
        : 0,
    cooldownRemainingMs:
      !drillActive && failSafeState.cooldownUntil > now
        ? failSafeState.cooldownUntil - now
        : 0,
    triggeredBy: failSafeState.triggeredBy || "",
    serverTime: now,
    cacheTtlMs: LIVE_CACHE_TTL_MS,
    trackedSymbolsCount: LIVE_NSE_SYMBOLS.length,
  };
}

function writeSseEvent(res, eventName, data) {
  try {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    // Ignore write errors on closed sockets
  }
}

function broadcastSse(eventName, data) {
  for (const client of sseClients) {
    writeSseEvent(client.res, eventName, data);
  }
}

function sendSseToUser(userId, eventName, data) {
  const targetId = String(userId);
  for (const client of sseClients) {
    if (client.userId === targetId) {
      writeSseEvent(client.res, eventName, data);
    }
  }
}

function delayMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchYahooQuote({ name, yahooSymbol }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      yahooSymbol
    )}?interval=1d&range=2d`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0",
        Accept: "application/json",
      },
    });
    if (!response.ok) return null;

    const data = await response.json();
    const meta = data?.chart?.result?.[0]?.meta;
    const rawPrice = Number(meta?.regularMarketPrice);
    if (!Number.isFinite(rawPrice) || rawPrice <= 0) return null;

    const prevClose = Number(
      meta?.chartPreviousClose ?? meta?.previousClose ?? rawPrice
    );
    const price = round2(rawPrice);
    const pctNum =
      Number.isFinite(prevClose) && prevClose > 0
        ? ((price - prevClose) / prevClose) * 100
        : 0;
    const roundedPct = round2(pctNum);
    const percent = `${roundedPct >= 0 ? "+" : ""}${roundedPct.toFixed(2)}%`;

    return {
      name,
      exchange: "NSE",
      price,
      percent,
      isDown: roundedPct < 0,
      provider: "Yahoo Finance",
      fetchedAt: new Date(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLiveQuotesBatched(symbolEntries = LIVE_NSE_SYMBOLS) {
  const collected = [];
  for (let i = 0; i < symbolEntries.length; i += LIVE_BATCH_SIZE) {
    const batch = symbolEntries.slice(i, i + LIVE_BATCH_SIZE);
    const batchResults = await Promise.all(batch.map(fetchYahooQuote));
    for (const item of batchResults) {
      if (item) collected.push(item);
    }
    if (i + LIVE_BATCH_SIZE < symbolEntries.length) {
      await delayMs(LIVE_BATCH_DELAY_MS);
    }
  }
  return collected;
}

async function getSharedLiveQuotes({ forceRefresh = false } = {}) {
  const now = Date.now();
  const cacheAgeMs = now - sharedLiveCache.fetchedAtMs;

  if (
    !forceRefresh &&
    sharedLiveCache.quotes.length > 0 &&
    cacheAgeMs < LIVE_CACHE_TTL_MS
  ) {
    telemetryState.cacheHits += 1;
    return {
      quotes: sharedLiveCache.quotes,
      fromCache: true,
      cacheAgeSeconds: Math.floor(cacheAgeMs / 1000),
      fetchedAt: new Date(sharedLiveCache.fetchedAtMs).toISOString(),
    };
  }

  telemetryState.cacheMisses += 1;
  if (!inFlightLiveSync) {
    inFlightLiveSync = fetchLiveQuotesBatched(LIVE_NSE_SYMBOLS)
      .then((validQuotes) => {
        if (validQuotes.length > 0) {
          sharedLiveCache = {
            quotes: validQuotes,
            fetchedAtMs: Date.now(),
          };
        }
        return validQuotes;
      })
      .finally(() => {
        inFlightLiveSync = null;
      });
  }

  const validQuotes = await inFlightLiveSync;
  return {
    quotes: validQuotes,
    fromCache: false,
    cacheAgeSeconds: 0,
    fetchedAt: new Date(sharedLiveCache.fetchedAtMs || Date.now()).toISOString(),
  };
}

// ===========================================================================>
// HEALTH CHECK ROUTE
// ===========================================================================>

app.get("/health", (req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  const failSafe = getFailSafeStatusPayload();
  res.status(isDbConnected ? 200 : 503).json({
    service: "apexvault-api",
    status: isDbConnected ? "healthy" : "unhealthy",
    database: isDbConnected ? "connected" : "disconnected",
    liveApiStatus: failSafe.reason,
    trackedLiveSymbols: LIVE_NSE_SYMBOLS.length,
    ...(isDbConnected ? { uptimeSeconds: Math.floor(process.uptime()) } : {}),
    timestamp: new Date().toISOString(),
  });
});

app.get(
  "/system/telemetry",
  requireAuth,
  asyncHandler(async (req, res) => {
    const isDbConnected = mongoose.connection.readyState === 1;
    let dbPingMs = null;
    let runtimeDoc = null;

    if (isDbConnected && mongoose.connection.db) {
      const pingStart = process.hrtime.bigint();
      try {
        await mongoose.connection.db.admin().ping();
        dbPingMs =
          Math.round(Number(process.hrtime.bigint() - pingStart) / 1e4) / 100;
        runtimeDoc = await RuntimeStateModel.findOne({
          key: "apexvault-api",
        }).lean();
      } catch {
        dbPingMs = null;
      }
    }

    const sortedLatencies = [...telemetryState.latencies].sort((a, b) => a - b);
    const sampleCount = sortedLatencies.length;
    const avgMs =
      sampleCount > 0
        ? round2(
            sortedLatencies.reduce((sum, val) => sum + val, 0) / sampleCount
          )
        : 0;
    const p50Ms = calcPercentile(sortedLatencies, 50);
    const p95Ms = calcPercentile(sortedLatencies, 95);
    const p99Ms = calcPercentile(sortedLatencies, 99);

    const totalReq = telemetryState.totalRequests;
    const err5xx = telemetryState.serverErrors5xx;
    const availabilityPct =
      totalReq > 0
        ? round2(((totalReq - err5xx) / totalReq) * 100)
        : 100;

    const totalCacheLookups =
      telemetryState.cacheHits + telemetryState.cacheMisses;
    const cacheHitRatioPct =
      totalCacheLookups > 0
        ? round2((telemetryState.cacheHits / totalCacheLookups) * 100)
        : 0;

    const now = Date.now();
    const cacheAgeMs = sharedLiveCache.fetchedAtMs
      ? now - sharedLiveCache.fetchedAtMs
      : Infinity;
    const cacheWarm =
      sharedLiveCache.quotes.length > 0 && cacheAgeMs < LIVE_CACHE_TTL_MS;
    const cacheRemainingSeconds = cacheWarm
      ? Math.max(0, Math.ceil((LIVE_CACHE_TTL_MS - cacheAgeMs) / 1000))
      : 0;

    const mem = process.memoryUsage();
    const memoryRssMiB = round2(mem.rss / (1024 * 1024));
    const memoryHeapMiB = round2(mem.heapUsed / (1024 * 1024));
    const failSafe = getFailSafeStatusPayload();

    const slaHealthy =
      isDbConnected && availabilityPct >= 99.5 && (sampleCount < 3 || p95Ms < 500);
    const slaStatus = !slaHealthy
      ? "SLA_ALERT"
      : failSafe.isLiveDisconnected
      ? "FAILSAFE_ACTIVE"
      : "SLA_PASSING";

    const activeTier = failSafe.isLiveDisconnected
      ? 3
      : cacheWarm
      ? 2
      : 1;
    const activeTierLabel =
      activeTier === 3
        ? "Tier 3: MongoDB & Demo Fallback + Order Queue"
        : activeTier === 2
        ? "Tier 2: 60s Shared NSE Server Cache"
        : "Tier 1: Live Yahoo Finance NSE API";

    res.status(200).json({
      service: "apexvault-api",
      slaStatus,
      slaTargetPct: 99.5,
      latencyTargetP95Ms: 500,
      availabilityPct,
      totalRequests: totalReq,
      serverErrors5xx: err5xx,
      latency: {
        sampleCount,
        avgMs,
        p50Ms,
        p95Ms,
        p99Ms,
      },
      cache: {
        ttlSeconds: Math.floor(LIVE_CACHE_TTL_MS / 1000),
        trackedSymbols: LIVE_NSE_SYMBOLS.length,
        hits: telemetryState.cacheHits,
        misses: telemetryState.cacheMisses,
        hitRatioPct: cacheHitRatioPct,
        isWarm: cacheWarm,
        remainingSeconds: cacheRemainingSeconds,
      },
      runtime: {
        databaseConnected: isDbConnected,
        dbPingMs,
        memoryRssMiB,
        memoryHeapMiB,
        uptimeSeconds: Math.floor(process.uptime()),
        activeSseClients: sseClients.size,
      },
      recovery: {
        ttrTargetMs: 5000,
        activeTier,
        activeTierLabel,
        bootCount: runtimeDoc?.bootCount || 1,
        lastBootAt: runtimeDoc?.lastBootAt || serverBootIso,
        lastDbConnectMs: runtimeDoc?.lastDbConnectMs ?? 0,
        recentRestarts: Array.isArray(runtimeDoc?.recentRestarts)
          ? runtimeDoc.recentRestarts
          : [],
        lastOutageRecovery:
          telemetryState.lastOutageRecovery ||
          runtimeDoc?.lastOutageRecovery ||
          null,
        lastConcurrencyProof: runtimeDoc?.lastConcurrencyProof || null,
      },
      failSafe,
      recentSamples: telemetryState.recentSamples,
      timestamp: new Date().toISOString(),
    });
  })
);

app.post(
  "/system/concurrency-test/init",
  requireAuth,
  asyncHandler(async (req, res) => {
    const info = await initConcurrencySandbox(req.user._id, req.body || {});
    res.status(200).json(info);
  })
);

app.post(
  "/system/concurrency-test/attempt",
  requireAuth,
  asyncHandler(async (req, res) => {
    const attemptIndex = Number(req.body?.attempt) || 0;
    const outcome = await attemptConcurrencySandboxOrder(
      req.user._id,
      attemptIndex,
      req.body?.orderCost
    );
    res.status(200).json(outcome);
  })
);

app.post(
  "/system/concurrency-test/finalize",
  requireAuth,
  asyncHandler(async (req, res) => {
    const proof = await finalizeConcurrencySandbox(req.user._id, req.body || {});
    res.status(200).json(proof);
  })
);

// ===========================================================================>
// AUTHENTICATION & ACCOUNT ROUTES
// ===========================================================================>

app.post(
  "/signup",
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.body || {};

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !name.trim() ||
      !email.trim() ||
      !password
    ) {
      throw new AppError("All fields are required.", 400);
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new AppError("Please enter a valid email address.", 400);
    }

    if (String(password).length < 6) {
      throw new AppError("Password must be at least 6 characters.", 400);
    }

    const existingUser = await UserModel.exists({ email: normalizedEmail });
    if (existingUser) {
      throw new AppError("An account with this email already exists.", 400);
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await UserModel.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
    });

    await Promise.all([
      WatchlistModel.insertMany(
        DEFAULT_WATCHLIST.map((stock) => ({ ...stock, userId: newUser._id })),
        { ordered: false }
      ),
      FundsModel.create({
        userId: newUser._id,
        openingBalance: 0,
        usedMargin: 0,
        payin: 0,
      }),
    ]);

    res.status(201).json({
      message: "Account created successfully!",
      token: signUserToken(newUser),
      user: { id: newUser._id, name: newUser.name, email: newUser.email },
    });
  })
);

app.post("/login", (req, res, next) => {
  if (
    typeof req.body?.email !== "string" ||
    typeof req.body?.password !== "string"
  ) {
    return next(new AppError("Valid email and password are required.", 400));
  }

  passport.authenticate("local", { session: false }, (err, user, info) => {
    if (err) return next(err);
    if (!user) {
      return next(
        new AppError(info?.message || "Invalid email or password.", 401)
      );
    }

    return res.status(200).json({
      message: "Login successful!",
      token: signUserToken(user),
      user: { id: user._id, name: user.name, email: user.email },
    });
  })(req, res, next);
});

app.get("/me", requireAuth, (req, res) => {
  res.json({
    user: { id: req.user._id, name: req.user.name, email: req.user.email },
  });
});

app.delete(
  "/account",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.user._id;
    const targetId = String(userId);
    for (const client of sseClients) {
      if (client.userId === targetId) {
        try {
          client.res.end();
        } catch {
          // Ignore already closed socket
        }
        sseClients.delete(client);
      }
    }
    await withUserLock(userId, () =>
      Promise.all([
        WatchlistModel.deleteMany({ userId }),
        LiveQuoteModel.deleteMany({ userId }),
        HoldingsModel.deleteMany({ userId }),
        PositionsModel.deleteMany({ userId }),
        OrdersModel.deleteMany({ userId }),
        FundsModel.deleteMany({ userId }),
        RuntimeStateModel.deleteOne({ key: `sandbox:${targetId}` }),
        UserModel.deleteOne({ _id: userId }),
      ])
    );
    res
      .status(200)
      .json({ message: "Account and all associated data deleted." });
  })
);

// ===========================================================================>
// USER-SCOPED WATCHLIST ROUTES
// ===========================================================================>

app.get(
  "/allWatchlist",
  requireAuth,
  asyncHandler(async (req, res) => {
    const watchlist = await WatchlistModel.find({ userId: req.user._id })
      .select("-userId -__v")
      .lean();
    res.json(watchlist);
  })
);

app.post(
  "/addWatchlist",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { name, price, percent, isDown } = req.body;
    const numericPrice = round2(price);

    if (!name?.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      throw new AppError("Valid stock symbol and price are required.", 400);
    }

    const symbol = name.trim().toUpperCase();
    const item = await WatchlistModel.findOneAndUpdate(
      { userId: req.user._id, name: symbol },
      {
        $set: {
          price: numericPrice,
          percent: percent || "0.00%",
          isDown: Boolean(isDown),
          source: "custom",
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    )
      .select("-userId -__v")
      .lean();

    res.status(201).json(item);
  })
);

app.delete(
  "/watchlist/demo",
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await WatchlistModel.deleteMany({
      userId: req.user._id,
      $or: [
        { source: "demo" },
        {
          source: { $exists: false },
          name: { $in: DEFAULT_WATCHLIST_NAMES },
        },
      ],
    });
    res.status(200).json({
      message: "Demo stocks removed permanently from your account.",
      deletedCount: result.deletedCount || 0,
    });
  })
);

app.post(
  "/watchlist/demo/restore",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.user._id;
    await Promise.all(
      DEFAULT_WATCHLIST.map((stock) =>
        WatchlistModel.findOneAndUpdate(
          { userId, name: stock.name },
          {
            $setOnInsert: {
              ...stock,
              userId,
              source: "demo",
            },
          },
          { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
        )
      )
    );

    const watchlist = await WatchlistModel.find({ userId })
      .select("-userId -__v")
      .lean();
    res.status(200).json({
      message: "Demo stocks restored to your account.",
      watchlist,
    });
  })
);

app.delete(
  "/watchlist/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    assertValidObjectId(req.params.id, "watchlist item ID");

    const deleted = await WatchlistModel.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();

    if (!deleted) {
      throw new AppError("Watchlist item not found.", 404);
    }
    res.status(200).json({ message: "Removed from watchlist." });
  })
);

app.get(
  "/seedWatchlist",
  requireAuth,
  asyncHandler(async (req, res) => {
    const existing = await WatchlistModel.exists({ userId: req.user._id });
    if (existing) {
      return res.json({ message: "Watchlist already populated for this user." });
    }

    await WatchlistModel.insertMany(
      DEFAULT_WATCHLIST.map((stock) => ({ ...stock, userId: req.user._id })),
      { ordered: false }
    );
    res.status(201).json({ message: "Watchlist seeded for your account!" });
  })
);

// ===========================================================================>
// SYSTEM EVENTS (SSE) & MULTI-USER FAIL-SAFE DRILL ROUTES
// ===========================================================================>

app.get("/system/events", requireAuth, (req, res) => {
  if (sseClients.size >= MAX_SSE_CLIENTS) {
    throw new AppError("Too many active event streams. Please retry shortly.", 503);
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }

  const client = { res, userId: String(req.user._id) };
  sseClients.add(client);

  writeSseEvent(res, "system_status", getFailSafeStatusPayload());

  const heartbeat = setInterval(() => {
    try {
      res.write(": heartbeat\n\n");
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(client);
    }
  }, 25000);

  req.on("close", () => {
    clearInterval(heartbeat);
    sseClients.delete(client);
  });
});

app.get("/market/failsafe/status", requireAuth, (req, res) => {
  res.json(getFailSafeStatusPayload());
});

async function completeFailSafeDrill({ reason = "AUTO_RESET" } = {}) {
  if (!failSafeState.active) return { settledCount: 0, cancelledCount: 0 };

  if (failSafeState.timer) {
    clearTimeout(failSafeState.timer);
    failSafeState.timer = null;
  }

  const recoveryStart = process.hrtime.bigint();
  failSafeState.active = false;
  failSafeState.startedAt = null;
  failSafeState.endsAt = null;
  failSafeState.cooldownUntil = Date.now() + FAILSAFE_DRILL_COOLDOWN_MS;

  let settlement = { settledCount: 0, cancelledCount: 0 };
  if (isServerLiveApiEnabled()) {
    try {
      settlement = await settleQueuedOrdersOnRecovery();
    } catch (err) {
      console.error("Failed to settle queued orders on recovery:", err);
    }
  }

  const recoveryTtrMs = Math.max(
    0.5,
    Math.round(Number(process.hrtime.bigint() - recoveryStart) / 1e4) / 100
  );
  const outageRecord = {
    recoveredAt: new Date(),
    recoveryTtrMs,
    settledCount: settlement.settledCount,
    cancelledCount: settlement.cancelledCount,
    reason,
  };
  telemetryState.lastOutageRecovery = outageRecord;
  await RuntimeStateModel.findOneAndUpdate(
    { key: "apexvault-api" },
    { $set: { lastOutageRecovery: outageRecord } },
    { upsert: true }
  ).catch(() => {});

  broadcastSse("failsafe_recovered", {
    ...getFailSafeStatusPayload(),
    recoveryReason: reason,
    recoveryTtrMs,
    settledCount: settlement.settledCount,
    cancelledCount: settlement.cancelledCount,
  });

  return settlement;
}

app.post(
  "/market/failsafe/start",
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!isServerLiveApiEnabled()) {
      throw new AppError(
        "Live Market API is already disabled by server configuration (ENABLE_LIVE_API=false).",
        400
      );
    }
    if (failSafeState.active) {
      throw new AppError(
        "A Fail-Safe Drill is already in progress for all users.",
        409
      );
    }
    const now = Date.now();
    if (failSafeState.cooldownUntil > now) {
      const waitSec = Math.ceil((failSafeState.cooldownUntil - now) / 1000);
      throw new AppError(
        `Fail-Safe Drill cooldown active. Please wait ${waitSec}s before running again.`,
        429
      );
    }

    failSafeState.active = true;
    failSafeState.startedAt = now;
    failSafeState.endsAt = now + FAILSAFE_DRILL_DURATION_MS;
    failSafeState.triggeredBy = req.user.name || "Trader";
    failSafeState.timer = setTimeout(() => {
      completeFailSafeDrill({ reason: "AUTO_RESET" }).catch((err) =>
        console.error("Fail-safe auto-reset error:", err)
      );
    }, FAILSAFE_DRILL_DURATION_MS);

    const payload = getFailSafeStatusPayload();
    broadcastSse("failsafe_started", payload);

    res.status(200).json({
      message: "Fail-Safe Drill started for 20 seconds (all active users notified).",
      ...payload,
    });
  })
);

app.post(
  "/market/failsafe/stop",
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!failSafeState.active) {
      return res.status(200).json({
        message: "Live Market API is already connected.",
        ...getFailSafeStatusPayload(),
      });
    }

    const settlement = await completeFailSafeDrill({ reason: "MANUAL_STOP" });
    res.status(200).json({
      message: "Live Market API reconnected.",
      settledCount: settlement.settledCount,
      cancelledCount: settlement.cancelledCount,
      ...getFailSafeStatusPayload(),
    });
  })
);

// ===========================================================================>
// USER-SCOPED LIVE MARKET API ROUTES (ON-DEMAND, 60s SHARED CACHE)
// ===========================================================================>

app.get(
  "/market/live",
  requireAuth,
  asyncHandler(async (req, res) => {
    const quotes = await LiveQuoteModel.find({ userId: req.user._id })
      .select("-userId -__v")
      .sort({ name: 1 })
      .lean();

    const lastSyncedAt = quotes.reduce((latest, q) => {
      const ts = q.fetchedAt ? new Date(q.fetchedAt).getTime() : 0;
      return ts > latest ? ts : latest;
    }, 0);

    const failSafe = getFailSafeStatusPayload();
    res.json({
      quotes,
      liveApiEnabled: !failSafe.isLiveDisconnected,
      failSafe,
      lastSyncedAt: lastSyncedAt ? new Date(lastSyncedAt).toISOString() : null,
      trackedSymbolsCount: LIVE_NSE_SYMBOLS.length,
    });
  })
);

app.post(
  "/market/live/sync",
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!isServerLiveApiEnabled()) {
      throw new AppError(
        "Live market API sync is currently disabled by server configuration.",
        503
      );
    }

    if (failSafeState.active) {
      const remSec = Math.max(
        1,
        Math.ceil((failSafeState.endsAt - Date.now()) / 1000)
      );
      throw new AppError(
        `Fail-Safe Drill active — Live Market API disconnected (cache bypassed). Auto-reconnecting in ${remSec}s.`,
        503
      );
    }

    const syncResult = await getSharedLiveQuotes();
    const validQuotes = syncResult.quotes;

    if (validQuotes.length === 0) {
      throw new AppError(
        "Unable to reach the free live market API right now. Fallback tiers remain active.",
        502
      );
    }

    const userId = req.user._id;
    await LiveQuoteModel.bulkWrite(
      validQuotes.map((quote) => ({
        updateOne: {
          filter: { userId, name: quote.name },
          update: { $set: { ...quote, userId } },
          upsert: true,
        },
      })),
      { ordered: false }
    );

    // Sync LTP & day change on any matching user Holdings & Positions so P&L updates live
    const quoteMap = new Map(validQuotes.map((q) => [q.name, q]));
    const [userHoldings, userPositions] = await Promise.all([
      HoldingsModel.find({ userId }),
      PositionsModel.find({ userId }),
    ]);

    const portfolioUpdates = [];
    for (const h of userHoldings) {
      const live = quoteMap.get(String(h.name || "").toUpperCase());
      if (live) {
        h.price = live.price;
        h.day = live.percent;
        h.net = formatNetPercent(h.avg, live.price);
        h.isLoss = Boolean(live.isDown);
        portfolioUpdates.push(h.save());
      }
    }
    for (const p of userPositions) {
      const live = quoteMap.get(String(p.name || "").toUpperCase());
      if (live) {
        p.price = live.price;
        p.day = live.percent;
        p.net = formatNetPercent(p.avg, live.price);
        p.isLoss = live.price < p.avg;
        portfolioUpdates.push(p.save());
      }
    }
    if (portfolioUpdates.length > 0) {
      await Promise.all(portfolioUpdates);
    }

    const quotes = await LiveQuoteModel.find({ userId })
      .select("-userId -__v")
      .sort({ name: 1 })
      .lean();

    // If any orders were queued during an earlier server-disabled outage, settle them now
    settleQueuedOrdersOnRecovery().catch((err) =>
      console.error("Post-sync queued order settlement error:", err)
    );

    res.status(200).json({
      message: `Synced ${validQuotes.length} live NSE quotes${
        syncResult.fromCache ? " (shared cache)" : ""
      }.`,
      quotes,
      provider: "Yahoo Finance",
      fromCache: syncResult.fromCache,
      cacheAgeSeconds: syncResult.cacheAgeSeconds,
      lastSyncedAt: syncResult.fetchedAt,
    });
  })
);

app.delete(
  "/market/live/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    assertValidObjectId(req.params.id, "live quote ID");

    const deleted = await LiveQuoteModel.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();

    if (!deleted) {
      throw new AppError("Live quote not found.", 404);
    }
    res.status(200).json({ message: "Removed from live market list." });
  })
);

app.delete(
  "/market/live",
  requireAuth,
  asyncHandler(async (req, res) => {
    await LiveQuoteModel.deleteMany({ userId: req.user._id });
    res.status(200).json({ message: "Live market quotes cleared." });
  })
);

// ===========================================================================>
// USER-SCOPED HOLDINGS, POSITIONS & ORDERS ROUTES
// ===========================================================================>

app.get(
  "/allHoldings",
  requireAuth,
  asyncHandler(async (req, res) => {
    const holdings = await HoldingsModel.find({ userId: req.user._id })
      .select("-userId -__v")
      .lean();
    res.json(holdings);
  })
);

app.get(
  "/allPositions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const positions = await PositionsModel.find({ userId: req.user._id })
      .select("-userId -__v")
      .lean();
    res.json(positions);
  })
);

app.get(
  "/allOrders",
  requireAuth,
  asyncHandler(async (req, res) => {
    const orders = await OrdersModel.find({ userId: req.user._id })
      .select("-userId -__v")
      .sort({ _id: -1 })
      .lean();
    res.json(orders);
  })
);

app.delete(
  "/orders/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    assertValidObjectId(req.params.id, "order ID");

    const deleted = await OrdersModel.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();

    if (!deleted) {
      throw new AppError("Order not found.", 404);
    }
    res.status(200).json({ message: "Order deleted." });
  })
);

app.delete(
  "/orders",
  requireAuth,
  asyncHandler(async (req, res) => {
    await OrdersModel.deleteMany({ userId: req.user._id });
    res.status(200).json({ message: "All order history cleared." });
  })
);

// ===========================================================================>
// USER-SCOPED FUNDS ROUTES
// ===========================================================================>

async function getOrCreateFunds(userId) {
  return FundsModel.findOneAndUpdate(
    { userId },
    {
      $setOnInsert: {
        userId,
        openingBalance: 0,
        usedMargin: 0,
        payin: 0,
      },
    },
    { upsert: true, returnDocument: "after" }
  );
}

function formatFundsResponse(funds) {
  return {
    _id: funds._id,
    openingBalance: round2(funds.openingBalance),
    usedMargin: round2(funds.usedMargin),
    payin: round2(funds.payin),
    availableMargin: calcAvailableMargin(funds),
  };
}

app.get(
  "/funds",
  requireAuth,
  asyncHandler(async (req, res) => {
    const funds = await getOrCreateFunds(req.user._id);
    res.json(formatFundsResponse(funds));
  })
);

const MAX_WALLET_CASH_CAP = 700000;

app.post(
  "/funds/add",
  requireAuth,
  asyncHandler(async (req, res) => {
    const numericAmount = round2(req.body.amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new AppError("Enter a valid deposit amount.", 400);
    }

    const updated = await withUserLock(req.user._id, async () => {
      await getOrCreateFunds(req.user._id);

      // Conditional atomic WiredTiger deposit cap (total cash <= ₹7,00,000)
      const updatedFunds = await FundsModel.findOneAndUpdate(
        {
          userId: req.user._id,
          $expr: {
            $lte: [
              { $add: ["$openingBalance", "$payin", numericAmount] },
              MAX_WALLET_CASH_CAP + 0.005,
            ],
          },
        },
        {
          $inc: { payin: numericAmount },
        },
        { returnDocument: "after" }
      );

      if (!updatedFunds) {
        const latest = await getOrCreateFunds(req.user._id);
        const currentTotal = Math.max(
          0,
          round2((latest.openingBalance || 0) + (latest.payin || 0))
        );
        const remainingRoom = Math.max(
          0,
          round2(MAX_WALLET_CASH_CAP - currentTotal)
        );
        throw new AppError(
          remainingRoom <= 0
            ? `Account has reached the ₹${MAX_WALLET_CASH_CAP.toLocaleString(
                "en-IN"
              )}.00 maximum cash cap.`
            : `Deposit exceeds the ₹${MAX_WALLET_CASH_CAP.toLocaleString(
                "en-IN"
              )}.00 cash cap (Remaining deposit room: ₹${remainingRoom.toLocaleString(
                "en-IN",
                { minimumFractionDigits: 2, maximumFractionDigits: 2 }
              )}).`,
          400
        );
      }

      return formatFundsResponse(updatedFunds);
    });

    res.status(200).json(updated);
  })
);

app.post(
  "/funds/withdraw",
  requireAuth,
  asyncHandler(async (req, res) => {
    const numericAmount = round2(req.body.amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new AppError("Enter a valid withdrawal amount.", 400);
    }

    const updated = await withUserLock(req.user._id, async () => {
      const snapshot = await getOrCreateFunds(req.user._id);
      if (numericAmount > calcAvailableMargin(snapshot)) {
        throw new AppError("Insufficient available margin to withdraw.", 400);
      }

      const payinDeduct = Math.min(
        Math.max(0, round2(snapshot.payin)),
        numericAmount
      );
      const openingDeduct = round2(numericAmount - payinDeduct);

      // Conditional atomic WiredTiger balance deduction (prevents race overdrafts)
      const deductedFunds = await FundsModel.findOneAndUpdate(
        {
          userId: req.user._id,
          payin: { $gte: round2(payinDeduct - 0.005) },
          $expr: {
            $gte: [
              {
                $subtract: [
                  { $add: ["$openingBalance", "$payin"] },
                  "$usedMargin",
                ],
              },
              round2(numericAmount - 0.005),
            ],
          },
        },
        {
          $inc: {
            payin: -payinDeduct,
            openingBalance: -openingDeduct,
          },
        },
        { returnDocument: "after" }
      );

      if (!deductedFunds) {
        throw new AppError("Insufficient available margin to withdraw.", 400);
      }

      return formatFundsResponse(deductedFunds);
    });

    res.status(200).json(updated);
  })
);

// ===========================================================================>
// USER-SCOPED ORDER EXECUTION ROUTE
// ===========================================================================>

function syncPortfolioEntry(
  Model,
  doc,
  { userId, symbol, qty, price, isSell, isPosition = false }
) {
  if (isSell) {
    if (!doc) return null;
    if (doc.qty <= qty) return Model.deleteOne({ _id: doc._id });

    doc.qty -= qty;
    doc.price = price;
    doc.net = formatNetPercent(doc.avg, price);
    if (isPosition) doc.isLoss = price < doc.avg;
    return doc.save();
  }

  if (doc) {
    const newQty = doc.qty + qty;
    const newAvg = round2((doc.avg * doc.qty + price * qty) / newQty);
    doc.qty = newQty;
    doc.avg = newAvg;
    doc.price = price;
    doc.net = formatNetPercent(newAvg, price);
    if (isPosition) doc.isLoss = price < newAvg;
    return doc.save();
  }

  return Model.create({
    userId,
    name: symbol,
    qty,
    avg: price,
    price,
    net: "+0.00%",
    day: "+0.00%",
    ...(isPosition ? { product: "CNC", isLoss: false } : {}),
  });
}

async function executeOrderWithinLock({
  userId,
  symbol,
  numericQty,
  numericPrice,
  normalizedMode,
  existingQueuedOrder = null,
  note = "",
}) {
  const isSell = normalizedMode === "SELL";
  const orderValue = round2(numericQty * numericPrice);

  const [funds, existingHolding, existingPosition] = await Promise.all([
    getOrCreateFunds(userId),
    HoldingsModel.findOne({ name: symbol, userId }),
    PositionsModel.findOne({ name: symbol, userId }),
  ]);

  let updatedFunds = funds;

  if (isSell) {
    if (!existingHolding || existingHolding.qty < numericQty) {
      throw new AppError(`Insufficient ${symbol} holdings to sell.`, 400);
    }

    const avgBuyPrice = round2(existingHolding.avg);
    const costBasisSold = round2(numericQty * avgBuyPrice);
    const realizedPnL = round2((numericPrice - avgBuyPrice) * numericQty);
    const nextUsedMargin = Math.max(
      0,
      round2(funds.usedMargin - costBasisSold)
    );

    updatedFunds = await FundsModel.findOneAndUpdate(
      { userId },
      {
        $set: { usedMargin: nextUsedMargin },
        $inc: { openingBalance: realizedPnL },
      },
      { returnDocument: "after" }
    );
  } else {
    // Conditional atomic WiredTiger margin reservation (prevents concurrent overdrafts)
    const deductedFunds = await FundsModel.findOneAndUpdate(
      {
        userId,
        $expr: {
          $gte: [
            {
              $subtract: [
                { $add: ["$openingBalance", "$payin"] },
                "$usedMargin",
              ],
            },
            round2(orderValue - 0.005),
          ],
        },
      },
      { $inc: { usedMargin: orderValue } },
      { returnDocument: "after" }
    );

    if (!deductedFunds) {
      const latestFunds = await getOrCreateFunds(userId);
      const availableMargin = calcAvailableMargin(latestFunds);
      throw new AppError(
        `Insufficient margin (Available: ₹${availableMargin.toFixed(
          2
        )}, Required: ₹${orderValue.toFixed(2)}).`,
        400
      );
    }
    updatedFunds = deductedFunds;
  }

  let savedOrderPromise;
  if (existingQueuedOrder) {
    existingQueuedOrder.qty = numericQty;
    existingQueuedOrder.price = numericPrice;
    existingQueuedOrder.status = "EXECUTED";
    existingQueuedOrder.settledAt = new Date();
    existingQueuedOrder.note = note;
    savedOrderPromise = existingQueuedOrder.save();
  } else {
    savedOrderPromise = OrdersModel.create({
      userId,
      name: symbol,
      qty: numericQty,
      price: numericPrice,
      mode: normalizedMode,
      status: "EXECUTED",
      committedAmount: orderValue,
      settledAt: new Date(),
      note,
    });
  }

  const [, , , , savedOrder] = await Promise.all([
    syncPortfolioEntry(HoldingsModel, existingHolding, {
      userId,
      symbol,
      qty: numericQty,
      price: numericPrice,
      isSell,
    }),
    syncPortfolioEntry(PositionsModel, existingPosition, {
      userId,
      symbol,
      qty: numericQty,
      price: numericPrice,
      isSell,
      isPosition: true,
    }),
    WatchlistModel.updateMany(
      { userId, name: symbol },
      { $set: { price: numericPrice } }
    ),
    LiveQuoteModel.updateMany(
      { userId, name: symbol },
      { $set: { price: numericPrice } }
    ),
    savedOrderPromise,
  ]);

  return {
    order: savedOrder,
    funds: formatFundsResponse(updatedFunds || funds),
  };
}

let settlementInProgress = false;

async function settleQueuedOrdersOnRecovery() {
  if (settlementInProgress || isLiveApiDisconnected()) {
    return { settledCount: 0, cancelledCount: 0 };
  }

  settlementInProgress = true;
  let settledCount = 0;
  let cancelledCount = 0;

  try {
    const queuedOrders = await OrdersModel.find({ status: "QUEUED" }).sort({
      createdAt: 1,
    });
    if (queuedOrders.length === 0) {
      return { settledCount: 0, cancelledCount: 0 };
    }

    // Fetch fresh live quotes for any queued NSE symbols
    const uniqueLiveEntries = [];
    const seen = new Set();
    for (const order of queuedOrders) {
      const sym = String(order.name || "").toUpperCase();
      if (!seen.has(sym) && LIVE_SYMBOL_MAP.has(sym)) {
        seen.add(sym);
        uniqueLiveEntries.push(LIVE_SYMBOL_MAP.get(sym));
      }
    }

    const freshPriceMap = new Map();
    if (uniqueLiveEntries.length > 0) {
      const freshQuotes = await fetchLiveQuotesBatched(uniqueLiveEntries);
      for (const q of freshQuotes) {
        freshPriceMap.set(q.name, q.price);
      }
    }

    for (const order of queuedOrders) {
      const symbol = String(order.name || "").toUpperCase();
      const livePrice = freshPriceMap.get(symbol);
      const execPrice =
        Number.isFinite(livePrice) && livePrice > 0
          ? round2(livePrice)
          : round2(order.price);
      const committedBudget = round2(
        order.committedAmount || order.qty * order.price
      );

      await withUserLock(order.userId, async () => {
        const freshOrder = await OrdersModel.findOne({
          _id: order._id,
          status: "QUEUED",
        });
        if (!freshOrder) return;

        let targetQty = Math.max(1, Math.floor(Number(freshOrder.qty) || 1));

        if (freshOrder.mode === "BUY") {
          const affordableAtCommitted = Math.floor(
            (committedBudget + 1e-6) / execPrice
          );
          if (affordableAtCommitted < 1) {
            freshOrder.status = "CANCELLED";
            freshOrder.settledAt = new Date();
            freshOrder.note = `Cancelled on recovery: live price ₹${execPrice.toFixed(
              2
            )}/stock exceeded your committed margin ₹${committedBudget.toFixed(
              2
            )} (₹0 deducted).`;
            await freshOrder.save();
            cancelledCount += 1;

            sendSseToUser(freshOrder.userId, "order_settled", {
              orderId: String(freshOrder._id),
              name: symbol,
              mode: freshOrder.mode,
              qty: freshOrder.qty,
              price: execPrice,
              total: 0,
              status: "CANCELLED",
              note: freshOrder.note,
            });
            return;
          }

          const funds = await getOrCreateFunds(freshOrder.userId);
          const maxWalletShares = Math.floor(
            (calcAvailableMargin(funds) + 1e-6) / execPrice
          );
          targetQty = Math.min(affordableAtCommitted, maxWalletShares);

          if (targetQty < 1) {
            freshOrder.status = "CANCELLED";
            freshOrder.settledAt = new Date();
            freshOrder.note = `Cancelled on recovery: available wallet margin could not cover ₹${execPrice.toFixed(
              2
            )}/stock.`;
            await freshOrder.save();
            cancelledCount += 1;

            sendSseToUser(freshOrder.userId, "order_settled", {
              orderId: String(freshOrder._id),
              name: symbol,
              mode: freshOrder.mode,
              qty: freshOrder.qty,
              price: execPrice,
              total: 0,
              status: "CANCELLED",
              note: freshOrder.note,
            });
            return;
          }
        } else {
          // SELL / EXIT floor check: protect against market price drops below minimum proceeds
          const actualRecoveryProceeds = round2(targetQty * execPrice);
          if (actualRecoveryProceeds + 0.005 < committedBudget) {
            freshOrder.status = "CANCELLED";
            freshOrder.settledAt = new Date();
            freshOrder.note = `Cancelled on recovery: live proceeds ₹${actualRecoveryProceeds.toFixed(
              2
            )} (@ ₹${execPrice.toFixed(
              2
            )}/stock) fell below your minimum floor ₹${committedBudget.toFixed(
              2
            )} (0 shares sold).`;
            await freshOrder.save();
            cancelledCount += 1;

            sendSseToUser(freshOrder.userId, "order_settled", {
              orderId: String(freshOrder._id),
              name: symbol,
              mode: freshOrder.mode,
              qty: targetQty,
              price: execPrice,
              total: 0,
              status: "CANCELLED",
              note: freshOrder.note,
            });
            return;
          }
        }

        try {
          const settlementNote = livePrice
            ? `Auto-executed on Live API recovery: ${targetQty} sh @ ₹${execPrice.toFixed(
                2
              )}/stock (${
                freshOrder.mode === "BUY" ? "committed margin" : "min floor"
              } ₹${committedBudget.toFixed(2)}).`
            : `Auto-executed on recovery at API quote ₹${execPrice.toFixed(
                2
              )}/stock.`;

          const result = await executeOrderWithinLock({
            userId: freshOrder.userId,
            symbol,
            numericQty: targetQty,
            numericPrice: execPrice,
            normalizedMode: freshOrder.mode,
            existingQueuedOrder: freshOrder,
            note: settlementNote,
          });

          settledCount += 1;
          sendSseToUser(freshOrder.userId, "order_settled", {
            orderId: String(result.order._id),
            name: symbol,
            mode: freshOrder.mode,
            qty: targetQty,
            price: execPrice,
            total: round2(targetQty * execPrice),
            status: "EXECUTED",
            note: settlementNote,
          });
        } catch (err) {
          freshOrder.status = "CANCELLED";
          freshOrder.settledAt = new Date();
          freshOrder.note = `Cancelled on recovery: ${
            err?.message || "margin or holdings unavailable"
          }`;
          await freshOrder.save();
          cancelledCount += 1;

          sendSseToUser(freshOrder.userId, "order_settled", {
            orderId: String(freshOrder._id),
            name: symbol,
            mode: freshOrder.mode,
            qty: freshOrder.qty,
            price: execPrice,
            total: 0,
            status: "CANCELLED",
            note: freshOrder.note,
          });
        }
      });
    }

    return { settledCount, cancelledCount };
  } finally {
    settlementInProgress = false;
  }
}

async function resolveAuthoritativeStockPrice(
  userId,
  symbol,
  fallbackPrice = 0
) {
  const normalizedSymbol = String(symbol || "").trim().toUpperCase();
  const cacheWarm =
    !isLiveApiDisconnected() &&
    sharedLiveCache.quotes.length > 0 &&
    Date.now() - sharedLiveCache.fetchedAtMs < LIVE_CACHE_TTL_MS;

  if (cacheWarm) {
    const cachedHit = sharedLiveCache.quotes.find(
      (q) => q.name === normalizedSymbol
    );
    if (cachedHit && Number(cachedHit.price) > 0) {
      return { price: round2(cachedHit.price), source: "live_cache" };
    }
  }

  const [liveDoc, watchDoc, holdingDoc] = await Promise.all([
    LiveQuoteModel.findOne({ userId, name: normalizedSymbol })
      .select("price")
      .lean(),
    WatchlistModel.findOne({ userId, name: normalizedSymbol })
      .select("price source")
      .lean(),
    HoldingsModel.findOne({ userId, name: normalizedSymbol })
      .select("price")
      .lean(),
  ]);

  if (liveDoc && Number(liveDoc.price) > 0) {
    return { price: round2(liveDoc.price), source: "live_api" };
  }
  if (watchDoc && Number(watchDoc.price) > 0) {
    return { price: round2(watchDoc.price), source: watchDoc.source || "watchlist" };
  }
  if (holdingDoc && Number(holdingDoc.price) > 0) {
    return { price: round2(holdingDoc.price), source: "holdings" };
  }
  return { price: round2(fallbackPrice), source: "fallback" };
}

app.get(
  "/market/quote/:symbol",
  requireAuth,
  asyncHandler(async (req, res) => {
    const symbol = String(req.params.symbol || "").trim().toUpperCase();
    if (!symbol) {
      throw new AppError("Stock symbol is required.", 400);
    }
    const resolved = await resolveAuthoritativeStockPrice(
      req.user._id,
      symbol,
      0
    );
    res.status(200).json({
      symbol,
      price: resolved.price,
      source: resolved.source,
      isLiveDisconnected: isLiveApiDisconnected(),
    });
  })
);

app.post(
  "/newOrder",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.user._id;
    const { name, qty, price, committedMargin, mode } = req.body || {};
    const normalizedMode = String(mode || "").toUpperCase();
    const numericQty = Number(qty);
    const clientFallbackPrice = round2(price);

    if (
      typeof name !== "string" ||
      !name.trim() ||
      !["BUY", "SELL"].includes(normalizedMode) ||
      !Number.isSafeInteger(numericQty) ||
      numericQty < 1
    ) {
      throw new AppError(
        "Please enter a valid symbol, order mode, and whole share quantity.",
        400
      );
    }

    const symbol = name.trim().toUpperCase();
    const isSell = normalizedMode === "SELL";

    const resolvedQuote = await resolveAuthoritativeStockPrice(
      userId,
      symbol,
      clientFallbackPrice
    );
    const authoritativePrice = resolvedQuote.price;

    if (!Number.isFinite(authoritativePrice) || authoritativePrice <= 0) {
      throw new AppError("Unable to determine valid stock price.", 400);
    }

    const hasExplicitMargin =
      committedMargin !== undefined &&
      committedMargin !== null &&
      committedMargin !== "";
    const targetMargin = hasExplicitMargin
      ? round2(committedMargin)
      : round2(numericQty * authoritativePrice);

    if (!Number.isFinite(targetMargin) || targetMargin <= 0) {
      throw new AppError(
        isSell
          ? "Please enter a valid minimum proceeds floor greater than ₹0."
          : "Please enter a valid committed margin greater than ₹0.",
        400
      );
    }

    // If Live Market API is disconnected (Fail-Safe Drill or server-disabled),
    // never block trading: queue the order safely and auto-settle on recovery.
    if (isLiveApiDisconnected()) {
      const queuedResult = await withUserLock(userId, async () => {
        const [funds, existingHolding, existingQueued] = await Promise.all([
          getOrCreateFunds(userId),
          HoldingsModel.findOne({ name: symbol, userId }),
          OrdersModel.find({ userId, status: "QUEUED" }).lean(),
        ]);

        let queuedQty = numericQty;

        if (isSell) {
          const alreadyQueuedSellQty = existingQueued
            .filter((o) => o.mode === "SELL" && o.name === symbol)
            .reduce((acc, o) => acc + (Number(o.qty) || 0), 0);
          const availableQty =
            (existingHolding ? existingHolding.qty : 0) - alreadyQueuedSellQty;

          if (availableQty < numericQty) {
            throw new AppError(
              `Insufficient available ${symbol} holdings to queue sell.`,
              400
            );
          }
        } else {
          const alreadyQueuedBuyAmt = existingQueued
            .filter((o) => o.mode === "BUY")
            .reduce(
              (acc, o) =>
                acc +
                round2(o.committedAmount || (o.qty || 0) * (o.price || 0)),
              0
            );
          const availableMargin = round2(
            calcAvailableMargin(funds) - alreadyQueuedBuyAmt
          );
          if (availableMargin + 0.005 < targetMargin) {
            throw new AppError(
              `Insufficient margin to queue order (Available: ₹${Math.max(
                0,
                availableMargin
              ).toFixed(2)}, Committed: ₹${targetMargin.toFixed(2)}).`,
              400
            );
          }
          queuedQty = Math.max(
            1,
            Math.floor((targetMargin + 1e-6) / authoritativePrice)
          );
        }

        const queuedOrder = await OrdersModel.create({
          userId,
          name: symbol,
          qty: queuedQty,
          price: authoritativePrice,
          mode: normalizedMode,
          status: "QUEUED",
          committedAmount: targetMargin,
          note: isSell
            ? `Queued during Live API outage (Min floor ₹${targetMargin.toFixed(
                2
              )}) — settles on reconnect if live value meets floor.`
            : `Queued during Live API outage (Committed margin ₹${targetMargin.toFixed(
                2
              )}) — buys max whole shares on reconnect if price fits margin.`,
        });

        return {
          order: queuedOrder,
          funds: formatFundsResponse(funds),
        };
      });

      return res.status(202).json({
        message: `Live API offline — ${normalizedMode} order for ${symbol} (${
          isSell ? "Min floor" : "Committed margin"
        } ₹${targetMargin.toFixed(
          2
        )}) queued safely for automatic check on reconnect.`,
        queued: true,
        status: "QUEUED",
        order: queuedResult.order,
        funds: queuedResult.funds,
      });
    }

    // Online execution: strictly enforce authoritative per-stock price & margin cap/floor
    let finalExecQty = numericQty;
    if (isSell) {
      const actualProceeds = round2(numericQty * authoritativePrice);
      if (actualProceeds + 0.005 < targetMargin) {
        throw new AppError(
          `Current market proceeds (₹${actualProceeds.toFixed(
            2
          )} @ ₹${authoritativePrice.toFixed(
            2
          )}/stock) are below your minimum proceeds floor (₹${targetMargin.toFixed(
            2
          )}).`,
          400
        );
      }
    } else {
      finalExecQty = Math.floor((targetMargin + 1e-6) / authoritativePrice);
      if (finalExecQty < 1) {
        throw new AppError(
          `Committed margin (₹${targetMargin.toFixed(
            2
          )}) is below 1 share's market price (₹${authoritativePrice.toFixed(
            2
          )}/stock).`,
          400
        );
      }
    }

    const execution = await withUserLock(userId, () =>
      executeOrderWithinLock({
        userId,
        symbol,
        numericQty: finalExecQty,
        numericPrice: authoritativePrice,
        normalizedMode,
        note: isSell
          ? `Sold ${finalExecQty} sh @ ₹${authoritativePrice.toFixed(2)}/stock.`
          : `Bought ${finalExecQty} sh @ ₹${authoritativePrice.toFixed(
              2
            )}/stock within committed margin ₹${targetMargin.toFixed(2)}.`,
      })
    );

    res.status(201).json({
      message: "Order executed and saved!",
      queued: false,
      status: "EXECUTED",
      order: execution.order,
      funds: execution.funds,
    });
  })
);

app.use(globalErrorHandler);

// ===========================================================================>
// DATABASE CONNECTION & SERVER STARTUP
// ===========================================================================>

let server;

async function startServer() {
  try {
    const dbConnectStart = process.hrtime.bigint();
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 10,
    });
    const dbConnectMs =
      Math.round(Number(process.hrtime.bigint() - dbConnectStart) / 1e4) / 100;
    console.log("MongoDB connected!");

    // Record container boot & measure auto-restart TTR if recovering from a recent crash/stop
    try {
      const now = new Date();
      const prev = await RuntimeStateModel.findOne({ key: "apexvault-api" });
      const nextBootCount = (prev?.bootCount || 0) + 1;
      const restarts = Array.isArray(prev?.recentRestarts)
        ? [...prev.recentRestarts]
        : [];

      if (prev?.lastStoppedAt) {
        const elapsedMs = now.getTime() - new Date(prev.lastStoppedAt).getTime();
        if (elapsedMs > 0 && elapsedMs < 60000) {
          restarts.unshift({
            recoveredAt: now,
            recoveryTtrMs: round2(elapsedMs),
            dbConnectMs,
            trigger: "CONTAINER_AUTO_RESTART",
          });
        }
      }

      await RuntimeStateModel.findOneAndUpdate(
        { key: "apexvault-api" },
        {
          $set: {
            bootCount: nextBootCount,
            lastBootAt: now,
            lastDbConnectMs: dbConnectMs,
            lastStoppedAt: null,
            recentRestarts: restarts.slice(0, 5),
          },
        },
        { upsert: true }
      );
    } catch (stateErr) {
      console.error("Runtime state boot log warning:", stateErr.message);
    }

    server = app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      // Auto-settle any queued orders left in MongoDB if a restart occurred during an outage
      if (!isLiveApiDisconnected()) {
        settleQueuedOrdersOnRecovery().catch((err) =>
          console.error("Boot queued-order settlement warning:", err)
        );
      }
    });
  } catch (error) {
    console.error("Failed to connect to MongoDB:", error);
    process.exit(1);
  }
}

async function shutdown() {
  console.log("Shutting down gracefully...");
  if (failSafeState.timer) {
    clearTimeout(failSafeState.timer);
    failSafeState.timer = null;
  }
  for (const client of sseClients) {
    try {
      client.res.end();
    } catch {
      // Ignore already closed streams
    }
  }
  sseClients.clear();
  if (server) {
    server.close();
    if (typeof server.closeAllConnections === "function") {
      server.closeAllConnections();
    }
  }
  if (mongoose.connection.readyState === 1) {
    await RuntimeStateModel.updateOne(
      { key: "apexvault-api" },
      { $set: { lastStoppedAt: new Date() } },
      { upsert: true }
    ).catch(() => {});
  }
  await mongoose.connection.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

startServer();
