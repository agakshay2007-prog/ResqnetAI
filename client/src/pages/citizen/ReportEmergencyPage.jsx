import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Send, Plus, Trash2, MapPin } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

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
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Flood',
    severity: 'HIGH',
    locationName: 'Electronic City',
    affectedPeople: 20,
    contactInfo: user?.phone || '+91-98450-11223'
  });

  const [supplies, setSupplies] = useState([
    { item: 'Drinking Water', quantity: 40, unit: 'liters' },
    { item: 'Food Packets', quantity: 20, unit: 'packets' }
  ]);

  const [submitting, setSubmitting] = useState(false);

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
    setSupplies([{ item: 'Medical Kits', quantity: 5000, unit: 'kits' }]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const coords = LOCATIONS[form.locationName] || LOCATIONS['Electronic City'];
      const { data } = await api.post('/emergencies', {
        ...form,
        coordinates: coords,
        requiredSupplies: supplies
      });
      addToast(
        `Emergency reported! AI Detection classified priority as ${data.emergency.priority}`,
        'success'
      );
      navigate('/citizen/requests');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout
      title="Report Emergency"
      subtitle="Submit a disaster relief request for immediate AI triage and dispatch"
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
                Affected Bengaluru Location (Simulated GPS)
              </span>
            </label>
            <select
              value={form.locationName}
              onChange={(e) => setForm({ ...form, locationName: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              {Object.keys(LOCATIONS).map((loc) => (
                <option key={loc} value={loc}>
                  {loc} ({LOCATIONS[loc].lat.toFixed(3)}, {LOCATIONS[loc].lng.toFixed(3)})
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

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
        >
          <Send className="w-4 h-4" />
          {submitting ? 'Submitting to AI Detection...' : 'Submit Emergency Request'}
        </button>
      </form>
    </DashboardLayout>
  );
}
