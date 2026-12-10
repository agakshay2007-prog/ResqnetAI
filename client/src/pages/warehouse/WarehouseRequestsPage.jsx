import React, { useEffect, useState, useCallback } from 'react';
import { Truck, CheckCircle2, ArrowRight } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { StatusBadge } from '../../components/StatusBadges';
import { LoadingBlock, ErrorBanner, EmptyBlock } from '../../components/StateFeedback';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useSocket } from '../../context/SocketContext';

export default function WarehouseRequestsPage() {
  const { addToast } = useToast();
  const { socket } = useSocket() || {};
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await api.get('/deliveries');
      setDeliveries(res.data.deliveries || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!socket) return;
    socket.on('workflow:completed', load);
    socket.on('delivery:updated', load);
    return () => {
      socket.off('workflow:completed', load);
      socket.off('delivery:updated', load);
    };
  }, [socket, load]);

  const confirmAndUpdate = async (order, nextStatus, confirmStock = true) => {
    try {
      await api.patch(`/deliveries/${order._id}/status`, {
        status: nextStatus,
        stockConfirmedByWarehouse: confirmStock
      });
      addToast(`${order.orderNumber} updated to ${nextStatus}`, 'success');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <DashboardLayout
      title="Supply Requests & Dispatch Prep"
      subtitle="Confirm stock availability and dispatch allocated relief vehicles"
    >
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingBlock label="Loading assigned supply requests..." />
      ) : deliveries.length === 0 ? (
        <EmptyBlock
          title="No Supply Requests Assigned"
          description="Relief orders allocated to your warehouse by the AI Coordination Swarm will appear here."
        />
      ) : (
        <div className="space-y-4">
          {deliveries.map((d) => (
            <div key={d._id} className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-cyan-400" />
                    <span className="font-mono font-bold text-cyan-300 text-sm">{d.orderNumber}</span>
                    <StatusBadge status={d.status} />
                  </div>
                  <div className="font-semibold text-white text-sm mt-1">
                    Destination: {d.destinationName} — {d.emergency?.title}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {d.status === 'ALLOCATED' && (
                    <button
                      onClick={() => confirmAndUpdate(d, 'DISPATCHED', true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Stock &amp; Dispatch
                    </button>
                  )}
                  {d.status === 'DISPATCHED' && (
                    <button
                      onClick={() => confirmAndUpdate(d, 'IN_TRANSIT', true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold"
                    >
                      Mark In Transit <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {d.status === 'IN_TRANSIT' && (
                    <button
                      onClick={() => confirmAndUpdate(d, 'DELIVERED', true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      Confirm Delivered <CheckCircle2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="text-xs text-slate-300">
                Assigned Vehicle: <b>{d.vehicle?.vehicleId}</b> ({d.vehicle?.type}) · Stock Confirmed:{' '}
                <b>{d.stockConfirmedByWarehouse ? 'YES' : 'PENDING'}</b>
              </div>

              <div className="flex flex-wrap gap-2">
                {d.allocatedSupplies.map((s, idx) => (
                  <span key={idx} className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200">
                    {s.item}: <b>{s.quantity}</b> {s.unit}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
