import React, { useEffect, useState, useCallback } from 'react';
import { Truck, ArrowRight, XCircle } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { StatusBadge } from '../../components/StatusBadges';
import { LoadingBlock, ErrorBanner, EmptyBlock } from '../../components/StateFeedback';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useSocket } from '../../context/SocketContext';

const NEXT_STATUS = {
  PENDING: 'APPROVED',
  APPROVED: 'ALLOCATED',
  ALLOCATED: 'DISPATCHED',
  DISPATCHED: 'IN_TRANSIT',
  IN_TRANSIT: 'DELIVERED'
};

export default function AdminDeliveriesPage() {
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
    socket.on('delivery:updated', load);
    socket.on('workflow:completed', load);
    return () => {
      socket.off('delivery:updated', load);
      socket.off('workflow:completed', load);
    };
  }, [socket, load]);

  const advanceStatus = async (order, nextStatus) => {
    try {
      await api.patch(`/deliveries/${order._id}/status`, { status: nextStatus });
      addToast(`Order ${order.orderNumber} updated to ${nextStatus}`, 'success');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <DashboardLayout
      title="Delivery Management"
      subtitle="Monitor relief orders and advance dispatch lifecycle through completion"
    >
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingBlock label="Loading relief delivery orders..." />
      ) : deliveries.length === 0 ? (
        <EmptyBlock title="No Relief Orders Found" description="Coordinate an emergency in the Command Centre to generate a relief order." />
      ) : (
        <div className="space-y-4">
          {deliveries.map((d) => {
            const next = NEXT_STATUS[d.status];
            return (
              <div key={d._id} className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-cyan-400" />
                      <span className="font-mono font-bold text-cyan-300 text-sm">{d.orderNumber}</span>
                      <StatusBadge status={d.status} />
                    </div>
                    <div className="font-semibold text-white text-sm mt-1">
                      {d.emergency?.title} ({d.destinationName})
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {next && (
                      <button
                        onClick={() => advanceStatus(d, next)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
                      >
                        Mark {next} <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {['ALLOCATED', 'DISPATCHED', 'IN_TRANSIT'].includes(d.status) && (
                      <button
                        onClick={() => advanceStatus(d, 'FAILED')}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-red-950/60 hover:bg-red-900/60 border border-red-500/35 text-red-300 text-xs font-medium"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Report Failed
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3 text-xs text-slate-300 bg-slate-900/60 p-3 rounded-lg border border-slate-800">
                  <div>Warehouse: <b>{d.warehouse?.name}</b></div>
                  <div>Vehicle: <b>{d.vehicle?.vehicleId}</b> ({d.vehicle?.type})</div>
                  <div>
                    Route: {d.routeSummary?.distanceKm} km · {d.routeSummary?.roadCondition} (Simulated) · ETA ~{d.estimatedMinutes}m
                  </div>
                </div>

                <div className="text-xs text-slate-400">
                  Supplies: {d.allocatedSupplies.map((s) => `${s.quantity} ${s.unit} ${s.item}`).join(' · ')}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
