import React, { useEffect, useState, useCallback } from 'react';
import { Package, Save, PlusCircle, Trash2 } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { LoadingBlock, ErrorBanner } from '../../components/StateFeedback';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const ITEMS = ['Drinking Water', 'Food Packets', 'Medical Kits', 'Blankets', 'First Aid Kits'];

export default function WarehouseInventoryPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [inventory, setInventory] = useState([]);
  const [quantities, setQuantities] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addItem, setAddItem] = useState({ itemName: 'First Aid Kits', quantity: 50, minThreshold: 25 });

  const load = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get('/inventory');
      const list = data.inventory || [];
      setInventory(list);
      const map = {};
      list.forEach((i) => {
        map[i._id] = i.quantity;
      });
      setQuantities(map);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const updateRow = async (id) => {
    try {
      await api.patch(`/inventory/${id}`, { quantity: Number(quantities[id]) });
      addToast('Stock updated successfully', 'success');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const quickAdd = async (id, delta) => {
    try {
      await api.patch(`/inventory/${id}`, { delta });
      addToast(`Adjusted stock by ${delta >= 0 ? `+${delta}` : delta}`, 'success');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const removeRow = async (item) => {
    try {
      await api.delete(`/inventory/${item._id}`);
      addToast(`${item.itemName} removed from hub inventory`, 'info');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleUpsert = async (e) => {
    e.preventDefault();
    if (!user?.assignedWarehouse?._id) {
      addToast('No assigned warehouse linked to this manager account.', 'error');
      return;
    }
    try {
      await api.post('/inventory', {
        warehouse: user.assignedWarehouse._id,
        ...addItem
      });
      addToast('Warehouse inventory updated', 'success');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <DashboardLayout
      title="Inventory Updates"
      subtitle={`Manage stock quantities for ${user?.assignedWarehouse?.name || 'assigned warehouse'}`}
    >
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingBlock label="Loading warehouse inventory..." />
      ) : (
        <>
      <form
        onSubmit={handleUpsert}
        className="rounded-xl bg-[#0B1120] border border-slate-800 p-4 grid sm:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Supply Item</label>
          <select
            value={addItem.itemName}
            onChange={(e) => setAddItem({ ...addItem, itemName: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          >
            {ITEMS.map((i) => (
              <option key={i} value={i}>{i}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Set Quantity</label>
          <input
            type="number"
            min={0}
            value={addItem.quantity}
            onChange={(e) => setAddItem({ ...addItem, quantity: Number(e.target.value) })}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Min Threshold</label>
          <input
            type="number"
            min={0}
            value={addItem.minThreshold}
            onChange={(e) => setAddItem({ ...addItem, minThreshold: Number(e.target.value) })}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
        >
          <PlusCircle className="w-3.5 h-3.5" /> Add / Update Item
        </button>
      </form>

      <div className="space-y-3">
        {inventory.map((item) => (
          <div
            key={item._id}
            className="rounded-xl bg-[#0B1120] border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3">
              <Package className="w-5 h-5 text-blue-400" />
              <div>
                <div className="font-semibold text-white text-sm">{item.itemName}</div>
                <div className="text-xs text-slate-400">
                  {item.warehouse?.name} · Min Threshold: {item.minThreshold} {item.unit}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => quickAdd(item._id, -10)}
                className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-orange-300"
              >
                -10
              </button>
              <button
                onClick={() => quickAdd(item._id, 50)}
                className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300"
              >
                +50
              </button>
              <input
                type="number"
                min={0}
                value={quantities[item._id] ?? item.quantity}
                onChange={(e) => setQuantities({ ...quantities, [item._id]: e.target.value })}
                className="w-24 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white font-mono"
              />
              <span className="text-xs text-slate-400 w-14">{item.unit}</span>
              <button
                onClick={() => updateRow(item._id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" /> Save
              </button>
              <button
                onClick={() => removeRow(item)}
                title="Remove item safely"
                className="p-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/30 text-red-300"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
        </>
      )}
    </DashboardLayout>
  );
}
