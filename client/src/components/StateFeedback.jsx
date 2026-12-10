import React from 'react';
import { AlertTriangle, RefreshCw, Inbox } from 'lucide-react';

export function LoadingBlock({ label = 'Loading live operational data...' }) {
  return (
    <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-8 flex items-center justify-center gap-3 text-sm text-slate-400">
      <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="rounded-xl bg-red-950/50 border border-red-500/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-red-200">
      <div className="flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-900/60 hover:bg-red-800/70 text-white font-medium"
        >
          <RefreshCw className="w-3 h-3" /> Retry
        </button>
      )}
    </div>
  );
}

export function EmptyBlock({ title, description, action }) {
  return (
    <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-10 text-center space-y-2.5">
      <Inbox className="w-7 h-7 text-slate-500 mx-auto" />
      <div className="text-sm font-semibold text-slate-200">{title}</div>
      {description && <p className="text-xs text-slate-400 max-w-md mx-auto">{description}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
