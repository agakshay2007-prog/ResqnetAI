import React, { useEffect, useState, useCallback } from 'react';
import { Bot, Clock, SlidersHorizontal } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { StatusBadge, SimulatedTag } from '../../components/StatusBadges';
import { LoadingBlock, ErrorBanner, EmptyBlock } from '../../components/StateFeedback';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useSocket } from '../../context/SocketContext';

export default function AdminAgentsPage() {
  const { addToast } = useToast();
  const { socket } = useSocket() || {};
  const [agents, setAgents] = useState([]);
  const [logs, setLogs] = useState([]);
  const [roads, setRoads] = useState({});
  const [agentFilter, setAgentFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [statusRes, logsRes] = await Promise.all([
        api.get('/agents/status'),
        api.get('/agents/logs', { params: agentFilter ? { agentName: agentFilter } : {} })
      ]);
      setAgents(statusRes.data.agents || []);
      setRoads(statusRes.data.roadConditions?.corridors || {});
      setLogs(logsRes.data.logs || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [agentFilter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!socket) return;
    socket.on('workflow:completed', load);
    socket.on('workflow:failed', load);
    socket.on('roads:updated', load);
    return () => {
      socket.off('workflow:completed', load);
      socket.off('workflow:failed', load);
      socket.off('roads:updated', load);
    };
  }, [socket, load]);

  const updateRoad = async (corridor, condition) => {
    try {
      const { data } = await api.patch('/agents/road-conditions', { corridor, condition });
      setRoads(data.corridors || {});
      addToast(`Simulated "${corridor}" set to ${condition}`, 'info');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <DashboardLayout
      title="AI Agent Swarm & Execution Logs"
      subtitle="Inspect all five autonomous agents, simulated Bengaluru road conditions & decision logs"
    >
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingBlock label="Loading AI agent swarm status and logs..." />
      ) : (
        <>
          {/* 5 Agents Cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {agents.map((ag) => (
          <div key={ag.agentName} className="rounded-xl bg-[#0B1120] border border-slate-800 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] text-cyan-400">STEP 0{ag.stepOrder}</span>
              <StatusBadge status={ag.latestExecution?.status || 'READY'} />
            </div>
            <div className="font-semibold text-sm text-white flex items-center gap-1.5">
              <Bot className="w-4 h-4 text-blue-400 shrink-0" />
              <span>{ag.agentName}</span>
            </div>
            <div className="text-xs text-slate-400">
              Total Runs: <b className="text-white">{ag.totalRuns}</b> · Failures:{' '}
              <b className={ag.failedRuns > 0 ? 'text-red-400' : 'text-emerald-400'}>{ag.failedRuns}</b>
            </div>
            {ag.latestExecution && (
              <div className="text-[11px] text-slate-300 bg-slate-900/70 p-2 rounded border border-slate-800">
                {ag.latestExecution.decision}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Simulated Road Condition Controls */}
      <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-orange-400" />
            <h2 className="font-semibold text-sm text-white">
              Simulated Road Condition Controls (Route Intelligence Agent Input)
            </h2>
          </div>
          <SimulatedTag label="SIMULATED CORRIDORS — NOT LIVE TRAFFIC" />
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Object.entries(roads).map(([corridor, cond]) => (
            <div
              key={corridor}
              className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-2"
            >
              <span className="text-xs text-slate-200 font-medium">{corridor}</span>
              <select
                value={cond}
                onChange={(e) => updateRoad(corridor, e.target.value)}
                className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="CLEAR">CLEAR</option>
                <option value="MODERATE">MODERATE</option>
                <option value="BLOCKED">BLOCKED</option>
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Full Execution Logs */}
      <div className="rounded-xl bg-[#0B1120] border border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-sm text-white">Agent Execution Audit Log</h2>
          <select
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          >
            <option value="">All Agents</option>
            <option value="Emergency Detection Agent">Emergency Detection Agent</option>
            <option value="Supply Management Agent">Supply Management Agent</option>
            <option value="Route Intelligence Agent">Route Intelligence Agent</option>
            <option value="Dispatch Agent">Dispatch Agent</option>
            <option value="Coordination Agent">Coordination Agent</option>
          </select>
        </div>

        <div className="divide-y divide-slate-800/80 max-h-[520px] overflow-y-auto">
          {logs.length === 0 ? (
            <div className="p-6">
              <EmptyBlock title="No Agent Logs Found" description="Run AI Coordination on a pending emergency to record execution logs." />
            </div>
          ) : (
            logs.map((log) => (
              <div key={log._id} className="p-4 space-y-1.5 hover:bg-slate-900/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-500">{log.workflowRunId}</span>
                    <span className="font-semibold text-xs text-white">{log.agentName}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
                      <Clock className="w-3 h-3" /> {log.executionTimeMs}ms
                    </span>
                    <StatusBadge status={log.status} />
                  </div>
                </div>
                <div className="text-xs text-slate-400">Input: {log.inputSummary}</div>
                <div className="text-xs text-cyan-300">Decision: {log.decision}</div>
                {log.errorMessage && <div className="text-xs text-red-400">Error: {log.errorMessage}</div>}
              </div>
            ))
          )}
        </div>
      </div>
        </>
      )}
    </DashboardLayout>
  );
}
