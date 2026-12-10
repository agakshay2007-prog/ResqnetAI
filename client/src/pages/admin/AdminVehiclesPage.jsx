import React, { useEffect, useState, useCallback } from 'react';
import { Truck, Plus } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { StatusBadge } from '../../components/StatusBadges';
import { LoadingBlock, ErrorBanner } from '../../components/StateFeedback';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';

const VEHICLE_TYPES = ['Mini Truck', 'Delivery Van', 'Emergency Vehicle'];

export default function AdminVehiclesPage() {
  const { addToast } = useToast();
  const [vehicles, setVehicles] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    vehicleId: '',
    name: '',
    type: 'Delivery Van',
    capacityUnits: 250,
    currentLocationName: 'Electronic City',
    homeWarehouse: ''
  });

  const load = useCallback(async () => {
    setError('');
    try {
      const [vRes, wRes] = await Promise.all([api.get('/vehicles'), api.get('/warehouses')]);
      setVehicles(vRes.data.vehicles || []);
      setWarehouses(wRes.data.warehouses || []);
      setForm((f) =>
        !f.homeWarehouse && wRes.data.warehouses?.length ? { ...f, homeWarehouse: wRes.data.warehouses[0]._id } : f
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/vehicles', form);
      addToast('Vehicle added to fleet', 'success');
      setForm((f) => ({ ...f, vehicleId: '', name: '' }));
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const setVehicleState = async (v, assignmentStatus) => {
    try {
      await api.patch(`/vehicles/${v._id}`, { assignmentStatus });
      addToast(`${v.vehicleId} set to ${assignmentStatus}`, 'info');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <DashboardLayout
      title="Vehicle Management"
      subtitle="Manage simulated disaster response vehicles, capacities, and availability"
    >
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingBlock label="Loading simulated fleet..." />
      ) : (
        <>
      <form
        onSubmit={handleCreate}
        className="rounded-xl bg-[#0B1120] border border-slate-800 p-4 grid sm:grid-cols-6 gap-3 items-end"
      >
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Vehicle ID</label>
          <input
            type="text"
            required
            value={form.vehicleId}
            onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
            placeholder="RESQ-VH-08"
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Unit Name</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="HSR Rapid Van"
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Category</label>
          <select
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          >
            {VEHICLE_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Capacity (Units)</label>
          <input
            type="number"
            min={50}
            value={form.capacityUnits}
            onChange={(e) => setForm({ ...form, capacityUnits: Number(e.target.value) })}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Home Hub</label>
          <select
            value={form.homeWarehouse}
            onChange={(e) => setForm({ ...form, homeWarehouse: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          >
            {warehouses.map((w) => (
              <option key={w._id} value={w._id}>{w.name}</option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" /> Add Vehicle
        </button>
      </form>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {vehicles.map((v) => (
          <div key={v._id} className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <Truck className="w-5 h-5 text-emerald-400" />
                <div>
                  <div className="font-mono font-bold text-white text-sm">{v.vehicleId}</div>
                  <div className="text-xs text-slate-400">{v.name}</div>
                </div>
              </div>
              <StatusBadge status={v.assignmentStatus} />
            </div>

            <div className="text-xs text-slate-300 space-y-1">
              <div>Type: <b>{v.type}</b> · Capacity: <b>{v.capacityUnits}</b> units</div>
              <div>Location (Simulated): {v.currentLocationName}</div>
              <div>Home Hub: {v.homeWarehouse?.name || 'Central Fleet'}</div>
              {v.assignedEmergency && (
                <div className="text-cyan-300">Assigned to: {v.assignedEmergency.title}</div>
              )}
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-800">
              {v.assignmentStatus !== 'AVAILABLE' && (
                <button
                  onClick={() => setVehicleState(v, 'AVAILABLE')}
                  className="px-2.5 py-1 rounded bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs"
                >
                  Release to Available
                </button>
              )}
              {v.assignmentStatus === 'AVAILABLE' && (
                <button
                  onClick={() => setVehicleState(v, 'MAINTENANCE')}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                >
                  Set Maintenance
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
        </>
      )}
    </DashboardLayout>
  );
}
