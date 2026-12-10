import React, { useEffect, useState, useCallback } from 'react';
import { Warehouse, Plus, MapPin } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { StatusBadge } from '../../components/StatusBadges';
import { LoadingBlock, ErrorBanner } from '../../components/StateFeedback';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';

export default function AdminWarehousesPage() {
  const { addToast } = useToast();
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    code: '',
    locationName: 'HSR Layout',
    capacityUnits: 5000,
    contactPhone: '+91-80-4100-1099'
  });

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await api.get('/warehouses');
      setWarehouses(res.data.warehouses || []);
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
      await api.post('/warehouses', form);
      addToast('Warehouse created successfully', 'success');
      setForm({ name: '', code: '', locationName: 'HSR Layout', capacityUnits: 5000, contactPhone: '+91-80-4100-1099' });
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const toggleStatus = async (wh) => {
    const next = wh.status === 'OPERATIONAL' ? 'LIMITED' : wh.status === 'LIMITED' ? 'CLOSED' : 'OPERATIONAL';
    try {
      await api.patch(`/warehouses/${wh._id}`, { status: next });
      addToast(`${wh.name} set to ${next}`, 'info');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <DashboardLayout
      title="Warehouse Management"
      subtitle="Manage Bengaluru emergency supply hubs and operational status"
    >
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingBlock label="Loading Bengaluru relief warehouses..." />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-4 rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-4 h-fit"
        >
          <h2 className="font-semibold text-sm text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-blue-400" /> Add Bengaluru Warehouse
          </h2>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Warehouse Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="HSR Sector 2 Supply Hub"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Code</label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="WH-HS05"
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Zone</label>
              <select
                value={form.locationName}
                onChange={(e) => setForm({ ...form, locationName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
              >
                {['Electronic City', 'Whitefield', 'Koramangala', 'Bommanahalli', 'HSR Layout', 'Sarjapur', 'Marathahalli', 'Indiranagar'].map((z) => (
                  <option key={z} value={z}>{z}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Capacity (Units)</label>
            <input
              type="number"
              min={100}
              value={form.capacityUnits}
              onChange={(e) => setForm({ ...form, capacityUnits: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
          >
            Create Warehouse
          </button>
        </form>

        <div className="lg:col-span-8 grid sm:grid-cols-2 gap-4">
          {warehouses.map((wh) => (
            <div key={wh._id} className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Warehouse className="w-5 h-5 text-blue-400" />
                  <div>
                    <div className="font-semibold text-white text-sm">{wh.name}</div>
                    <div className="font-mono text-[11px] text-cyan-300">{wh.code}</div>
                  </div>
                </div>
                <StatusBadge status={wh.status} />
              </div>
              <div className="text-xs text-slate-400 space-y-1">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                  {wh.locationName} ({wh.coordinates?.lat.toFixed(3)}, {wh.coordinates?.lng.toFixed(3)})
                </div>
                <div>Manager: {wh.manager?.name || 'Admin Assigned'}</div>
                <div>
                  Stock On Hand: <b className="text-white">{wh.inventorySummary?.totalUnits ?? 0}</b> units ({wh.inventorySummary?.itemCount ?? 0} items)
                </div>
              </div>
              <button
                onClick={() => toggleStatus(wh)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
              >
                Cycle Operational Status
              </button>
            </div>
          ))}
        </div>
      </div>
      )}
    </DashboardLayout>
  );
}
