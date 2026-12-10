# RESQNET AI
### Autonomous Emergency Response & Supply Chain Logistics Swarm

> **"When Disaster Strikes, Intelligence Responds."**

RESQNET AI is a full-stack emergency response and disaster relief logistics platform powered by **five collaborating specialised software agents**. It connects Citizens, Emergency Administrators, and Warehouse Managers in a unified dark-ops command interface.

> **Simulation Notice:** This hackathon MVP uses simulated Bengaluru disaster scenarios, simulated GPS coordinates, simulated road conditions (`CLEAR`, `MODERATE`, `BLOCKED`), and simulated vehicle telemetry. It does not represent live government or traffic feeds.

---

## Multi-Agent AI Architecture

Each emergency coordination request (`POST /api/agents/coordinate/:emergencyId`) executes five independent, deterministic, and explainable agent modules sequentially and records an `AgentExecution` audit trail in MongoDB:

1. **Emergency Detection Agent** (`server/agents/emergencyDetectionAgent.js`)
   - Analyses incoming emergency title, description, category, affected population, and risk keywords.
   - Assigns severity & priority (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`).
   - Optionally integrates `GEMINI_API_KEY` for NLP enrichment with an automatic deterministic safety floor and zero external API dependency.
2. **Supply Management Agent** (`server/agents/supplyManagementAgent.js`)
   - Queries operational `Warehouse` and `Inventory` collections.
   - Scores candidate hubs by stock completeness, Haversine distance to the disaster zone, and safety thresholds (`minThreshold`).
   - Rejects allocation cleanly if stock is insufficient (never over-allocates or deducts negative inventory).
3. **Route Intelligence Agent** (`server/agents/routeIntelligenceAgent.js`)
   - Evaluates candidate Bengaluru corridors under simulated road states (`CLEAR`, `MODERATE`, `BLOCKED`).
   - Disqualifies `BLOCKED` corridors, calculates distance, route score, and ETA in minutes, and attaches an explicit road-safety simulation disclaimer.
4. **Dispatch Agent** (`server/agents/dispatchAgent.js`)
   - Checks fleet availability and payload capacity (`Mini Truck`, `Delivery Van`, `Emergency Vehicle`).
   - Uses atomic MongoDB updates (`findOneAndUpdate`) to prevent duplicate vehicle assignments under concurrent dispatch requests.
5. **Coordination Agent** (`server/agents/coordinationAgent.js`)
   - Orchestrates Agents 1–4 across the lifecycle:
     `EMERGENCY RECEIVED -> EMERGENCY DETECTION -> SUPPLY ANALYSIS -> ROUTE ANALYSIS -> VEHICLE DISPATCH -> DELIVERY TRACKING`
   - Atomically deducts inventory, creates `ReliefOrder`, emits Socket.IO real-time updates, dispatches role-targeted notifications, and rolls back mutations if any step fails.

---

## Technology Stack

- **Frontend (Vercel):** React 18, Vite, Tailwind CSS, React Router, Lucide React, Recharts, Leaflet (OpenStreetMap/CARTO), Socket.IO Client, Axios
- **Backend (Render):** Node.js, Express.js, Mongoose, Socket.IO, JWT, bcryptjs, express-validator, Helmet
- **Database (Azure):** Azure Cosmos DB for MongoDB API (RU or vCore) with local `mongodb-memory-server` fallback for development/testing

---

## Project Structure

```text
resqnet-ai/
├── client/                 # React + Vite frontend (19 role-based pages)
│   ├── src/
│   │   ├── api/            # Axios client (uses VITE_API_URL)
│   │   ├── components/     # Map, Layout, Badges, ProtectedRoute, Agent Modal
│   │   ├── context/        # Auth, Socket.IO, Toast contexts
│   │   └── pages/          # Public, Citizen, Admin, Warehouse Manager views
│   ├── vercel.json         # SPA rewrite rules for Vercel
│   └── .env.example
├── server/                 # Node + Express + Mongoose backend
│   ├── agents/             # 5 specialised AI agent modules
│   ├── config/             # DB connection (Cosmos/Mongo) & CORS validator
│   ├── controllers/        # Route handlers
│   ├── middleware/         # JWT auth, RBAC, validation & error handler
│   ├── models/             # 8 Mongoose schemas with Cosmos-indexed sort keys
│   ├── routes/             # REST API endpoints
│   ├── scripts/seed.js     # Bengaluru disaster simulation seed script
│   ├── tests/api.test.js   # Integration, concurrency & Socket.IO tests
│   └── .env.example
├── render.yaml             # Render backend deployment blueprint
└── README.md
```

---

## Local Development Setup

### 1. Backend Setup
```bash
cd server
npm install
cp .env.example .env
```
- For zero-config local simulation without a remote database, keep `USE_IN_MEMORY_DB=true` in `server/.env` (`NODE_ENV=development`). The server starts an in-memory MongoDB instance and auto-seeds the Bengaluru demo dataset.
- To connect locally to Azure Cosmos DB for MongoDB API, set `USE_IN_MEMORY_DB=false` and configure `MONGODB_URI` in `server/.env`.

Seed a fresh remote database manually:
```bash
npm run seed
```

Start the backend (`0.0.0.0:5000`):
```bash
npm run dev
```

### 2. Frontend Setup
```bash
cd client
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:5173`. In Vite development mode, `/api` and `/socket.io` proxy automatically to `http://localhost:5000`.

### 3. Run Automated Tests
```bash
cd server
npm test
```

---

## Azure Cosmos DB for MongoDB API Configuration

1. In the **Azure Portal**, create an **Azure Cosmos DB for MongoDB** resource (either **vCore** or **Request Units (RU)** using MongoDB server version **4.2+** / **5.0+** / **6.0**).
2. Copy the **Primary Connection String** from **Settings → Connection String**.
   - For **RU accounts**, ensure `retrywrites=false` is present in the URI (the backend also sets `retryWrites: false` in Mongoose options unless `MONGODB_RETRY_WRITES=true`).
   - Specify your database name in the path (e.g., `/resqnet_ai`):
     ```text
     mongodb://<account>:<primary_key>@<account>.mongo.cosmos.azure.com:10255/resqnet_ai?ssl=true&replicaSet=globaldb&retrywrites=false&maxIdleTimeMS=120000&appName=@<account>@
     ```
3. Under **Networking / Firewall**, allow access from Azure services and your Render backend outbound IPs (or public network access during hackathon evaluation).
4. **Compatibility notes handled in code:**
   - Explicit schema indexes exist for all `.sort()` queries (`User.createdAt`, `Inventory.itemName`, `AgentExecution.{createdAt, stepOrder}`, `Emergency.createdAt`, `ReliefOrder.createdAt`, `Notification.createdAt`).
   - Aggregation pipelines avoid field-to-field `$cond` comparisons that can fail on older Cosmos DB MongoDB RU versions.
   - `NODE_ENV=production` rejects `USE_IN_MEMORY_DB=true` and fails fast if `MONGODB_URI` is missing or uses placeholders.

---

## Render Deployment Instructions (Backend)

1. Push the `main` branch to GitHub.
2. In **Render Dashboard**, click **New → Web Service** (or **Blueprint** using `render.yaml`).
3. Configure:
   - **Root Directory:** `server`
   - **Build Command:** `npm install --omit=dev`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
4. Set Render **Environment Variables**:
   - `NODE_ENV` = `production`
   - `MONGODB_URI` = `<Azure Cosmos DB MongoDB connection string>`
   - `JWT_SECRET` = `<strong random secret >= 32 chars>`
   - `CLIENT_URL` = `https://<your-vercel-app>.vercel.app` (comma-separated if multiple origins)
   - `ALLOW_VERCEL_PREVIEWS` = `false` (set `true` only if testing Vercel preview URLs)
   - `GEMINI_API_KEY` = `<optional>`
5. Deploy and verify `GET https://<your-render-service>.onrender.com/api/health` returns HTTP `200` with `"database": "connected"`.
6. Note: On startup against an empty database, `seedDatabaseIfEmpty()` automatically populates the Bengaluru demo dataset once; you can also run `npm run seed` in the Render Shell to reset demo data.

---

## Vercel Deployment Instructions (Frontend)

1. In **Vercel Dashboard**, click **Add New → Project** and import your GitHub repository.
2. Configure:
   - **Root Directory:** `client`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Set Vercel **Environment Variables**:
   - `VITE_API_URL` = `https://<your-render-service>.onrender.com/api`
   - `VITE_SOCKET_URL` = `https://<your-render-service>.onrender.com` (optional; derived from `VITE_API_URL` if omitted)
4. Deploy. `client/vercel.json` handles React Router client-side SPA rewrites (`/(.*) -> /index.html`).
5. Copy the deployed Vercel URL into Render's `CLIENT_URL` environment variable so CORS and Socket.IO allow your production frontend.

---

## Required Environment Variables Summary

### Backend (`server/` on Render)
| Variable | Required | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | Yes (prod) | Set to `production` |
| `MONGODB_URI` | Yes (prod) | Azure Cosmos DB for MongoDB API connection string |
| `JWT_SECRET` | Yes (prod) | Strong JWT signing secret (`>= 16` chars, `32+` recommended) |
| `CLIENT_URL` | Yes (prod) | Allowed Vercel frontend origin(s), comma-separated |
| `PORT` | Auto on Render | Server listen port (binds `0.0.0.0`, defaults to `5000`) |
| `ALLOW_VERCEL_PREVIEWS` | Optional | `true` to allow `https://*.vercel.app` preview origins |
| `GEMINI_API_KEY` | Optional | Enables optional Gemini enrichment in Emergency Detection Agent |
| `USE_IN_MEMORY_DB` | Local only | `true` for local in-memory MongoDB fallback (blocked in production) |

### Frontend (`client/` on Vercel)
| Variable | Required | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | Yes (prod) | Deployed Render API URL ending with `/api` |
| `VITE_SOCKET_URL` | Optional | Deployed Render base URL (defaults to `VITE_API_URL` without `/api`) |

---

## Hackathon Demo Accounts

Seeded by `server/scripts/seed.js` for public hackathon evaluation:

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin (Command Centre)** | `admin@resqnet.ai` | `Admin@123` |
| **Citizen** | `citizen@resqnet.ai` | `Citizen@123` |
| **Warehouse Manager (Electronic City)** | `warehouse@resqnet.ai` | `Warehouse@123` |
| **Warehouse Manager (Whitefield)** | `whitefield.mgr@resqnet.ai` | `Warehouse@123` |

---

## Known Limitations

- **Simulated Telemetry:** All disaster reports, Bengaluru coordinates, road conditions (`CLEAR`/`MODERATE`/`BLOCKED`), and fleet GPS positions are simulated.
- **In-Memory Road Condition State:** Simulated corridor toggles (`PATCH /api/agents/road-conditions`) live in backend process memory and reset to defaults on server restart.
- **Render Free Tier:** Render free web services spin down after inactivity; initial cold-start requests and WebSocket reconnects may take ~30–50 seconds.
- **Cosmos DB Live Verification:** Mongoose schemas, indexes, and queries have been audited and refactored for Azure Cosmos DB MongoDB API compatibility, and tested against local MongoDB Memory Server; live connection verification occurs once `MONGODB_URI` is supplied on Render.
