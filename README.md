# RESQNET AI
### Autonomous Emergency Response & Supply Chain Logistics Swarm

> **"When Disaster Strikes, Intelligence Responds."**

---

## Project Introduction

RESQNET AI is a full-stack MERN disaster response and emergency relief logistics coordination platform powered by **five collaborating deterministic software agents**. It connects **Citizens**, **Emergency Command Administrators**, and **Warehouse Managers** inside a real-time dark-ops command interface built for urban disaster scenarios such as flash flooding in Bengaluru.

> **Simulation Notice:** This hackathon MVP uses simulated Bengaluru disaster scenarios, simulated GPS coordinates, simulated road conditions (`CLEAR`, `MODERATE`, `BLOCKED`), and simulated vehicle telemetry. It does not represent live government feeds, real autonomous LLM agents, or live traffic safety guarantees.

---

## Problem Statement

During urban emergencies such as floods, fires, road accidents, medical emergencies, or infrastructure failures, relief coordination frequently breaks down across disconnected channels:
- Citizens submit unstructured distress reports without standardized supply quantities or triage priority.
- Command teams lack real-time visibility into which nearby warehouses hold required supplies.
- Dispatchers risk double-booking vehicles or routing supplies through flooded/blocked corridors.
- Warehouse managers and citizens lack synchronized status updates from allocation through final delivery.

---

## Proposed Solution

RESQNET AI replaces manual coordination bottlenecks with a deterministic, explainable **five-agent logistics swarm** backed by MongoDB/Mongoose persistence, JWT + role-based access control (RBAC), inventory transaction auditing, and JWT-authenticated room-scoped Socket.IO real-time updates:

**Detect emergencies → Analyse severity → Identify resources → Calculate routes → Dispatch assistance → Track delivery → Coordinate response.**

---

## Project Architecture

```text
+-------------------+      HTTPS / JWT + Auth Socket.IO   +-------------------------------+
|  React + Vite UI  | <---------------------------------> |  Express.js + Socket.IO API   |
|  (SPA Client)     |                                     |  (Node.js Backend)            |
+-------------------+                                     +---------------+---------------+
                                                                          |
                                                          Mongoose ODM    |
                                                          (retryWrites=false)
                                                                          v
                                                          +-------------------------------+
                                                          | Azure Cosmos DB (MongoDB API) |
                                                          | / Local In-Memory MongoDB Dev |
                                                          +-------------------------------+
```

### Multi-Agent Execution Pipeline
```text
EMERGENCY RECEIVED
       |
       v
[1] Emergency Detection Agent  --> Severity, Priority, & Completeness Check
       |
       v
[2] Supply Management Agent    --> Nearest Stocked Hub & Reservation Check (No negative stock)
       |
       v
[3] Route Intelligence Agent   --> Simulated Corridor Scoring (CLEAR/MODERATE/BLOCKED)
       |
       v
[4] Dispatch Agent             --> Capacity Match & Atomic Vehicle Claim (No double-booking)
       |
       v
[5] Coordination Agent         --> Inventory Deduction, InventoryTransaction, ReliefOrder, Logs
       |
       v
DELIVERY TRACKING --> DELIVERED (Vehicle Released) or FAILED (Vehicle Released / Retry Ready)
```

---

## Five-Agent Architecture

1. **Emergency Detection Agent** (`server/agents/emergencyDetectionAgent.js`)
   - Analyses title, description, category (`Flood`, `Fire`, `Road Accident`, `Medical Emergency`, `Food Shortage`, `Water Shortage`, `Infrastructure Emergency`, `Other Disaster`), risk keywords, and affected headcount.
   - Assigns deterministic severity & priority (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), flags incomplete reports (`completenessWarnings`), and generates explainable rationale.
   - Optionally integrates `GEMINI_API_KEY` while preserving a deterministic safety floor so it never depends on external APIs.
2. **Supply Management Agent** (`server/agents/supplyManagementAgent.js`)
   - Queries operational `Warehouse` and `Inventory` collections.
   - Scores candidate hubs by stock completeness, Haversine distance, and safety buffer above `minThreshold`.
   - Fails transparently with exact item shortfalls if stock is insufficient; never deducts negative inventory.
3. **Route Intelligence Agent** (`server/agents/routeIntelligenceAgent.js`)
   - Evaluates candidate Bengaluru corridors under simulated `CLEAR`, `MODERATE`, and `BLOCKED` road states.
   - Disqualifies `BLOCKED` routes, calculates distance and simulated ETA, and attaches an explicit simulated-data safety disclaimer.
4. **Dispatch Agent** (`server/agents/dispatchAgent.js`)
   - Matches total payload units against `Mini Truck`, `Delivery Van`, and `Emergency Vehicle` capacities.
   - Claims vehicles atomically via `Vehicle.findOneAndUpdate({ _id, isAvailable: true, assignmentStatus: 'AVAILABLE' }, ...)` to prevent duplicate assignments.
5. **Coordination Agent** (`server/agents/coordinationAgent.js`)
   - Acquires an atomic `ANALYZING` lock with stale-lock expiry (`ANALYSIS_LOCK_TIMEOUT_MS`, default `60000 ms`) and startup orphaned-lock recovery (`recoverStaleAnalyzingEmergencies`) plus crash-idempotency `ReliefOrder` checks.
   - Executes Agents 1–4, deducts inventory atomically (`quantity: { $gte: required }`), records `InventoryTransaction` entries, creates `ReliefOrder`, logs all 5 `AgentExecution` records, emits room-scoped Socket.IO events, and performs compensating rollbacks (`$inc` + vehicle release) if any step fails.

---

## Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Lucide React, Recharts, Leaflet (OpenStreetMap/CARTO), Socket.IO Client, Axios
- **Backend:** Node.js, Express.js, Mongoose, Socket.IO, JWT (`jsonwebtoken`), `bcryptjs`, `express-validator`, Helmet, Morgan, zero-dependency rate limiting & NoSQL operator sanitization
- **Database:** Azure Cosmos DB for MongoDB API (target cloud DB) with `mongodb-memory-server` fallback for local development & testing

---

## Features & User Roles

### 1. Citizen (`CITIZEN`)
- Registration, JWT login, profile/password management (`/profile`), and resilient offline session preservation on page refresh when the backend is temporarily unreachable.
- Emergency reporting with category selection, GPS detection / interactive map coordinate pin, simulated Bengaluru zones, affected count, and supply quantities.
- **PWA & Offline-First Emergency Drafting:** Installable Progressive Web App (`manifest.webmanifest`, service worker `/sw.js`, `offline.html` fallback), `ONLINE` / `OFFLINE` / `SYNCING` / `SYNC REQUIRED` status indicator combining `navigator.onLine` + `GET /api/health` checks, per-user isolated IndexedDB draft queue (`DRAFT`, `PENDING_SYNC`, `SYNCING`, `SUBMITTED`, `SYNC_FAILED`), edit/delete/manual retry, life-safety `112` warning banner, and explicit confirmation modal before transmitting queued reports.
- Searchable & filterable emergency request history, AI triage visibility, live delivery map/progress tracking, and notifications.

### 2. Administrator (`ADMIN`)
- Command Centre (`/admin`) with live DB KPIs (Total, Active, Critical, Resolved, Warehouses, Active Dispatches, Vehicles Ready, Available Supplies), interactive Leaflet map with layer toggles (`Emergencies`, `Warehouses`, `Vehicles`, `Routes`), priority emergency queue, 5-agent status monitor, low-stock warnings, and recent activity.
- One-click **`INITIATE AI RESPONSE`**, Emergency Management, Warehouse Management, Cross-Warehouse Inventory Management (with safe item removal & transaction audit trail), Vehicle Management, AI Agent Swarm & Simulated Road Condition toggles, Delivery Management (including Failed Delivery handling), Recharts Analytics, and User/Role Management (`/admin/users`).

### 3. Warehouse Manager (`WAREHOUSE_MANAGER`)
- Scoped Warehouse Dashboard (`/warehouse`) showing assigned hub stock, low-stock alerts, pending dispatches, and incoming/outgoing stock activity.
- Inventory Updates (`/warehouse/inventory`) with add/set/quick-adjust (`-10`/`+50`)/safe delete restricted strictly to their assigned warehouse.
- Supply Requests (`/warehouse/requests`) to confirm stock readiness and advance dispatch status (`ALLOCATED -> DISPATCHED -> IN_TRANSIT -> DELIVERED`).

---

## Database Design (9 Mongoose Collections)

1. `User` — account credentials (`bcryptjs` hashed), role, locality, optional `assignedWarehouse`, `active` flag, indexed `email`, `role`, `createdAt`.
2. `Warehouse` — Bengaluru relief hubs, coordinates, status (`OPERATIONAL`, `LIMITED`, `CLOSED`), `manager` ref.
3. `Inventory` — warehouse stock per `SUPPLY_ITEMS`, unique `{ warehouse, itemName }`, indexed `itemName`, `minThreshold`, `min: 0`.
4. `InventoryTransaction` — audit trail (`RESTOCK`, `ADJUSTMENT`, `ALLOCATION`, `ROLLBACK`, `REMOVAL`), indexed `createdAt` & `{ warehouse, createdAt }`.
5. `Vehicle` — fleet unit ID, type, `capacityUnits`, location, `isAvailable`, `assignmentStatus`, `assignedEmergency` ref.
6. `Emergency` — citizen report, coordinates, supplies, `status`, `analyzingStartedAt` lock timestamp, `aiAnalysis`, indexed `createdAt`.
7. `ReliefOrder` — allocated warehouse, vehicle, route summary, supplies, ETA, status timeline, indexed `createdAt`.
8. `AgentExecution` — structured 5-agent execution logs (`workflowRunId`, `stepOrder`, `executionTimeMs`, `inputSummary`, `decision`, `status`), indexed `{ createdAt: -1, stepOrder: 1 }`.
9. `Notification` — role/recipient-targeted alerts with `readBy` tracking, indexed `createdAt`.

---

## Installation Instructions

### 1. Backend Setup (`server/`)
```bash
cd server
npm install
cp .env.example .env
```
- For local development without an external database, keep `USE_IN_MEMORY_DB=true` (`NODE_ENV=development`). On startup against an empty database, `seedDatabaseIfEmpty()` populates the Bengaluru dataset once.
- For Azure Cosmos DB for MongoDB API, set `USE_IN_MEMORY_DB=false` and set `MONGODB_URI` in `server/.env`.

Optional manual seed reset:
```bash
npm run seed
```

Start backend (`0.0.0.0:5000`):
```bash
npm run dev
```

### 2. Frontend Setup (`client/`)
```bash
cd client
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api` and `/socket.io` to `http://localhost:5000` during development.

---

## Environment Variable Examples

### `server/.env.example`
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=
JWT_SECRET=replace_with_a_strong_random_secret_at_least_32_chars
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
ALLOW_VERCEL_PREVIEWS=false
GEMINI_API_KEY=
USE_IN_MEMORY_DB=true
```

### `client/.env.example`
```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```

---

## API Documentation

- **Health:** `GET /api/health`
- **Auth & Profile:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PATCH /api/auth/me`, `GET /api/auth/users` (Admin), `PATCH /api/auth/users/:id` (Admin)
- **Emergencies:** `POST /api/emergencies` (supports `coordinates`, `latitude`, `longitude`, `locationSource`, `locationAccuracy`, and user-scoped `idempotencyKey` / `Idempotency-Key` deduplication), `GET /api/emergencies`, `GET /api/emergencies/:id`, `PATCH /api/emergencies/:id/status` (Admin)
- **Warehouses:** `POST /api/warehouses` (Admin), `GET /api/warehouses`, `GET /api/warehouses/nearby?lat=...&lng=...`, `PATCH /api/warehouses/:id` (Admin, including coordinate updates)
- **Inventory & Transactions:** `GET /api/inventory`, `GET /api/inventory/transactions` (Admin/Warehouse Mgr), `POST /api/inventory` (Admin/Warehouse Mgr), `PATCH /api/inventory/:id` (Admin/Warehouse Mgr), `DELETE /api/inventory/:id` (Admin/Warehouse Mgr)
- **Vehicles:** `POST /api/vehicles` (Admin), `GET /api/vehicles`, `PATCH /api/vehicles/:id` (Admin)
- **AI Agents:** `POST /api/agents/coordinate/:emergencyId` (Admin), `GET /api/agents/logs` (Admin/Warehouse Mgr), `GET /api/agents/status` (Admin), `GET /api/agents/road-conditions`, `PATCH /api/agents/road-conditions` (Admin)
- **Deliveries:** `GET /api/deliveries`, `GET /api/deliveries/:id`, `PATCH /api/deliveries/:id/status` (Admin/Warehouse Mgr)
- **Analytics & Notifications:** `GET /api/analytics/dashboard` (Admin), `GET /api/notifications`, `PATCH /api/notifications/:id/read`

---

## Testing Instructions

Run the complete backend integration, concurrency, idempotency, security, and Socket.IO test suite:
```bash
cd server
npm test
```

Run the frontend unit tests (geospatial utilities, PWA manifest/SW checks, network state derivation, and IndexedDB offline sync):
```bash
cd client
npm test
```

Run the isolated Playwright Chromium end-to-end browser suite (Citizen, Admin, Warehouse, real offline PWA sync/recovery, RBAC security, and responsive viewports):
```bash
cd client
npm run test:e2e
```

Build the frontend production bundle:
```bash
cd client
npm run build
```

---

## Demo Workflow

### Demo Accounts (Seeded by `server/scripts/seed.js`)
| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin (Command Centre)** | `admin@resqnet.ai` | `Admin@123` |
| **Citizen** | `citizen@resqnet.ai` | `Citizen@123` |
| **Warehouse Manager (Electronic City)** | `warehouse@resqnet.ai` | `Warehouse@123` |
| **Warehouse Manager (Whitefield)** | `whitefield.mgr@resqnet.ai` | `Warehouse@123` |

### Demonstration Steps
1. **Citizen Submission:** Sign in as `citizen@resqnet.ai` → open **Report Emergency** → click **`Fill Electronic City Flood Demo`** and submit (or use the seeded `Electronic City Phase 1 Flash Flood` report).
2. **AI Swarm Coordination:** Sign in as `admin@resqnet.ai` → **Emergency Command Centre** → click **`INITIATE AI RESPONSE`** → review all 5 agent execution logs (Detection → Supply → Route → Dispatch → Coordination).
3. **Warehouse Fulfillment & Tracking:** Sign in as `warehouse@resqnet.ai` → **Supply Requests** → click **`Confirm Stock & Dispatch`** → advance through **`Mark In Transit`** → **`Confirm Delivered`** (vehicle automatically returns to `AVAILABLE`). Track progress as Citizen under **Track Delivery**.
4. **Insufficient Inventory Failure Demo:** As Citizen, click **`Simulate Stock Shortfall`** (5,000 Medical Kits) and submit → as Admin, click **`INITIATE AI RESPONSE`** to demonstrate Supply Management Agent failing safely (`FAILED`) with zero negative inventory or vehicle leakage.

---

## Limitations & Future Improvements

### Known Limitations
- **Simulated Operational Data:** Seeded emergency coordinates, Bengaluru road conditions, and delivery ETAs are simulated for hackathon demonstration; real device GPS is used only when explicitly requested by the user.
- **Process-Local Road State:** Simulated corridor toggles (`PATCH /api/agents/road-conditions`) live in backend process memory and reset on server restart.
- **Offline Transmission Guarantee:** Offline reports saved in IndexedDB remain strictly on the user's device until connectivity is restored and the user confirms synchronization. Unsynchronized reports do **not** notify emergency administrators or dispatchers; in life-threatening emergencies, citizens are warned to contact `112` directly.
- **Service Worker Scope:** `/sw.js` caches only the static app shell (`manifest.webmanifest`, icons, JS/CSS bundles, and `offline.html`) and intentionally bypasses `/api/*`, `/socket.io/*`, and any requests carrying `Authorization` headers. Live server dashboards require network connectivity.
- **Unverified Live Azure Cosmos DB Execution:** Code, single-field sparse unique indexes, `retryWrites: false`, and query patterns are prepared for Azure Cosmos DB for MongoDB API, but live Azure connectivity has not yet been tested without provisioned credentials.

### Future Improvements
- Persist simulated/external road corridor conditions in MongoDB/Redis and integrate authorized civic weather/traffic webhooks.
- Add multi-warehouse split-shipment fulfillment when no single warehouse holds 100% of a large relief request.
- Add automated end-to-end Playwright browser tests alongside backend integration tests.
