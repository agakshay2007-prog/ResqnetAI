import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Send, Plus, Trash2, MapPin, Crosshair, AlertCircle, Save, WifiOff, PhoneCall } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import LocationPickerMap from '../../components/LocationPickerMap';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { isValidLatLng, mapGeolocationError } from '../../utils/geo';
import {
  OFFLINE_STATUSES,
  getOfflineEmergency,
  saveOfflineEmergency,
  updateOfflineRecordStatus
} from '../../utils/offlineDb';

const CATEGORIES = [
  'Flood',
  'Fire',
  'Road Accident',
  'Medical Emergency',
  'Food Shortage',
  'Water Shortage',
  'Infrastructure Emergency',
  'Other Disaster'
];

const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

const LOCATIONS = {
  'Electronic City': { lat: 12.8452, lng: 77.6602 },
  Whitefield: { lat: 12.9698, lng: 77.75 },
  Marathahalli: { lat: 12.9591, lng: 77.6974 },
  Sarjapur: { lat: 12.8628, lng: 77.7866 },
  Koramangala: { lat: 12.9352, lng: 77.6245 },
  Bommanahalli: { lat: 12.9081, lng: 77.624 },
  'HSR Layout': { lat: 12.9121, lng: 77.6446 },
  Indiranagar: { lat: 12.9784, lng: 77.6408 }
};

const SUPPLY_OPTIONS = [
  { item: 'Drinking Water', unit: 'liters' },
  { item: 'Food Packets', unit: 'packets' },
  { item: 'Medical Kits', unit: 'kits' },
  { item: 'Blankets', unit: 'units' },
  { item: 'First Aid Kits', unit: 'kits' }
];

export default function ReportEmergencyPage() {
  const { user } = useAuth();
  const { isOnline, refreshDrafts } = useNetwork();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const draftIdParam = searchParams.get('draftId');
  const idempotencyRef = useRef(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `idem_${crypto.randomUUID().replace(/-/g, '')}`
      : `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Flood',
    severity: 'HIGH',
    locationName: 'Electronic City',
    affectedPeople: 20,
    contactInfo: user?.phone || '+91-98450-11223'
  });

  const [locationState, setLocationState] = useState({
    latitude: LOCATIONS['Electronic City'].lat,
    longitude: LOCATIONS['Electronic City'].lng,
    locationSource: 'MANUAL',
    locationAccuracy: null,
    confirmed: false
  });
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');

  const [supplies, setSupplies] = useState([
    { item: 'Drinking Water', quantity: 40, unit: 'liters' },
    { item: 'Food Packets', quantity: 20, unit: 'packets' }
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState(null);

  useEffect(() => {
    let active = true;
    const loadDraft = async () => {
      if (!draftIdParam || !user?._id) return;
      const draft = await getOfflineEmergency(user._id, draftIdParam);
      if (!active) return;
      if (!draft) {
        addToast('Offline draft not found for your account.', 'warning');
        return;
      }
      setEditingDraftId(draft.localId);
      if (draft.idempotencyKey) {
        idempotencyRef.current = draft.idempotencyKey;
      }
      setForm({
        title: draft.title || '',
        description: draft.description || '',
        category: draft.category || 'Flood',
        severity: draft.severity || 'HIGH',
        locationName: draft.locationName || 'Electronic City',
        affectedPeople: draft.affectedPeople || 1,
        contactInfo: draft.contactInfo || user?.phone || '+91-98450-11223'
      });
      if (isValidLatLng(draft.latitude, draft.longitude)) {
        setLocationState({
          latitude: draft.latitude,
          longitude: draft.longitude,
          locationSource: draft.locationSource || 'MANUAL',
          locationAccuracy: draft.locationAccuracy ?? null,
          confirmed: true
        });
      }
      if (Array.isArray(draft.requiredSupplies) && draft.requiredSupplies.length > 0) {
        setSupplies(draft.requiredSupplies);
      }
    };
    loadDraft();
    return () => {
      active = false;
    };
  }, [draftIdParam, user?._id, user?.phone, addToast]);

  const handleZoneChange = (zone) => {
    setForm((f) => ({ ...f, locationName: zone }));
    const preset = LOCATIONS[zone];
    if (preset) {
      setLocationState({
        latitude: preset.lat,
        longitude: preset.lng,
        locationSource: 'MANUAL',
        locationAccuracy: null,
        confirmed: false
      });
    }
  };

  const handleDetectGps = () => {
    setGpsError('');
    if (!navigator?.geolocation) {
      const msg = 'Geolocation is not supported by this browser. Click on the map or enter coordinates manually.';
      setGpsError(msg);
      addToast(msg, 'warning');
      return;
    }

    setDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = pos.coords.accuracy ? Math.round(pos.coords.accuracy) : null;

        setLocationState({
          latitude: lat,
          longitude: lng,
          locationSource: 'GPS',
          locationAccuracy: acc,
          confirmed: false
        });
        setDetectingGps(false);
        addToast(`GPS location detected (${lat.toFixed(4)}, ${lng.toFixed(4)}). Please confirm on map.`, 'success');
      },
      (err) => {
        const msg = mapGeolocationError(err);
        setGpsError(msg);
        setDetectingGps(false);
        addToast(msg, 'warning');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const addSupplyRow = () => {
    const unused = SUPPLY_OPTIONS.find((opt) => !supplies.some((s) => s.item === opt.item));
    const pick = unused || SUPPLY_OPTIONS[0];
    setSupplies([...supplies, { item: pick.item, quantity: 10, unit: pick.unit }]);
  };

  const updateSupply = (idx, field, val) => {
    setSupplies((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (field === 'item') {
          const found = SUPPLY_OPTIONS.find((o) => o.item === val);
          return { ...row, item: val, unit: found?.unit || 'units' };
        }
        return { ...row, [field]: Number(val) };
      })
    );
  };

  const removeSupply = (idx) => {
    if (supplies.length === 1) return;
    setSupplies((prev) => prev.filter((_, i) => i !== idx));
  };

  const fillElectronicCityPreset = () => {
    setForm({
      title: 'Electronic City Flood — Stranded Residents Need Water & Food',
      description:
        'Flood reported in Electronic City Phase 1 due to heavy stormwater overflow. 20 residents stranded on ground floor require drinking water, food packets, and medical supplies.',
      category: 'Flood',
      severity: 'HIGH',
      locationName: 'Electronic City',
      affectedPeople: 20,
      contactInfo: user?.phone || '+91-98450-11223'
    });
    setLocationState({
      latitude: LOCATIONS['Electronic City'].lat,
      longitude: LOCATIONS['Electronic City'].lng,
      locationSource: 'MANUAL',
      locationAccuracy: null,
      confirmed: true
    });
    setSupplies([
      { item: 'Drinking Water', quantity: 50, unit: 'liters' },
      { item: 'Food Packets', quantity: 20, unit: 'packets' },
      { item: 'Medical Kits', quantity: 5, unit: 'kits' }
    ]);
  };

  const fillShortfallPreset = () => {
    setForm({
      title: 'Sarjapur Major Medical Surge — Stock Shortfall Simulation',
      description:
        'Simulated mass-casualty drill requiring 5,000 Medical Kits exceeding current warehouse inventory to demonstrate Supply Management Agent failure handling.',
      category: 'Medical Emergency',
      severity: 'CRITICAL',
      locationName: 'Sarjapur',
      affectedPeople: 250,
      contactInfo: user?.phone || '+91-98450-11223'
    });
    setLocationState({
      latitude: LOCATIONS.Sarjapur.lat,
      longitude: LOCATIONS.Sarjapur.lng,
      locationSource: 'MANUAL',
      locationAccuracy: null,
      confirmed: true
    });
    setSupplies([{ item: 'Medical Kits', quantity: 5000, unit: 'kits' }]);
  };

  const buildReportPayload = () => {
    const lat = Number(locationState.latitude);
    const lng = Number(locationState.longitude);
    const hasCoords = isValidLatLng(lat, lng);
    return {
      ...form,
      coordinates: hasCoords ? { lat, lng } : undefined,
      latitude: hasCoords ? lat : undefined,
      longitude: hasCoords ? lng : undefined,
      locationSource: locationState.locationSource,
      locationAccuracy: locationState.locationAccuracy,
      requiredSupplies: supplies
    };
  };

  const handleSaveOffline = async (targetStatus) => {
    if (!user?._id) {
      addToast('Sign in required before saving offline reports.', 'error');
      return;
    }
    if (
      targetStatus === OFFLINE_STATUSES.PENDING_SYNC &&
      !isValidLatLng(locationState.latitude, locationState.longitude)
    ) {
      addToast('Please provide valid Latitude (-90..90) and Longitude (-180..180).', 'error');
      return;
    }
    setSavingDraft(true);
    try {
      const saved = await saveOfflineEmergency({
        userId: user._id,
        userEmail: user.email,
        existingLocalId: editingDraftId,
        payload: buildReportPayload(),
        status: targetStatus
      });
      setEditingDraftId(saved.localId);
      idempotencyRef.current = saved.idempotencyKey;
      await refreshDrafts();
      if (targetStatus === OFFLINE_STATUSES.PENDING_SYNC) {
        addToast(
          'Emergency report queued locally (PENDING_SYNC). It has NOT reached administrators yet — confirm sync once online.',
          'warning'
        );
        navigate('/citizen/requests');
      } else {
        addToast('Incomplete emergency draft saved locally in IndexedDB.', 'success');
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isOnline) {
      await handleSaveOffline(OFFLINE_STATUSES.PENDING_SYNC);
      return;
    }
    if (!isValidLatLng(locationState.latitude, locationState.longitude)) {
      addToast('Please provide valid Latitude (-90..90) and Longitude (-180..180).', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post('/emergencies', {
        ...buildReportPayload(),
        idempotencyKey: idempotencyRef.current
      });
      if (editingDraftId && user?._id) {
        await updateOfflineRecordStatus(user._id, editingDraftId, {
          status: OFFLINE_STATUSES.SUBMITTED,
          lastError: null,
          serverEmergencyId: data.emergency._id,
          syncedAt: new Date().toISOString()
        });
        await refreshDrafts();
      }
      addToast(
        `Emergency reported! AI Detection classified priority as ${data.emergency.priority}`,
        'success'
      );
      navigate('/citizen/requests');
    } catch (err) {
      if (err.isNetworkError && user?._id) {
        try {
          await saveOfflineEmergency({
            userId: user._id,
            userEmail: user.email,
            existingLocalId: editingDraftId,
            payload: buildReportPayload(),
            status: OFFLINE_STATUSES.PENDING_SYNC
          });
          await refreshDrafts();
          addToast(
            'Connection dropped! Saved report safely to your offline queue (NOT yet sent to server).',
            'warning'
          );
          navigate('/citizen/requests');
          return;
        } catch (offlineErr) {
          addToast(offlineErr.message, 'error');
        }
      }
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout
      title="Report Emergency"
      subtitle="Submit a disaster relief request with GPS or map-pinned coordinates"
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={fillElectronicCityPreset}
            className="px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-medium hover:bg-cyan-500/25"
          >
            Fill Electronic City Flood Demo
          </button>
          <button
            type="button"
            onClick={fillShortfallPreset}
            className="px-3 py-1.5 rounded-lg bg-orange-500/15 border border-orange-500/35 text-orange-300 text-xs font-medium hover:bg-orange-500/25"
          >
            Simulate Stock Shortfall
          </button>
        </div>
      }
    >
      <form
        onSubmit={handleSubmit}
        className="max-w-3xl bg-[#0B1120] border border-slate-800 rounded-xl p-6 space-y-5"
      >
        {!isOnline && (
          <div className="p-3.5 rounded-lg bg-amber-950/50 border border-amber-500/40 text-xs text-amber-200 space-y-1.5">
            <div className="font-semibold flex items-center gap-2 text-amber-100">
              <WifiOff className="w-4 h-4 text-amber-400" />
              Offline Drafting Mode Active — Local Zone Coordinates Cached
            </div>
            <p className="text-amber-200/90 leading-relaxed">
              Your report and coordinates can be saved safely in this browser&apos;s IndexedDB queue.
              Offline reports have <strong className="underline">NOT reached emergency administrators</strong> yet.
            </p>
            <div className="flex items-center gap-1.5 text-red-200 font-medium pt-0.5">
              <PhoneCall className="w-3.5 h-3.5 text-red-400" />
              If life is in immediate danger, do not wait for internet sync — call 112 directly.
            </div>
          </div>
        )}
        {editingDraftId && (
          <div className="px-3 py-2 rounded-lg bg-blue-950/40 border border-blue-500/35 text-xs text-blue-200">
            Editing locally saved draft <span className="font-mono">{editingDraftId}</span>
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Emergency Title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Flood waterlogging in Electronic City Phase 1"
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Emergency Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Reported Severity</label>
            <select
              value={form.severity}
              onChange={(e) => setForm({ ...form, severity: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                Affected Area / Locality
              </span>
            </label>
            <select
              value={form.locationName}
              onChange={(e) => handleZoneChange(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              {Object.keys(LOCATIONS).map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Affected People</label>
              <input
                type="number"
                min={1}
                required
                value={form.affectedPeople}
                onChange={(e) => setForm({ ...form, affectedPeople: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Contact Phone</label>
              <input
                type="text"
                required
                value={form.contactInfo}
                onChange={(e) => setForm({ ...form, contactInfo: e.target.value })}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Interactive GPS & Map Location Picker */}
          <div className="sm:col-span-2 space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-200">
                  Emergency Coordinates (Optional GPS or Map Pin)
                </div>
                <div className="text-[11px] text-slate-400">
                  Location is only requested when you click Detect My Current Location.
                </div>
              </div>
              <button
                type="button"
                onClick={handleDetectGps}
                disabled={detectingGps}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold disabled:opacity-50"
              >
                <Crosshair className="w-3.5 h-3.5" />
                {detectingGps ? 'Detecting GPS...' : 'Detect My Current Location'}
              </button>
            </div>

            {gpsError && (
              <div className="p-3 rounded-lg bg-orange-950/50 border border-orange-500/40 text-xs text-orange-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                <span>{gpsError}</span>
              </div>
            )}

            <LocationPickerMap
              latitude={locationState.latitude}
              longitude={locationState.longitude}
              locationSource={locationState.locationSource}
              locationAccuracy={locationState.locationAccuracy}
              confirmed={locationState.confirmed}
              onChange={(next) => setLocationState({ ...next, confirmed: false })}
              onConfirm={() => setLocationState((s) => ({ ...s, confirmed: true }))}
              heightClass="h-56"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Situation Description
            </label>
            <textarea
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe hazards, trapped individuals, accessibility issues, and urgent needs..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* Required Supplies */}
        <div className="space-y-3 pt-2 border-t border-slate-800">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
              Required Essential Supplies
            </label>
            <button
              type="button"
              onClick={addSupplyRow}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300"
            >
              <Plus className="w-3.5 h-3.5" /> Add Supply
            </button>
          </div>

          <div className="space-y-2">
            {supplies.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={row.item}
                  onChange={(e) => updateSupply(idx, 'item', e.target.value)}
                  className="col-span-6 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                >
                  {SUPPLY_OPTIONS.map((opt) => (
                    <option key={opt.item} value={opt.item}>
                      {opt.item}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  required
                  value={row.quantity}
                  onChange={(e) => updateSupply(idx, 'quantity', e.target.value)}
                  className="col-span-3 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                />
                <span className="col-span-2 text-xs text-slate-400">{row.unit}</span>
                <button
                  type="button"
                  onClick={() => removeSupply(idx)}
                  disabled={supplies.length === 1}
                  className="col-span-1 p-2 text-slate-400 hover:text-red-400 disabled:opacity-30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={submitting || savingDraft}
            className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg disabled:opacity-50 text-white text-sm font-semibold transition-colors ${
              isOnline ? 'bg-orange-600 hover:bg-orange-500' : 'bg-amber-600 hover:bg-amber-500'
            }`}
          >
            {isOnline ? <Send className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            {submitting || savingDraft
              ? 'Processing...'
              : isOnline
                ? 'Submit Emergency Request'
                : 'Queue Offline (Pending Sync)'}
          </button>

          <button
            type="button"
            disabled={submitting || savingDraft}
            onClick={() => handleSaveOffline(OFFLINE_STATUSES.DRAFT)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-50 text-slate-200 text-xs font-semibold transition-colors"
          >
            <Save className="w-4 h-4 text-cyan-400" />
            Save Incomplete Draft
          </button>
        </div>
      </form>
    </DashboardLayout>
  );
}
