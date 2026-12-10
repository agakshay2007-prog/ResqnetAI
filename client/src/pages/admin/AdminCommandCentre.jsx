import React, { useEffect, useState, useCallback } from 'react';
import {
  AlertTriangle,
  Bot,
  Package,
  Truck,
  Activity,
  Route,
  Zap,
  RefreshCw,
  Eye,
  Crosshair
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import BengaluruMap from '../../components/BengaluruMap';
import AgentWorkflowModal from '../../components/AgentWorkflowModal';
import { PriorityBadge, StatusBadge } from '../../components/StatusBadges';
import { ErrorBanner } from '../../components/StateFeedback';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useSocket } from '../../context/SocketContext';
import { formatLocationSourceLabel } from '../../utils/geo';

export default function AdminCommandCentre() {
  const { addToast } = useToast();
  const { socket } = useSocket() || {};

  const [analytics, setAnalytics] = useState(null);
  const [emergencies, setEmergencies] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [runningId, setRunningId] = useState(null);
  const [selectedEmergencyId, setSelectedEmergencyId] = useState(null);
  const [focusTrigger, setFocusTrigger] = useState(0);

  const [modalState, setModalState] = useState({
    open: false,
    title: '',
    logs: [],
    reliefOrder: null,
    errorMessage: null
  });

  const loadAll = useCallback(async () => {
    setLoadError('');
    try {
      const [anRes, emRes, whRes, invRes, vehRes, delRes, agRes] = await Promise.all([
        api.get('/analytics/dashboard'),
        api.get('/emergencies'),
        api.get('/warehouses'),
        api.get('/inventory'),
        api.get('/vehicles'),
        api.get('/deliveries'),
        api.get('/agents/status')
      ]);
      setAnalytics(anRes.data);
      setEmergencies(emRes.data.emergencies || []);
      setWarehouses(whRes.data.warehouses || []);
      setInventory(invRes.data.inventory || []);
      setVehicles(vehRes.data.vehicles || []);
      setDeliveries(delRes.data.deliveries || []);
      setAgents(agRes.data.agents || []);
    } catch (err) {
      setLoadError(err.message);
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!socket) return;
    const events = [
      'emergency:created',
      'emergency:updated',
      'workflow:completed',
      'workflow:failed',
      'delivery:updated',
      'inventory:updated',
      'vehicle:updated'
    ];
    events.forEach((ev) => socket.on(ev, loadAll));
    return () => events.forEach((ev) => socket.off(ev, loadAll));
  }, [socket, loadAll]);

  const initiateAiResponse = async (emergency) => {
    setRunningId(emergency._id);
    try {
      const { data } = await api.post(`/agents/coordinate/${emergency._id}`);
      addToast(
        `AI Swarm allocated ${data.reliefOrder.orderNumber} (${data.reliefOrder.warehouse?.name})`,
        'success'
      );
      setModalState({
        open: true,
        title: `AI Swarm Execution: ${emergency.title}`,
        logs: data.logs || [],
        reliefOrder: data.reliefOrder,
        errorMessage: null
      });
      await loadAll();
    } catch (err) {
      addToast(err.message, 'error');
      // Fetch recorded failure logs to show explainable trace
      try {
        const detail = await api.get(`/emergencies/${emergency._id}`);
        setModalState({
          open: true,
          title: `AI Swarm Halted: ${emergency.title}`,
          logs: detail.data.agentLogs?.slice(0, 5).reverse() || [],
          reliefOrder: null,
          errorMessage: err.message
        });
      } catch {
        // ignore secondary error
      }
      await loadAll();
    } finally {
      setRunningId(null);
    }
  };

  const inspectLogs = async (emergency) => {
    try {
      const { data } = await api.get(`/emergencies/${emergency._id}`);
      setModalState({
        open: true,
        title: `Agent Trace: ${emergency.title}`,
        logs: (data.agentLogs || []).slice(0, 5).sort((a, b) => a.stepOrder - b.stepOrder),
        reliefOrder: data.reliefOrder || null,
        errorMessage: emergency.aiAnalysis?.failureReason || null
      });
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const kpis = analytics?.kpis || {};
  const lowStockItems = inventory.filter((i) => i.quantity <= i.minThreshold);

  return (
    <DashboardLayout
      title="Emergency Command Centre"
      subtitle="Real-time Bengaluru disaster operations, 5-agent swarm orchestration & fleet tracking"
      actions={
        <button
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      }
    >
      <ErrorBanner message={loadError} onRetry={loadAll} />
      {/* Top Operational KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-3.5">
          <div className="text-[11px] text-slate-400">Total Emergencies</div>
          <div className="text-xl font-bold text-white mt-1">{kpis.totalEmergencies ?? '—'}</div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-amber-500/30 p-3.5">
          <div className="text-[11px] text-amber-300">Active</div>
          <div className="text-xl font-bold text-amber-300 mt-1">{kpis.activeEmergencies ?? '—'}</div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-red-500/30 p-3.5">
          <div className="text-[11px] text-red-300">Critical</div>
          <div className="text-xl font-bold text-red-400 mt-1">{kpis.criticalEmergencies ?? '—'}</div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-emerald-500/30 p-3.5">
          <div className="text-[11px] text-emerald-300">Resolved</div>
          <div className="text-xl font-bold text-emerald-400 mt-1">{kpis.resolvedEmergencies ?? '—'}</div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-blue-500/30 p-3.5">
          <div className="text-[11px] text-blue-300">Warehouses</div>
          <div className="text-xl font-bold text-blue-300 mt-1">
            {kpis.operationalWarehouses ?? '—'}
            <span className="text-xs text-slate-500 font-normal"> / {kpis.warehousesCount ?? '—'}</span>
          </div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-cyan-500/30 p-3.5">
          <div className="text-[11px] text-cyan-300">Active Dispatches</div>
          <div className="text-xl font-bold text-cyan-300 mt-1">{kpis.activeDeliveries ?? '—'}</div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-emerald-500/30 p-3.5">
          <div className="text-[11px] text-emerald-300">Vehicles Ready</div>
          <div className="text-xl font-bold text-emerald-300 mt-1">
            {kpis.availableVehicles ?? '—'}
            <span className="text-xs text-slate-500 font-normal"> / {kpis.totalVehicles ?? '—'}</span>
          </div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-blue-500/30 p-3.5">
          <div className="text-[11px] text-blue-300">Available Supplies</div>
          <div className="text-xl font-bold text-blue-300 mt-1">{kpis.totalAvailableSupplies ?? '—'}</div>
        </div>
      </div>

      {/* Map + 5-Agent Monitoring */}
      <div className="grid xl:grid-cols-12 gap-6 min-w-0">
        <div className="xl:col-span-8 min-w-0">
          <BengaluruMap
            emergencies={emergencies}
            warehouses={warehouses}
            vehicles={vehicles}
            deliveries={deliveries}
            selectedEmergencyId={selectedEmergencyId}
            onSelectEmergency={(em) => setSelectedEmergencyId(em._id)}
            focusTrigger={focusTrigger}
            heightClass="h-[390px]"
          />
        </div>

        {/* C. AI Agent Monitoring */}
        <div className="xl:col-span-4 min-w-0 rounded-xl bg-[#0B1120] border border-slate-800 p-4 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h2 className="font-semibold text-sm text-white flex items-center gap-2">
              <Bot className="w-4 h-4 text-cyan-400" />
              AI Agent Swarm Status (5 Agents)
            </h2>
            <span className="text-[11px] font-mono text-emerald-400">ONLINE</span>
          </div>

          <div className="flex-1 divide-y divide-slate-800/70 mt-1">
            {agents.map((ag) => (
              <div key={ag.agentName} className="py-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    {ag.stepOrder}. {ag.agentName}
                  </span>
                  <StatusBadge status={ag.latestExecution?.status || 'READY'} />
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {ag.latestExecution
                    ? ag.latestExecution.decision
                    : 'Ready for workflow execution'}
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                  <span>Runs: {ag.totalRuns}</span>
                  <span>
                    {ag.latestExecution ? `Last: ${ag.latestExecution.executionTimeMs}ms` : 'Standby'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* B. Active Emergency Requests */}
      <div className="rounded-xl bg-[#0B1120] border border-slate-800 overflow-hidden min-w-0">
        <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-sm text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-orange-400" />
            Active Emergency Requests
          </h2>
          <span className="text-xs text-slate-400">
            Click &ldquo;INITIATE AI RESPONSE&rdquo; on PENDING/FAILED requests to run the 5-agent swarm
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/70 text-slate-400 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Emergency</th>
                <th className="px-4 py-3">Zone</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Supplies Needed</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    Loading emergencies...
                  </td>
                </tr>
              ) : (
                emergencies.map((em) => {
                  const canCoordinate = ['PENDING', 'APPROVED', 'FAILED'].includes(em.status);
                  const isSelected = selectedEmergencyId && String(selectedEmergencyId) === String(em._id);
                  const lat = em.latitude ?? em.coordinates?.lat;
                  const lng = em.longitude ?? em.coordinates?.lng;
                  return (
                    <tr
                      key={em._id}
                      onClick={() => {
                        setSelectedEmergencyId(em._id);
                        setFocusTrigger((n) => n + 1);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-950/35' : 'hover:bg-slate-900/40'
                      }`}
                    >
                      <td className="px-4 py-3 font-medium text-white max-w-xs">
                        <div className="truncate">{em.title}</div>
                        <div className="text-[11px] text-slate-400">{em.affectedPeople} affected</div>
                        {em.status === 'FAILED' && em.aiAnalysis?.failureReason && (
                          <div className="text-[10px] text-red-400 truncate mt-0.5">
                            {em.aiAnalysis.failureReason}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        <div>{em.locationName}</div>
                        {lat !== undefined && lng !== undefined && (
                          <div className="text-[10px] font-mono text-slate-400">
                            {Number(lat).toFixed(3)}, {Number(lng).toFixed(3)} ·{' '}
                            <span
                              className={
                                em.locationSource === 'GPS' || em.locationSource === 'MAP_SELECTION'
                                  ? 'text-emerald-300'
                                  : 'text-slate-500'
                              }
                            >
                              {formatLocationSourceLabel(em.locationSource)}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-300">{em.category}</td>
                      <td className="px-4 py-3">
                        <PriorityBadge priority={em.priority} />
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {em.requiredSupplies.map((s) => `${s.quantity} ${s.item}`).join(', ')}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={em.status} />
                      </td>
                      <td
                        className="px-4 py-3 text-right space-x-2 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => {
                            setSelectedEmergencyId(em._id);
                            setFocusTrigger((n) => n + 1);
                          }}
                          title="Focus emergency on map"
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px]"
                        >
                          <Crosshair className="w-3.5 h-3.5" /> Focus
                        </button>
                        {canCoordinate && (
                          <button
                            onClick={() => initiateAiResponse(em)}
                            disabled={runningId === em._id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold text-[11px] transition-colors"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            {runningId === em._id ? 'COORDINATING...' : 'INITIATE AI RESPONSE'}
                          </button>
                        )}
                        <button
                          onClick={() => inspectLogs(em)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px]"
                        >
                          <Eye className="w-3.5 h-3.5" /> Trace
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Grid: Supply Inventory, Vehicle Monitoring, Deliveries, Recent Activity */}
      <div className="grid lg:grid-cols-2 gap-6 min-w-0">
        {/* D. Supply Inventory & Low Stock Warnings */}
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-400" />
              Supply Inventory &amp; Low-Stock Warnings
            </h2>
            <span className="text-xs text-orange-300 font-medium">
              {lowStockItems.length} Low Stock Alert(s)
            </span>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {inventory.slice(0, 10).map((item) => {
              const isLow = item.quantity <= item.minThreshold;
              return (
                <div
                  key={item._id}
                  className={`px-3 py-2 rounded-lg border flex items-center justify-between text-xs ${
                    isLow
                      ? 'bg-orange-950/30 border-orange-500/40'
                      : 'bg-slate-900/60 border-slate-800'
                  }`}
                >
                  <div>
                    <div className="font-medium text-white">{item.itemName}</div>
                    <div className="text-[11px] text-slate-400">{item.warehouse?.name}</div>
                  </div>
                  <div className="text-right">
                    <div className={`font-mono font-semibold ${isLow ? 'text-orange-400' : 'text-emerald-300'}`}>
                      {item.quantity} {item.unit}
                    </div>
                    <div className="text-[10px] text-slate-500">Min: {item.minThreshold}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* E. Vehicle Monitoring */}
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm text-white flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-400" />
              Fleet &amp; Vehicle Monitoring
            </h2>
            <span className="text-xs text-slate-400">{vehicles.length} Simulated Units</span>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {vehicles.map((v) => (
              <div
                key={v._id}
                className="px-3 py-2 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-semibold text-white">
                    {v.vehicleId} <span className="text-slate-400 font-normal">· {v.type}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {v.currentLocationName} · Cap {v.capacityUnits} units
                  </div>
                </div>
                <StatusBadge status={v.assignmentStatus} />
              </div>
            ))}
          </div>
        </div>

        {/* G. Delivery Tracking */}
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3 min-w-0">
          <h2 className="font-semibold text-sm text-white flex items-center gap-2">
            <Route className="w-4 h-4 text-cyan-400" />
            Delivery Tracking
          </h2>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {deliveries.map((d) => (
              <div
                key={d._id}
                className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-cyan-300">{d.orderNumber}</div>
                  <div className="text-slate-200 truncate">
                    {d.warehouse?.name} → {d.destinationName}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Vehicle: {d.vehicle?.vehicleId} · ETA ~{d.estimatedMinutes}m (simulated)
                  </div>
                </div>
                <StatusBadge status={d.status} />
              </div>
            ))}
          </div>
        </div>

        {/* F. Recent Activity */}
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3 min-w-0">
          <h2 className="font-semibold text-sm text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-400" />
            Recent System Events
          </h2>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {(analytics?.recentEvents || []).map((ev) => (
              <div key={ev._id} className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-white">{ev.title}</span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(ev.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                <div className="text-slate-400 mt-0.5">{ev.message}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <AgentWorkflowModal
        open={modalState.open}
        onClose={() => setModalState((s) => ({ ...s, open: false }))}
        title={modalState.title}
        logs={modalState.logs}
        reliefOrder={modalState.reliefOrder}
        errorMessage={modalState.errorMessage}
      />
    </DashboardLayout>
  );
}
