import React from 'react';
import { X, Bot, CheckCircle2, AlertTriangle, XCircle, Clock } from 'lucide-react';
import { StatusBadge } from './StatusBadges';

export default function AgentWorkflowModal({ open, onClose, title, logs = [], reliefOrder = null, errorMessage = null }) {
  if (!open) return null;

  const statusIcon = (status) => {
    if (status === 'SUCCESS') return <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
    if (status === 'WARNING') return <AlertTriangle className="w-4 h-4 text-orange-400" />;
    return <XCircle className="w-4 h-4 text-red-400" />;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[1200] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div className="bg-[#0B1120] border border-slate-700 rounded-xl max-w-3xl w-full max-h-[90vh] my-auto flex flex-col shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Bot className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="font-bold text-white text-base">{title || 'Multi-Agent Execution Trace'}</h2>
              <p className="text-xs text-slate-400">Deterministic 5-Agent Coordination Pipeline</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {errorMessage && (
            <div className="p-3.5 rounded-lg bg-red-950/60 border border-red-500/40 text-red-200 text-sm">
              <div className="font-semibold mb-1">Coordination Halted</div>
              <div>{errorMessage}</div>
            </div>
          )}

          {reliefOrder && (
            <div className="p-4 rounded-lg bg-emerald-950/30 border border-emerald-500/30 text-sm space-y-1.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="font-semibold text-emerald-300">Relief Order Allocated: {reliefOrder.orderNumber}</span>
                <StatusBadge status={reliefOrder.status} />
              </div>
              <div className="text-xs text-slate-300">
                Warehouse: <span className="text-white font-medium">{reliefOrder.warehouse?.name}</span> | Vehicle:{' '}
                <span className="text-white font-medium">{reliefOrder.vehicle?.vehicleId} ({reliefOrder.vehicle?.type})</span>
              </div>
              <div className="text-xs text-slate-400">
                Route: {reliefOrder.routeSummary?.routeName} ({reliefOrder.routeSummary?.roadCondition}, ~{reliefOrder.estimatedMinutes} min, simulated)
              </div>
            </div>
          )}

          <div className="space-y-3">
            {logs.length === 0 ? (
              <div className="text-sm text-slate-400 py-6 text-center">No agent logs recorded yet for this request.</div>
            ) : (
              logs.map((log, idx) => (
                <div key={log._id || idx} className="p-4 rounded-lg bg-slate-900/80 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      {statusIcon(log.status)}
                      <span className="font-semibold text-sm text-white">
                        Step {log.stepOrder}: {log.agentName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
                        <Clock className="w-3 h-3" /> {log.executionTimeMs}ms
                      </span>
                      <StatusBadge status={log.status} />
                    </div>
                  </div>
                  <div className="text-xs text-slate-400">
                    <span className="text-slate-500 font-medium">Input:</span> {log.inputSummary}
                  </div>
                  <div className="text-xs text-cyan-300">
                    <span className="text-slate-500 font-medium">Decision:</span> {log.decision}
                  </div>
                  {log.errorMessage && (
                    <div className="text-xs text-red-400">
                      <span className="font-medium">Error:</span> {log.errorMessage}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
