import React from 'react';
import { Radio } from 'lucide-react';

export function PriorityBadge({ priority }) {
  const styles = {
    CRITICAL: 'bg-red-500/15 text-red-400 border-red-500/40',
    HIGH: 'bg-orange-500/15 text-orange-400 border-orange-500/40',
    MEDIUM: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
    LOW: 'bg-slate-700/60 text-slate-300 border-slate-600'
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border tracking-wide ${
        styles[priority] || styles.MEDIUM
      }`}
    >
      {priority || 'MEDIUM'}
    </span>
  );
}

export function StatusBadge({ status }) {
  const styles = {
    PENDING: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    ANALYZING: 'bg-blue-500/15 text-blue-300 border-blue-500/35',
    APPROVED: 'bg-blue-500/15 text-blue-300 border-blue-500/35',
    ALLOCATED: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
    DISPATCHED: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
    IN_TRANSIT: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
    DELIVERED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    SUCCESS: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    WARNING: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
    FAILED: 'bg-red-500/15 text-red-400 border-red-500/45',
    REJECTED: 'bg-red-500/15 text-red-400 border-red-500/45',
    OPERATIONAL: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    LIMITED: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
    CLOSED: 'bg-red-500/15 text-red-400 border-red-500/40',
    AVAILABLE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    ASSIGNED: 'bg-blue-500/15 text-blue-300 border-blue-500/35',
    MAINTENANCE: 'bg-slate-600/40 text-slate-300 border-slate-500/40',
    CLEAR: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    MODERATE: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
    BLOCKED: 'bg-red-500/15 text-red-400 border-red-500/45',
    DRAFT: 'bg-slate-700/60 text-slate-300 border-slate-600',
    PENDING_SYNC: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    SYNCING: 'bg-blue-500/15 text-blue-300 border-blue-500/40',
    SUBMITTED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    SYNC_FAILED: 'bg-red-500/15 text-red-300 border-red-500/45'
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${
        styles[status] || 'bg-slate-700/50 text-slate-300 border-slate-600'
      }`}
    >
      {status}
    </span>
  );
}

export function SimulatedTag({ label = 'SIMULATED DATA' }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-[10px] font-mono uppercase tracking-wider">
      <Radio className="w-3 h-3" />
      {label}
    </span>
  );
}
