import React, { useEffect, useState, useCallback } from 'react';
import { Truck, Warehouse, Clock, CheckCircle2, Route, MapPin, Info } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import BengaluruMap from '../../components/BengaluruMap';
import { StatusBadge } from '../../components/StatusBadges';
import { LoadingBlock, ErrorBanner, EmptyBlock } from '../../components/StateFeedback';
import api from '../../api/client';
import { useSocket } from '../../context/SocketContext';
import { formatLocationSourceLabel, haversineDistanceKm } from '../../utils/geo';

const STEPS = ['PENDING', 'APPROVED', 'ALLOCATED', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED'];

export default function TrackDeliveryPage() {
  const { socket } = useSocket() || {};
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDeliveries = useCallback(async () => {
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
    loadDeliveries();
  }, [loadDeliveries]);

  useEffect(() => {
    if (!socket) return;
    socket.on('delivery:updated', loadDeliveries);
    socket.on('workflow:completed', loadDeliveries);
    return () => {
      socket.off('delivery:updated', loadDeliveries);
      socket.off('workflow:completed', loadDeliveries);
    };
  }, [socket, loadDeliveries]);

  return (
    <DashboardLayout
      title="Track Relief Delivery"
      subtitle="Emergency location, assigned warehouse, vehicle & simulated route progress"
    >
      <div className="rounded-xl bg-slate-900/70 border border-slate-800 px-4 py-2.5 flex items-center gap-2 text-xs text-slate-300">
        <Info className="w-4 h-4 text-cyan-400 shrink-0" />
        <span>
          Live vehicle GPS tracking is unavailable in this simulation. Distance estimates use straight-line Haversine distance; route times and corridor states are simulated.
        </span>
      </div>

      <BengaluruMap
        deliveries={deliveries}
        warehouses={deliveries.map((d) => d.warehouse).filter(Boolean)}
        emergencies={deliveries
          .map((d) =>
            d.emergency
              ? { ...d.emergency, coordinates: d.destinationCoordinates || d.emergency.coordinates }
              : null
          )
          .filter(Boolean)}
        heightClass="h-[320px]"
      />

      <ErrorBanner message={error} onRetry={loadDeliveries} />
      {loading ? (
        <LoadingBlock label="Loading relief deliveries..." />
      ) : deliveries.length === 0 ? (
        <EmptyBlock
          title="No Relief Deliveries Assigned Yet"
          description="Once an emergency administrator runs AI Coordination on your request, warehouse, vehicle, and route tracking details will appear here."
        />
      ) : (
        <div className="space-y-4">
          {deliveries.map((d) => {
            const currentIdx = STEPS.indexOf(d.status);
            const destCoords = d.destinationCoordinates || d.emergency?.coordinates;
            const straightDist =
              d.estimatedStraightLineDistanceKm ??
              haversineDistanceKm(d.warehouse?.coordinates, destCoords);

            return (
              <div key={d._id} className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-cyan-300">{d.orderNumber}</span>
                      <StatusBadge status={d.status} />
                    </div>
                    <div className="text-sm font-semibold text-white mt-1">
                      {d.emergency?.title || d.destinationName}
                    </div>
                  </div>
                  <div className="text-xs text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-cyan-400" />
                    Simulated ETA: ~{d.estimatedMinutes} min ({new Date(d.estimatedDeliveryTime).toLocaleTimeString()})
                  </div>
                </div>

                {/* Progress stepper */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {STEPS.map((st, idx) => {
                    const reached = idx <= currentIdx;
                    return (
                      <div
                        key={st}
                        className={`px-2.5 py-2 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 ${
                          reached
                            ? 'bg-blue-600/20 border-blue-500/40 text-blue-200'
                            : 'bg-slate-900/50 border-slate-800 text-slate-500'
                        }`}
                      >
                        <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${reached ? 'text-cyan-400' : 'text-slate-600'}`} />
                        <span className="truncate">{st}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs bg-slate-900/60 border border-slate-800 rounded-lg p-3.5">
                  <div className="space-y-1">
                    <div className="text-slate-400 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-orange-400" /> Emergency Destination
                    </div>
                    <div className="font-medium text-white">{d.destinationName}</div>
                    {destCoords ? (
                      <div className="text-[11px] font-mono text-slate-400">
                        {Number(destCoords.lat).toFixed(4)}, {Number(destCoords.lng).toFixed(4)} (
                        {formatLocationSourceLabel(d.emergency?.locationSource)})
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500">Coordinates unavailable</div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="text-slate-400 flex items-center gap-1">
                      <Warehouse className="w-3.5 h-3.5 text-blue-400" /> Selected Warehouse
                    </div>
                    <div className="font-medium text-white">{d.warehouse?.name}</div>
                    <div className="text-slate-400">{d.warehouse?.locationName}</div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-slate-400 flex items-center gap-1">
                      <Truck className="w-3.5 h-3.5 text-emerald-400" /> Assigned Vehicle
                    </div>
                    <div className="font-medium text-white">
                      {d.vehicle?.vehicleId} ({d.vehicle?.type})
                    </div>
                    <div className="text-slate-400">
                      Payload: {d.allocatedSupplies.map((s) => `${s.quantity} ${s.item}`).join(', ')}
                    </div>
                    <div className="text-[10px] text-slate-500">Live vehicle GPS unavailable</div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-slate-400 flex items-center gap-1">
                      <Route className="w-3.5 h-3.5 text-cyan-400" /> Distance &amp; Route
                    </div>
                    <div className="font-medium text-white">
                      {straightDist !== null
                        ? `${straightDist} km straight-line`
                        : 'Distance unavailable'}
                    </div>
                    <div className="text-slate-400 flex items-center gap-2 flex-wrap">
                      <span>Sim. route: {d.routeSummary?.distanceKm} km</span>
                      <StatusBadge status={d.routeSummary?.roadCondition} />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
