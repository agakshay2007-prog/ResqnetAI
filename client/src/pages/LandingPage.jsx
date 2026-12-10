import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldAlert,
  Bot,
  Package,
  Route,
  Truck,
  Network,
  ArrowRight,
  MapPin,
  CheckCircle2,
  Radio
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { HOME_BY_ROLE } from '../components/ProtectedRoute';

const AGENTS = [
  {
    step: '01',
    name: 'Emergency Detection Agent',
    icon: ShieldAlert,
    color: 'text-orange-400',
    desc: 'Analyses incoming citizen requests, evaluates flood/fire/medical risk factors, and assigns deterministic priority levels.'
  },
  {
    step: '02',
    name: 'Supply Management Agent',
    icon: Package,
    color: 'text-blue-400',
    desc: 'Scans live warehouse inventory across Bengaluru hubs, prevents over-allocation, and selects the nearest stocked hub.'
  },
  {
    step: '03',
    name: 'Route Intelligence Agent',
    icon: Route,
    color: 'text-cyan-400',
    desc: 'Scores Bengaluru corridors under simulated CLEAR, MODERATE, and BLOCKED conditions to compute safe ETAs.'
  },
  {
    step: '04',
    name: 'Dispatch Agent',
    icon: Truck,
    color: 'text-emerald-400',
    desc: 'Matches payload volume against fleet capacities and atomically assigns vehicles without duplicate bookings.'
  },
  {
    step: '05',
    name: 'Coordination Agent',
    icon: Network,
    color: 'text-indigo-400',
    desc: 'Orchestrates the end-to-end swarm workflow, enforces failure rollbacks, and records full audit execution logs.'
  }
];

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800/80 bg-[#070B14]/90 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <span className="font-bold text-white tracking-tight text-lg">RESQNET AI</span>
              <span className="hidden sm:inline-block ml-2.5 text-[11px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
                SIMULATED BENGALURU SWARM
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to={HOME_BY_ROLE[user.role] || '/citizen'}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
              >
                Open Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white border border-slate-700 hover:border-slate-600 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
                >
                  Citizen Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 pb-16">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/10 border border-orange-500/30 text-orange-300 text-xs font-medium">
              <Radio className="w-3.5 h-3.5" />
              Hackathon Simulation: Electronic City Flood Relief Operations
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
              When Disaster Strikes,{' '}
              <span className="text-cyan-400">Intelligence Responds.</span>
            </h1>

            <p className="text-slate-300 text-base sm:text-lg leading-relaxed max-w-2xl">
              RESQNET AI is an Autonomous Emergency Response &amp; Supply Chain Logistics Swarm. Five
              specialised software agents collaborate in real time to triage citizen distress reports,
              verify Bengaluru warehouse inventory, score safe relief routes, and dispatch vehicles.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to={user ? HOME_BY_ROLE[user.role] : '/login'}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-colors"
              >
                Launch Operations Console <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-sm transition-colors"
              >
                Report Emergency as Citizen
              </Link>
            </div>

            <p className="text-xs text-slate-500">
              Disclaimer: All GPS coordinates, weather alerts, road conditions, and vehicle telemetry in
              this MVP are simulated for hackathon demonstration and do not represent live government data.
            </p>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <MapPin className="w-4 h-4 text-orange-400" />
                  Primary Scenario: Electronic City Flood
                </div>
                <span className="text-[11px] font-mono text-orange-300 bg-orange-500/15 px-2 py-0.5 rounded border border-orange-500/30">
                  HIGH PRIORITY
                </span>
              </div>
              <div className="space-y-2.5 text-xs text-slate-300">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <span>20 stranded citizens request Drinking Water, Food Packets &amp; Medical Kits.</span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <span>Supply Agent verifies stock across Electronic City, Whitefield, Koramangala &amp; Bommanahalli hubs.</span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <span>Route Agent avoids simulated flooded bottlenecks and calculates ETA.</span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <span>Dispatch Agent assigns an available van/truck and streams delivery status.</span>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>Role-Based Access: Citizen · Admin · Warehouse</span>
                <Bot className="w-4 h-4 text-blue-400" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5-Agent Architecture */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-20">
        <div className="mb-8">
          <h2 className="text-xl sm:text-2xl font-bold text-white">
            Five-Agent Autonomous Logistics Swarm
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Deterministic, explainable software agents with live MongoDB state and execution audit logs.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {AGENTS.map((agent) => {
            const Icon = agent.icon;
            return (
              <div
                key={agent.step}
                className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <Icon className={`w-5 h-5 ${agent.color}`} />
                  <span className="font-mono text-xs text-slate-500">AGENT {agent.step}</span>
                </div>
                <h3 className="font-semibold text-sm text-white">{agent.name}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{agent.desc}</p>
              </div>
            );
          })}
        </div>

        {/* End-to-End Lifecycle & Portals */}
        <div className="mt-10 grid lg:grid-cols-3 gap-4">
          <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-2">
            <div className="text-xs font-mono text-orange-400 uppercase">Citizen Portal</div>
            <div className="font-semibold text-sm text-white">Report &amp; Track Relief</div>
            <p className="text-xs text-slate-400">
              Submit Bengaluru disaster requests with essential supply quantities, inspect AI triage priority, and track allocated relief vehicles on the live map.
            </p>
          </div>
          <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-2">
            <div className="text-xs font-mono text-cyan-400 uppercase">Admin Command Centre</div>
            <div className="font-semibold text-sm text-white">Orchestrate 5-Agent Swarm</div>
            <p className="text-xs text-slate-400">
              Monitor Bengaluru zones, trigger &ldquo;INITIATE AI RESPONSE&rdquo;, inspect agent execution logs, toggle simulated road conditions, and review analytics.
            </p>
          </div>
          <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-2">
            <div className="text-xs font-mono text-emerald-400 uppercase">Warehouse Manager</div>
            <div className="font-semibold text-sm text-white">Verify Stock &amp; Dispatch</div>
            <p className="text-xs text-slate-400">
              Replenish hub inventory, confirm stock readiness on allocated relief orders, and advance dispatch status through final delivery confirmation.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
