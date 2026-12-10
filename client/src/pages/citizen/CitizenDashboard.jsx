import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Truck, Bell, FilePlus2, ArrowRight, MapPin } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import OfflineDraftsPanel from '../../components/OfflineDraftsPanel';
import { PriorityBadge, StatusBadge } from '../../components/StatusBadges';
import { LoadingBlock, ErrorBanner } from '../../components/StateFeedback';
import api from '../../api/client';
import { useSocket } from '../../context/SocketContext';
import { useNetwork } from '../../context/NetworkContext';

export default function CitizenDashboard() {
  const { socket } = useSocket() || {};
  const { isOnline } = useNetwork();
  const [emergencies, setEmergencies] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [emRes, delRes, notRes] = await Promise.all([
        api.get('/emergencies'),
        api.get('/deliveries'),
        api.get('/notifications')
      ]);
      setEmergencies(emRes.data.emergencies || []);
      setDeliveries(delRes.data.deliveries || []);
      setNotifications(notRes.data.notifications || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadData();
    socket.on('workflow:completed', refresh);
    socket.on('delivery:updated', refresh);
    socket.on('emergency:updated', refresh);
    return () => {
      socket.off('workflow:completed', refresh);
      socket.off('delivery:updated', refresh);
      socket.off('emergency:updated', refresh);
    };
  }, [socket, loadData]);

  const activeDeliveries = deliveries.filter((d) => d.status !== 'DELIVERED');
  const pendingCount = emergencies.filter((e) => e.status === 'PENDING').length;

  return (
    <DashboardLayout
      title="Citizen Relief Portal"
      subtitle="Submit emergency reports, monitor AI triage, and track relief deliveries"
      actions={
        <Link
          to="/citizen/report"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors"
        >
          <FilePlus2 className="w-4 h-4" />
          Report Emergency
        </Link>
      }
    >
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">My Reported Emergencies</div>
          <div className="text-2xl font-bold text-white mt-1">{emergencies.length}</div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Pending AI Allocation</div>
          <div className="text-2xl font-bold text-amber-300 mt-1">{pendingCount}</div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Active Relief Deliveries</div>
          <div className="text-2xl font-bold text-cyan-300 mt-1">{activeDeliveries.length}</div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Notifications</div>
          <div className="text-2xl font-bold text-blue-300 mt-1">{notifications.length}</div>
        </div>
      </div>

      {!isOnline && (
        <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-500/35 text-xs text-amber-200">
          You are offline or the backend is unreachable. Server dashboard metrics below cannot refresh until connectivity is restored.
        </div>
      )}

      <OfflineDraftsPanel onSynced={loadData} compact />

      <ErrorBanner message={error} onRetry={loadData} />
      {loading ? (
        <LoadingBlock label="Loading citizen relief portal..." />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Recent Emergency Requests */}
          <div className="lg:col-span-7 rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-white flex items-center gap-2 text-sm">
                <AlertTriangle className="w-4 h-4 text-orange-400" />
                Recent Emergency Requests
              </h2>
              <Link to="/citizen/requests" className="text-xs text-blue-400 hover:text-blue-300 inline-flex items-center gap-1">
                View All <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {emergencies.length === 0 ? (
              <div className="text-sm text-slate-400 py-8 text-center">
                No emergencies reported yet. Use &ldquo;Report Emergency&rdquo; if you need relief supplies.
              </div>
            ) : (
              <div className="space-y-3">
                {emergencies.slice(0, 4).map((em) => (
                  <div key={em._id} className="p-3.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm text-white">{em.title}</div>
                        <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                          {em.locationName} · {em.affectedPeople} affected · {em.category}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <PriorityBadge priority={em.priority} />
                        <StatusBadge status={em.status} />
                      </div>
                    </div>
                    <div className="text-xs text-slate-300">
                      Supplies: {em.requiredSupplies.map((s) => `${s.quantity} ${s.unit} ${s.item}`).join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Active Deliveries & Notifications */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-white flex items-center gap-2 text-sm">
                  <Truck className="w-4 h-4 text-cyan-400" />
                  Live Relief Deliveries
                </h2>
                <Link to="/citizen/tracking" className="text-xs text-blue-400 hover:text-blue-300">
                  Track Map
                </Link>
              </div>
              {deliveries.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">No deliveries assigned yet.</p>
              ) : (
                deliveries.slice(0, 3).map((d) => (
                  <div key={d._id} className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-cyan-300 font-semibold">{d.orderNumber}</span>
                      <StatusBadge status={d.status} />
                    </div>
                    <div className="text-xs text-slate-300">{d.emergency?.title}</div>
                    <div className="text-[11px] text-slate-400">
                      From {d.warehouse?.name} · Vehicle {d.vehicle?.vehicleId} · ETA ~{d.estimatedMinutes} min (simulated)
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-white flex items-center gap-2 text-sm">
                  <Bell className="w-4 h-4 text-blue-400" />
                  Latest Alerts
                </h2>
                <Link to="/citizen/notifications" className="text-xs text-blue-400 hover:text-blue-300">
                  All Alerts
                </Link>
              </div>
              {notifications.slice(0, 3).map((n) => (
                <div key={n._id} className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 text-xs">
                  <div className="font-medium text-white">{n.title}</div>
                  <div className="text-slate-400 mt-0.5">{n.message}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
