- **Project Report (View Live with Clickable Links):**
[Open ApexVault Report PDF](https://ajinkyakarale165712-max.github.io/ApexVault/ApexVault_Project_Report_Final.pdf)



# ApexVault & ApexDesk

**ApexVault** (public platform portal) and **ApexDesk** (authenticated equity trading terminal) form a containerized full-stack retail trading application engineered for graceful degradation under external market-API blackouts, database-level atomic balance protection, and automated container recovery.

---

## Architecture Overview

The stack runs as **3 isolated Docker services** on a private user-defined bridge network (`apexvault-net`) behind a single-origin Nginx gateway on **Port `80`**:

| Service | Container | Stack | Exposure | Role |
| :--- | :--- | :--- | :--- | :--- |
| **Web Gateway** | `apexvault-web` | Multi-stage `node:20-alpine` -> `nginx:1.27-alpine` | Host `:80` | Serves `/` (ApexVault SPA) & `/desk/` (ApexDesk SPA); proxies `/api/*` and unbuffered SSE `/api/system/events`; enforces rate & connection limits. |
| **Trading API** | `apexvault-backend` | `node:20-alpine` (non-root `uid=1000`) | Internal `:3002` | JWT auth, 40-stock NSE live sync + 60s shared RAM cache, 20s Fail-Safe outage queue & recovery engine, atomic wallet mutations, and live SLA/TTR telemetry. |
| **Database** | `apexvault-mongodb` | `mongo:7` (`--wiredTigerCacheSizeGB 0.25`) | Internal `:27017` | Persists users, wallets, holdings, positions, orders, cached quotes, and the verified TTR ledger on named volume `apexvault_mongo_data`. |

---

## Core Capabilities

- **3-Tier Market Feed Resilience:**
  1. **Tier 1 — On-Demand Live NSE Sync:** Fetches 40 top NIFTY equities in rate-friendly batches of 8 (zero idle background polling) and updates portfolio P&L on refresh.
  2. **Tier 2 — 60-Second Shared Server Cache:** Coalesces concurrent sync requests in memory for sub-50 ms cached responses.
  3. **Tier 3 — Outage Fallback & Order Queue:** Automatically falls back to persisted quotes during upstream blackouts, broadcasts live countdown alerts over authenticated Server-Sent Events (SSE), accepts trades as `HTTP 202 QUEUED`, and settles whole shares within committed margin upon recovery (or cancels safely with zero deduction if live recovery price exceeds committed margin).
- **WiredTiger Atomic Wallet Safety:** Single-document conditional `findOneAndUpdate` (`$gte` / `$expr` + `$inc`) locks prevent concurrent double-spend overdrafts across deposits (`₹7,00,000` cap), withdrawals, live orders, and an isolated `₹4,000` concurrency test sandbox.
- **Portfolio Market-Shock Simulator:** Non-destructive `-50%` to `+50%` interactive stress slider and historical crash/rally presets inside Holdings.
- **VaultHealth SLA Observatory:** Built-in telemetry console (`/desk/apps`) for `10x / 25x / 50x` load bursts, parallel double-spend race verification, active fallback-tier tracking, and persistent Time-to-Recovery (`TTR`) logging.

---

## Quick Start (Docker Compose)

1. **Create your local environment file** (never committed to Git or baked into images):
   ```bash
   cp .env.example .env
   chmod 600 .env
   ```
   Update `JWT_SECRET` inside `.env` with a strong random 64-character hex string (for example, `openssl rand -hex 32`).

2. **Build and start all 3 containers:**
   ```bash
   docker compose up -d --build
   ```

3. **Open the application:**
   - **ApexVault Website:** `http://localhost`
   - **ApexDesk Terminal:** `http://localhost/desk/`
   - **API Health Check:** `http://localhost/api/health`

4. **Production CloudWatch Logging Override (AWS EC2):**
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.aws.yml up -d --no-build
   ```

---

## Repository Structure

```text
ApexVault/
├── backend/                  # Express REST + SSE API, Mongoose models, atomic diagnostics
│   ├── config/               # Passport JWT strategy
│   ├── model/ & schemas/     # Users, Funds, Holdings, Positions, Orders, Quotes, RuntimeState
│   ├── utils/                # Validation helpers & ₹4,000 atomic concurrency sandbox
│   ├── Dockerfile            # Non-root node:20-alpine production image
│   └── index.js              # API routes, 3-tier market sync, outage settlement & telemetry
├── dashboard/                # ApexDesk React trading terminal (/desk/)
│   └── src/components/       # WatchList, BuyActionWindow, Holdings, PortfolioStressSimulator, VaultHealthSLA
├── frontend/                 # ApexVault public React web portal (/)
├── nginx/nginx.conf          # Single-origin reverse proxy, security headers, rate limits & SSE config
├── Dockerfile.web            # Multi-stage React builder + Nginx 1.27 runtime image
├── docker-compose.yml        # Local & base 3-container orchestration
├── docker-compose.aws.yml    # Non-blocking AWS CloudWatch Logs override
└── .env.example              # Safe environment variable template
```
