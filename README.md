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
   - Scores candidate hubs by stock completeness, Haversine distance to the disaster zone, and safety buffer above `minThreshold`.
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
   - Commits inventory deductions, creates `ReliefOrder`, emits Socket.IO real-time updates, dispatches role-targeted notifications, and rolls back mutations if any step fails.

---

## Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Lucide React, Recharts, Leaflet (OpenStreetMap/CARTO), Socket.IO Client, Axios
- **Backend:** Node.js, Express.js, Mongoose, Socket.IO, JWT, bcryptjs, express-validator, Helmet
- **Database:** MongoDB Atlas (with automatic `mongodb-memory-server` fallback for local zero-config simulation)

---

## Project Structure

```text
resqnet-ai/
├── client/                 # React + Vite frontend (19 role-based pages)
│   ├── src/
│   │   ├── api/            # Axios client
│   │   ├── components/     # Map, Layout, Badges, ProtectedRoute, Agent Modal
│   │   ├── context/        # Auth, Socket.IO, Toast contexts
│   │   └── pages/          # Public, Citizen, Admin, Warehouse Manager views
│   ├── vercel.json         # SPA rewrite rules for Vercel
│   └── .env.example
├── server/                 # Node + Express + Mongoose backend
│   ├── agents/             # 5 specialised AI agent modules
│   ├── config/             # DB connection & constants
│   ├── controllers/        # Route handlers
│   ├── middleware/         # JWT auth, RBAC, validation & error handler
│   ├── models/             # 8 Mongoose schemas
│   ├── routes/             # REST API endpoints
│   ├── scripts/seed.js     # Bengaluru disaster simulation seed script
│   ├── tests/api.test.js   # Integration tests (12 core scenarios)
│   └── .env.example
├── render.yaml             # Render backend deployment blueprint
└── README.md
```

---

## Local Installation & Running

### 1. Backend Setup
```bash
cd server
npm install
cp .env.example .env
```
- If you have a **MongoDB Atlas** connection string, set `MONGODB_URI` in `server/.env`.
- If you want to run locally without Atlas credentials, set `USE_IN_MEMORY_DB=true` in `server/.env` (the server starts an in-memory MongoDB instance and auto-seeds the Bengaluru demo dataset).

Seed MongoDB manually (when using Atlas):
```bash
npm run seed
```

Start the backend:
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
Open `http://localhost:5173`.

### 3. Run Automated Tests
```bash
cd server
npm test
```

---

## Hackathon Demo Credentials

Created intentionally by `server/scripts/seed.js` for public hackathon evaluation:

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin (Command Centre)** | `admin@resqnet.ai` | `Admin@123` |
| **Citizen** | `citizen@resqnet.ai` | `Citizen@123` |
| **Warehouse Manager (Electronic City)** | `warehouse@resqnet.ai` | `Warehouse@123` |
| **Warehouse Manager (Whitefield)** | `whitefield.mgr@resqnet.ai` | `Warehouse@123` |

### Primary Demo Walkthrough (Electronic City Flood)
1. Sign in as **Citizen** (`citizen@resqnet.ai`) or use the seeded Electronic City Phase 1 Flash Flood emergency (`PENDING`).
2. Sign in as **Admin** (`admin@resqnet.ai`) -> open **Emergency Command Centre**.
3. Click **`INITIATE AI RESPONSE`** on the Electronic City Flood request.
4. Inspect the live 5-Agent Execution Trace modal showing Emergency Detection, Supply Selection, Route Scoring, Vehicle Dispatch, and Relief Order allocation.
5. Sign in as **Warehouse Manager** (`warehouse@resqnet.ai`) -> **Supply Requests** -> confirm stock & progress status (`DISPATCHED -> IN_TRANSIT -> DELIVERED`).

---

## REST API Documentation

- **Health:** `GET /api/health`
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- **Emergencies:** `POST /api/emergencies`, `GET /api/emergencies`, `GET /api/emergencies/:id`, `PATCH /api/emergencies/:id/status`
- **Warehouses:** `POST /api/warehouses`, `GET /api/warehouses`, `PATCH /api/warehouses/:id`
- **Inventory:** `GET /api/inventory`, `POST /api/inventory`, `PATCH /api/inventory/:id`
- **Vehicles:** `POST /api/vehicles`, `GET /api/vehicles`, `PATCH /api/vehicles/:id`
- **AI Agents:** `POST /api/agents/coordinate/:emergencyId`, `GET /api/agents/logs`, `GET /api/agents/status`, `GET /api/agents/road-conditions`, `PATCH /api/agents/road-conditions`
- **Deliveries:** `GET /api/deliveries`, `GET /api/deliveries/:id`, `PATCH /api/deliveries/:id/status`
- **Analytics & Notifications:** `GET /api/analytics/dashboard`, `GET /api/notifications`, `PATCH /api/notifications/:id/read`

---

## Deployment Guide

### Backend (Render)
1. Push repository to GitHub.
2. Create a new Web Service on Render connected to the repo (or use `render.yaml`), with root directory `server`, build command `npm install`, start command `npm start`, health check `/api/health`.
3. Set environment variables: `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL` (your Vercel URL), `NODE_ENV=production`.
4. Run `npm run seed` once against Atlas (or via Render Shell).

### Frontend (Vercel)
1. Import the repository on Vercel with root directory `client` and framework preset **Vite**.
2. Set environment variables:
   - `VITE_API_URL=https://<your-render-service>.onrender.com/api`
   - `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`
3. Deploy — `client/vercel.json` handles React Router SPA rewrites automatically.
