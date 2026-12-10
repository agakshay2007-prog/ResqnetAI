import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Users, Bot, FilePlus2 } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import OfflineDraftsPanel from '../../components/OfflineDraftsPanel';
import { PriorityBadge, StatusBadge } from '../../components/StatusBadges';
import { LoadingBlock, ErrorBanner, EmptyBlock } from '../../components/StateFeedback';
import api from '../../api/client';
import { useNetwork } from '../../context/NetworkContext';

export default function MyRequestsPage() {
  const { isOnline } = useNetwork();
  const [emergencies, setEmergencies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const loadRequests = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.get('/emergencies');
      setEmergencies(res.data.emergencies || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  return (
    <DashboardLayout
      title="My Emergency Requests"
      subtitle="View all submitted disaster reports and AI triage decisions"
      actions={
        <Link
          to="/citizen/report"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold"
        >
          <FilePlus2 className="w-4 h-4" /> New Emergency
        </Link>
      }
    >
      {!isOnline && (
        <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-500/35 text-xs text-amber-200">
          Connection unavailable — server emergency history cannot be fetched right now and any previously displayed data may be outdated.
        </div>
      )}

      <OfflineDraftsPanel onSynced={loadRequests} />

      <ErrorBanner message={error} onRetry={loadRequests} />
      {!loading && emergencies.length > 0 && (
        <div className="flex flex-wrap gap-3 items-center">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, zone, or category..."
            className="px-3.5 py-2 rounded-lg bg-[#0B1120] border border-slate-800 text-xs text-white w-full sm:w-64"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-800 text-xs text-white"
          >
            <option value="">All Statuses</option>
            {['PENDING', 'ANALYZING', 'APPROVED', 'ALLOCATED', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'REJECTED'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      )}
      {loading ? (
        <LoadingBlock label="Loading your emergency requests..." />
      ) : emergencies.length === 0 ? (
        <EmptyBlock
          title="No Emergency Requests Submitted"
          description="You have not submitted any emergency requests yet."
          action={
            <Link
              to="/citizen/report"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
            >
              Report First Emergency
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {emergencies
            .filter((em) => {
              const matchStatus = !statusFilter || em.status === statusFilter;
              const q = search.trim().toLowerCase();
              const matchSearch =
                !q ||
                em.title.toLowerCase().includes(q) ||
                em.locationName.toLowerCase().includes(q) ||
                em.category.toLowerCase().includes(q);
              return matchStatus && matchSearch;
            })
            .map((em) => (
            <div key={em._id} className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-white text-base">{em.title}</h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-cyan-400" /> {em.locationName}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-blue-400" /> {em.affectedPeople} affected
                    </span>
                    <span>Category: {em.category}</span>
                    <span>{new Date(em.createdAt).toLocaleString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <PriorityBadge priority={em.priority} />
                  <StatusBadge status={em.status} />
                </div>
              </div>

              <p className="text-sm text-slate-300">{em.description}</p>

              <div className="flex flex-wrap gap-2">
                {em.requiredSupplies.map((s, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200"
                  >
                    {s.item}: <b>{s.quantity}</b> {s.unit}
                  </span>
                ))}
              </div>

              {em.aiAnalysis?.recommendedAction && (
                <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 text-cyan-300 font-medium">
                    <Bot className="w-3.5 h-3.5" /> AI Detection Analysis ({em.aiAnalysis.analysisSource})
                  </div>
                  <div className="text-slate-300">{em.aiAnalysis.recommendedAction}</div>
                  {em.aiAnalysis.failureReason && (
                    <div className="text-red-400">Allocation Note: {em.aiAnalysis.failureReason}</div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
