# RESQNET AI
### Autonomous Emergency Response & Supply Chain Logistics Swarm

> **"When Disaster Strikes, Intelligence Responds."**

---

## Project Overview

RESQNET AI is a full-stack MERN disaster response and relief supply chain coordination platform powered by **five collaborating specialised software agents**. It connects **Citizens**, **Emergency Command Administrators**, and **Warehouse Managers** inside a real-time dark-ops command interface built for urban disaster scenarios such as flash flooding in Bengaluru.

> **Simulation Notice:** This hackathon MVP uses simulated Bengaluru disaster scenarios, simulated GPS coordinates, simulated road conditions (`CLEAR`, `MODERATE`, `BLOCKED`), and simulated vehicle telemetry. It does not claim live government feeds or live traffic safety guarantees.

---

## Problem Statement

During urban emergencies such as flash floods, relief coordination often breaks down across disconnected channels:
- Citizens submit unstructured distress requests without standardized supply quantities or triage priority.
- Command teams lack real-time visibility into which nearby warehouses actually hold required supplies.
- Dispatchers risk double-booking vehicles or sending oversized payloads onto congested or flooded corridors.
- Warehouse managers and citizens lack synchronized status updates from allocation through final delivery.

---

## Proposed Solution

RESQNET AI replaces manual coordination bottlenecks with a deterministic, explainable **five-agent logistics swarm** backed by MongoDB persistence, strict role-based access control (RBAC), and Socket.IO live streaming:
1. Citizens submit structured emergency requests with affected population and required supplies.
2. Admins trigger **`INITIATE AI RESPONSE`**, executing five sequential agents that triage severity, reserve stock without over-allocation, score simulated Bengaluru corridors, atomically claim an available vehicle, and emit live updates.
3. Warehouse Managers verify stock readiness and advance dispatch status (`DISPATCHED -> IN_TRANSIT -> DELIVERED`), automatically releasing vehicles upon completion.

---

## System Architecture

```text
+-------------------+       HTTPS / JWT + Socket.IO       +-------------------------------+
|  React + Vite UI  | <---------------------------------> |  Express.js + Socket.IO API   |
|  (Vercel Hosting) |                                     |  (Render Web Service)         |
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
[1] Emergency Detection Agent  --> Severity & Priority (CRITICAL/HIGH/MEDIUM/LOW)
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
[5] Coordination Agent         --> Inventory Deduction, ReliefOrder, Audit Logs, Socket.IO
       |
       v
DELIVERY TRACKING --> RELIEF COMPLETED
```

---

## Five-Agent Explanation

1. **Emergency Detection Agent** (`server/agents/emergencyDetectionAgent.js`)
   - Analyses title, description, category, risk keywords (`trapped`, `submerged`, `critical`, etc.), and affected headcount.
   - Assigns deterministic severity & priority (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), handling incomplete payloads safely.
   - Optionally enhances analysis with `GEMINI_API_KEY` while preserving a deterministic safety floor so it never depends on external APIs.
2. **Supply Management Agent** (`server/agents/supplyManagementAgent.js`)
   - Reads operational `Warehouse` and `Inventory` records.
   - Scores candidate hubs by stock completeness, Haversine distance, and safety buffer above `minThreshold`.
   - Fails transparently with exact item shortfalls if stock is insufficient; never deducts negative inventory.
3. **Route Intelligence Agent** (`server/agents/routeIntelligenceAgent.js`)
   - Evaluates candidate Bengaluru corridors under simulated `CLEAR`, `MODERATE`, and `BLOCKED` road states.
   - Disqualifies `BLOCKED` routes, calculates distance and ETA, and attaches an explicit simulated-data safety disclaimer.
4. **Dispatch Agent** (`server/agents/dispatchAgent.js`)
   - Matches total payload units against `Mini Truck`, `Delivery Van`, and `Emergency Vehicle` capacities.
   - Claims vehicles atomically via `Vehicle.findOneAndUpdate({ _id, isAvailable: true, assignmentStatus: 'AVAILABLE' }, ...)` to prevent duplicate assignments.
5. **Coordination Agent** (`server/agents/coordinationAgent.js`)
   - Acquires an atomic `ANALYZING` lock on the `Emergency` record to prevent concurrent double-coordination.
   - Executes Agents 1–4, deducts inventory atomically (`quantity: { $gte: required }`), creates `ReliefOrder`, logs all 5 `AgentExecution` records, creates role notifications, emits Socket.IO updates, and rolls back mutations if any step fails.

---

## Technology Stack

- **Frontend (Vercel):** React 18, Vite, Tailwind CSS, React Router, Lucide React, Recharts, Leaflet (OpenStreetMap/CARTO), Socket.IO Client, Axios
- **Backend (Render):** Node.js, Express.js, Mongoose, Socket.IO, JWT (`jsonwebtoken`), `bcryptjs`, `express-validator`, Helmet, Morgan
- **Database (Azure / Local):** Azure Cosmos DB for MongoDB API (RU or vCore) with `mongodb-memory-server` fallback for local development & testing

---

## Installation Instructions

### 1. Backend Setup (`server/`)
```bash
cd server
npm install
cp .env.example .env
```
- For zero-config local simulation, keep `USE_IN_MEMORY_DB=true` (`NODE_ENV=development`). On startup against an empty database, `seedDatabaseIfEmpty()` populates the Bengaluru dataset once without duplicating records on restart.
- For remote Azure Cosmos DB, set `USE_IN_MEMORY_DB=false` and set `MONGODB_URI` in `server/.env`.

Run manual database seed (optional when using an empty DB):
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
Open `http://localhost:5173`. Vite proxies `/api` and `/socket.io` to `http://localhost:5000` in development.

---

## Environment Configuration

### Backend (`server/` — Render)
| Variable | Required | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | Yes (prod) | `production` |
| `MONGODB_URI` | Yes (prod) | Azure Cosmos DB for MongoDB API connection string |
| `JWT_SECRET` | Yes (prod) | Strong random secret (`>= 16` chars, `32+` recommended) |
| `CLIENT_URL` | Yes (prod) | Comma-separated allowed frontend origin(s), e.g. `https://resqnet-ai.vercel.app` |
| `PORT` | Auto on Render | Server port (binds `0.0.0.0`, defaults to `5000`) |
| `ALLOW_VERCEL_PREVIEWS` | Optional | `true` to allow `https://*.vercel.app` preview URLs |
| `GEMINI_API_KEY` | Optional | Optional Gemini API key for text enrichment |
| `USE_IN_MEMORY_DB` | Local only | `true` for local in-memory fallback (blocked when `NODE_ENV=production`) |

### Frontend (`client/` — Vercel)
| Variable | Required | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | Yes (prod) | Deployed Render API URL ending with `/api` |
| `VITE_SOCKET_URL` | Optional | Deployed Render base URL (automatically derived from `VITE_API_URL` if omitted) |

---

## Azure Cosmos DB Compatibility & Verification Plan

### Compatibility Measures Implemented
- **RU `retryWrites=false`:** `server/config/db.js` forces `retryWrites: false` unless `MONGODB_RETRY_WRITES=true`.
- **Indexed `.sort()` Paths:** Explicit schema indexes exist for every sorted query (`User.createdAt`, `Inventory.itemName`, `AgentExecution.{createdAt, stepOrder}`, `Emergency.createdAt`, `ReliefOrder.createdAt`, `Notification.createdAt`, `Warehouse.name`, `Vehicle.vehicleId`).
- **Simple Aggregations:** Avoided field-to-field `$cond` expressions in `warehouseController.js` and `analyticsController.js` for Cosmos DB RU compatibility.
- **No Multi-Document Transactions:** Uses single-document atomic `findOneAndUpdate` preconditions (`$gte`, `$in`) plus compensating rollbacks instead of multi-document ACID transactions.

### Live Azure Cosmos DB Test Checklist (Run Once Provisioned)
1. Set `MONGODB_URI` to the Azure Cosmos DB connection string and verify `GET /api/health` returns `200` with `"database": "connected"` and `"dbMode": "azure-cosmos-mongodb"`.
2. Run `npm run seed` once and verify all 8 collections and indexes build cleanly without RU index-path errors.
3. Verify `GET /api/agents/logs` (tests compound sort `{ createdAt: -1, stepOrder: 1 }`) and `GET /api/analytics/dashboard` (tests `$group` pipelines).
4. Verify `POST /api/agents/coordinate/:emergencyId` atomically claims a vehicle, deducts inventory via `findOneAndUpdate`, and blocks duplicate clicks (`409`).
5. *Note on Sharded Collections:* Keep collections unsharded (default up to 20 GB in Cosmos DB RU). If sharding is enabled later, shard keys would need to be added to all `findOneAndUpdate` filters.

---

## API Documentation

- **Health:** `GET /api/health`
- **Authentication:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/auth/users` (Admin), `PATCH /api/auth/users/:id` (Admin)
- **Emergencies:** `POST /api/emergencies`, `GET /api/emergencies`, `GET /api/emergencies/:id`, `PATCH /api/emergencies/:id/status` (Admin)
- **Warehouses:** `POST /api/warehouses` (Admin), `GET /api/warehouses`, `PATCH /api/warehouses/:id` (Admin)
- **Inventory:** `GET /api/inventory`, `POST /api/inventory` (Admin/Warehouse Mgr), `PATCH /api/inventory/:id` (Admin/Warehouse Mgr)
- **Vehicles:** `POST /api/vehicles` (Admin), `GET /api/vehicles`, `PATCH /api/vehicles/:id` (Admin)
- **AI Agents:** `POST /api/agents/coordinate/:emergencyId` (Admin), `GET /api/agents/logs`, `GET /api/agents/status` (Admin), `GET /api/agents/road-conditions`, `PATCH /api/agents/road-conditions` (Admin)
- **Deliveries:** `GET /api/deliveries`, `GET /api/deliveries/:id`, `PATCH /api/deliveries/:id/status` (Admin/Warehouse Mgr)
- **Analytics & Notifications:** `GET /api/analytics/dashboard` (Admin), `GET /api/notifications`, `PATCH /api/notifications/:id/read`

---

## Testing Instructions

Run the backend integration, concurrency, Socket.IO, and production-guard suite:
```bash
cd server
npm test
```

Build the production frontend bundle:
```bash
cd client
npm run build
```

---

## Deployment Architecture

1. **Database (Azure Cosmos DB for MongoDB):** Create RU (4.2+/5.0+/6.0) or vCore resource, enable firewall access for Render, copy `MONGODB_URI` with `/resqnet_ai` and `retrywrites=false`.
2. **Backend (Render):** Connect repo via `render.yaml` (`rootDir: server`, `buildCommand: npm install --omit=dev`, `startCommand: npm start`, `healthCheckPath: /api/health`). Configure `NODE_ENV`, `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_URL`.
3. **Frontend (Vercel):** Import repo (`rootDir: client`, Vite preset, `client/vercel.json` SPA rewrites). Set `VITE_API_URL` (and optionally `VITE_SOCKET_URL`).

---

## Hackathon Demonstration Steps

### Demo Credentials (Seeded for Public Hackathon Evaluation)
| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin (Command Centre)** | `admin@resqnet.ai` | `Admin@123` |
| **Citizen** | `citizen@resqnet.ai` | `Citizen@123` |
| **Warehouse Manager (Electronic City)** | `warehouse@resqnet.ai` | `Warehouse@123` |
| **Warehouse Manager (Whitefield)** | `whitefield.mgr@resqnet.ai` | `Warehouse@123` |

### Live Judge Walkthrough
1. **Landing & Citizen Report:** Open `/` -> sign in as **Citizen** (`citizen@resqnet.ai`) -> open **Report Emergency** -> click **`Fill Electronic City Flood Demo`** and submit (or use the pre-seeded `Electronic City Phase 1 Flash Flood` request).
2. **Command Centre & 5-Agent Swarm:** Sign in as **Admin** (`admin@resqnet.ai`) -> inspect the Bengaluru Map, 6 KPIs, and 5-Agent status panel -> click **`INITIATE AI RESPONSE`** on the Electronic City Flood request -> show the 5-agent Execution Trace modal (Detection -> Supply -> Route -> Dispatch -> Coordination).
3. **Warehouse Dispatch & Delivery Lifecycle:** Sign in as **Warehouse Manager** (`warehouse@resqnet.ai`) -> open **Supply Requests** -> click **`Confirm Stock & Dispatch`** -> advance to **`Mark In Transit`** -> **`Confirm Delivered`** (vehicle automatically returns to `AVAILABLE`).
4. **Failure & Safety Handling:** As **Citizen**, click **`Simulate Stock Shortfall`** (5,000 Medical Kits) and submit -> as **Admin**, click **`INITIATE AI RESPONSE`** to show the Supply Management Agent halting safely (`FAILED`) without deducting inventory; or toggle a corridor to `BLOCKED` under **AI Agent Swarm** to demonstrate Route Intelligence adaptation.

---

## Known Limitations

- **Simulated Telemetry:** All disaster alerts, Bengaluru coordinates, road states, and vehicle GPS positions are simulated.
- **Process-Local Road State:** Simulated corridor overrides (`PATCH /api/agents/road-conditions`) are stored in backend memory and reset on server restart.
- **Render Cold Starts:** Free-tier Render instances sleep after inactivity (~30–50s initial wake latency).
- **Live Cosmos DB Verification:** Audited and refactored for Azure Cosmos DB MongoDB API compatibility, tested locally on MongoDB Memory Server; live Cosmos DB execution awaits provisioned connection credentials.
