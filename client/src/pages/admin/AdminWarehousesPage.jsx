import React, { useEffect, useState, useCallback } from 'react';
import { Warehouse, Plus, MapPin, Pencil, X } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import LocationPickerMap from '../../components/LocationPickerMap';
import { StatusBadge } from '../../components/StatusBadges';
import { LoadingBlock, ErrorBanner } from '../../components/StateFeedback';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { isValidLatLng, formatLocationSourceLabel } from '../../utils/geo';

const ZONES = {
  'Electronic City': { lat: 12.8452, lng: 77.6602 },
  Whitefield: { lat: 12.9698, lng: 77.75 },
  Koramangala: { lat: 12.9352, lng: 77.6245 },
  Bommanahalli: { lat: 12.9081, lng: 77.624 },
  'HSR Layout': { lat: 12.9121, lng: 77.6446 },
  Sarjapur: { lat: 12.8628, lng: 77.7866 },
  Marathahalli: { lat: 12.9591, lng: 77.6974 },
  Indiranagar: { lat: 12.9784, lng: 77.6408 }
};

export default function AdminWarehousesPage() {
  const { addToast } = useToast();
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    code: '',
    locationName: 'HSR Layout',
    latitude: ZONES['HSR Layout'].lat,
    longitude: ZONES['HSR Layout'].lng,
    locationSource: 'MANUAL',
    capacityUnits: 5000,
    contactPhone: '+91-80-4100-1099'
  });

  const [editingWh, setEditingWh] = useState(null);
  const [editCoords, setEditCoords] = useState({
    latitude: 12.9121,
    longitude: 77.6446,
    locationSource: 'MAP_SELECTION'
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

  const handleZoneChange = (zone) => {
    const preset = ZONES[zone];
    setForm((f) => ({
      ...f,
      locationName: zone,
      latitude: preset ? preset.lat : f.latitude,
      longitude: preset ? preset.lng : f.longitude,
      locationSource: 'MANUAL'
    }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!isValidLatLng(form.latitude, form.longitude)) {
      addToast('Invalid coordinates (-90..90, -180..180).', 'error');
      return;
    }
    try {
      await api.post('/warehouses', {
        ...form,
        coordinates: { lat: Number(form.latitude), lng: Number(form.longitude) },
        latitude: Number(form.latitude),
        longitude: Number(form.longitude)
      });
      addToast('Warehouse created successfully', 'success');
      setForm({
        name: '',
        code: '',
        locationName: 'HSR Layout',
        latitude: ZONES['HSR Layout'].lat,
        longitude: ZONES['HSR Layout'].lng,
        locationSource: 'MANUAL',
        capacityUnits: 5000,
        contactPhone: '+91-80-4100-1099'
      });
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

  const openEditLocation = (wh) => {
    setEditingWh(wh);
    setEditCoords({
      latitude: wh.coordinates?.lat ?? 12.915,
      longitude: wh.coordinates?.lng ?? 77.66,
      locationSource: wh.locationSource || 'MAP_SELECTION'
    });
  };

  const saveEditLocation = async (e) => {
    e.preventDefault();
    if (!editingWh || !isValidLatLng(editCoords.latitude, editCoords.longitude)) {
      addToast('Please provide valid Latitude (-90..90) and Longitude (-180..180).', 'error');
      return;
    }
    try {
      await api.patch(`/warehouses/${editingWh._id}`, {
        coordinates: { lat: Number(editCoords.latitude), lng: Number(editCoords.longitude) },
        latitude: Number(editCoords.latitude),
        longitude: Number(editCoords.longitude),
        locationSource: editCoords.locationSource
      });
      addToast(`Updated coordinates for ${editingWh.name}`, 'success');
      setEditingWh(null);
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <DashboardLayout
      title="Warehouse Management"
      subtitle="Manage Bengaluru emergency supply hubs, coordinates, and operational status"
    >
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingBlock label="Loading Bengaluru relief warehouses..." />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreate}
            className="lg:col-span-5 rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-4 h-fit"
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
                  onChange={(e) => handleZoneChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                >
                  {Object.keys(ZONES).map((z) => (
                    <option key={z} value={z}>{z}</option>
                  ))}
                </select>
              </div>
            </div>

            <LocationPickerMap
              latitude={form.latitude}
              longitude={form.longitude}
              locationSource={form.locationSource}
              onChange={(next) =>
                setForm((f) => ({
                  ...f,
                  latitude: next.latitude,
                  longitude: next.longitude,
                  locationSource: next.locationSource
                }))
              }
              heightClass="h-44"
            />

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

          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4 h-fit">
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
                    <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>
                      {wh.locationName} ({Number(wh.coordinates?.lat).toFixed(4)},{' '}
                      {Number(wh.coordinates?.lng).toFixed(4)})
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    Source: {formatLocationSourceLabel(wh.locationSource || (wh.isSimulated ? 'SEEDED' : 'MANUAL'))}
                  </div>
                  <div>Manager: {wh.manager?.name || 'Admin Assigned'}</div>
                  <div>
                    Stock On Hand: <b className="text-white">{wh.inventorySummary?.totalUnits ?? 0}</b> units (
                    {wh.inventorySummary?.itemCount ?? 0} items)
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => toggleStatus(wh)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                  >
                    Cycle Status
                  </button>
                  <button
                    onClick={() => openEditLocation(wh)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/35 text-xs text-blue-300"
                  >
                    <Pencil className="w-3 h-3" /> Edit Location
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Edit Warehouse Coordinates Modal */}
      {editingWh && (
        <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={saveEditLocation}
            className="bg-[#0B1120] border border-slate-700 rounded-xl max-w-xl w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-white text-sm">
                  Update Coordinates — {editingWh.name}
                </h3>
                <p className="text-xs text-slate-400">
                  Pin exact warehouse coordinates on OpenStreetMap or enter values manually.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingWh(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <LocationPickerMap
              latitude={editCoords.latitude}
              longitude={editCoords.longitude}
              locationSource={editCoords.locationSource}
              onChange={(next) =>
                setEditCoords({
                  latitude: next.latitude,
                  longitude: next.longitude,
                  locationSource: next.locationSource
                })
              }
              heightClass="h-64"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingWh(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
              >
                Save Warehouse Coordinates
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardLayout>
  );
}
