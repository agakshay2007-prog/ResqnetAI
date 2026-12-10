import React, { useEffect, useState, useCallback } from 'react';
import { Zap, Eye, XCircle } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import AgentWorkflowModal from '../../components/AgentWorkflowModal';
import { PriorityBadge, StatusBadge } from '../../components/StatusBadges';
import { LoadingBlock, ErrorBanner, EmptyBlock } from '../../components/StateFeedback';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';

export default function AdminEmergenciesPage() {
  const { addToast } = useToast();
  const [emergencies, setEmergencies] = useState([]);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [runningId, setRunningId] = useState(null);
  const [modal, setModal] = useState({ open: false, title: '', logs: [], reliefOrder: null, errorMessage: null });

  const load = useCallback(async () => {
    setError('');
    try {
      const params = {};
      if (filterStatus) params.status = filterStatus;
      if (filterPriority) params.priority = filterPriority;
      const { data } = await api.get('/emergencies', { params });
      setEmergencies(data.emergencies || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filterStatus, filterPriority]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCoordinate = async (em) => {
    setRunningId(em._id);
    try {
      const { data } = await api.post(`/agents/coordinate/${em._id}`);
      addToast(`Allocated ${data.reliefOrder.orderNumber}`, 'success');
      setModal({
        open: true,
        title: `AI Swarm Result: ${em.title}`,
        logs: data.logs || [],
        reliefOrder: data.reliefOrder,
        errorMessage: null
      });
      await load();
    } catch (err) {
      addToast(err.message, 'error');
      const detail = await api.get(`/emergencies/${em._id}`).catch(() => null);
      setModal({
        open: true,
        title: `AI Swarm Halted: ${em.title}`,
        logs: detail?.data?.agentLogs?.slice(0, 5).sort((a, b) => a.stepOrder - b.stepOrder) || [],
        reliefOrder: null,
        errorMessage: err.message
      });
      await load();
    } finally {
      setRunningId(null);
    }
  };

  const handleReject = async (em) => {
    try {
      await api.patch(`/emergencies/${em._id}/status`, {
        status: 'REJECTED',
        note: 'Rejected by Command Administrator'
      });
      addToast('Emergency marked REJECTED', 'warning');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const viewTrace = async (em) => {
    try {
      const { data } = await api.get(`/emergencies/${em._id}`);
      setModal({
        open: true,
        title: `Execution Trace: ${em.title}`,
        logs: (data.agentLogs || []).slice(0, 5).sort((a, b) => a.stepOrder - b.stepOrder),
        reliefOrder: data.reliefOrder || null,
        errorMessage: em.aiAnalysis?.failureReason || null
      });
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <DashboardLayout
      title="Emergency Management"
      subtitle="Review citizen requests, trigger 5-agent AI coordination, or update status"
    >
      <div className="flex flex-wrap gap-3 items-center">
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-800 text-xs text-white"
        >
          <option value="">All Statuses</option>
          {['PENDING', 'ALLOCATED', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'REJECTED'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value)}
          className="px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-800 text-xs text-white"
        >
          <option value="">All Priorities</option>
          {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>

      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingBlock label="Loading emergency queue..." />
      ) : emergencies.length === 0 ? (
        <EmptyBlock title="No Matching Emergencies" description="No emergency requests match the selected filters." />
      ) : (
        <div className="space-y-3">
        {emergencies.map((em) => (
          <div key={em._id} className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-white text-base">{em.title}</h3>
                <div className="text-xs text-slate-400 mt-0.5">
                  {em.locationName} · {em.category} · {em.affectedPeople} people · Reporter: {em.reportedBy?.name}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <PriorityBadge priority={em.priority} />
                <StatusBadge status={em.status} />
              </div>
            </div>

            <p className="text-xs text-slate-300">{em.description}</p>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
              <div className="flex flex-wrap gap-2">
                {em.requiredSupplies.map((s, idx) => (
                  <span key={idx} className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200">
                    {s.item}: <b>{s.quantity}</b> {s.unit}
                  </span>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {['PENDING', 'APPROVED', 'FAILED'].includes(em.status) && (
                  <>
                    <button
                      onClick={() => handleCoordinate(em)}
                      disabled={runningId === em._id}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      {runningId === em._id ? 'Running Swarm...' : 'INITIATE AI RESPONSE'}
                    </button>
                    <button
                      onClick={() => handleReject(em)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/60 border border-red-500/30 text-red-300 text-xs"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </>
                )}
                <button
                  onClick={() => viewTrace(em)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
                >
                  <Eye className="w-3.5 h-3.5" /> View Agent Trace
                </button>
              </div>
            </div>
          </div>
        ))}
        </div>
      )}

      <AgentWorkflowModal
        open={modal.open}
        onClose={() => setModal((m) => ({ ...m, open: false }))}
        title={modal.title}
        logs={modal.logs}
        reliefOrder={modal.reliefOrder}
        errorMessage={modal.errorMessage}
      />
    </DashboardLayout>
  );
}
