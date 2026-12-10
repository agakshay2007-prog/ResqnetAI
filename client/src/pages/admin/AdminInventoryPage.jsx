import React, { useEffect, useState, useCallback } from 'react';
import { Package, Plus, Save, Trash2, History } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { LoadingBlock, ErrorBanner } from '../../components/StateFeedback';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';

const ITEMS = ['Drinking Water', 'Food Packets', 'Medical Kits', 'Blankets', 'First Aid Kits'];

export default function AdminInventoryPage() {
  const { addToast } = useToast();
  const [inventory, setInventory] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [editValues, setEditValues] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newStock, setNewStock] = useState({
    warehouse: '',
    itemName: 'Drinking Water',
    quantity: 200,
    minThreshold: 50
  });

  const load = useCallback(async () => {
    setError('');
    try {
      const [invRes, whRes, txRes] = await Promise.all([
        api.get('/inventory'),
        api.get('/warehouses'),
        api.get('/inventory/transactions')
      ]);
      const list = invRes.data.inventory || [];
      setInventory(list);
      setWarehouses(whRes.data.warehouses || []);
      setTransactions(txRes.data.transactions || []);
      setNewStock((s) =>
        !s.warehouse && whRes.data.warehouses?.length ? { ...s, warehouse: whRes.data.warehouses[0]._id } : s
      );
      const vals = {};
      list.forEach((i) => {
        vals[i._id] = i.quantity;
      });
      setEditValues(vals);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveRow = async (id) => {
    try {
      await api.patch(`/inventory/${id}`, { quantity: Number(editValues[id]) });
      addToast('Inventory quantity updated', 'success');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDeleteRow = async (row) => {
    try {
      await api.delete(`/inventory/${row._id}`);
      addToast(`${row.itemName} removed from ${row.warehouse?.name}`, 'info');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleUpsert = async (e) => {
    e.preventDefault();
    try {
      await api.post('/inventory', newStock);
      addToast('Supply stock saved for warehouse', 'success');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <DashboardLayout
      title="Inventory Management"
      subtitle="Monitor and replenish essential supplies across all Bengaluru relief warehouses"
    >
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingBlock label="Loading cross-warehouse inventory..." />
      ) : (
        <>
      <form
        onSubmit={handleUpsert}
        className="rounded-xl bg-[#0B1120] border border-slate-800 p-4 grid sm:grid-cols-5 gap-3 items-end"
      >
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Warehouse</label>
          <select
            value={newStock.warehouse}
            onChange={(e) => setNewStock({ ...newStock, warehouse: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          >
            {warehouses.map((w) => (
              <option key={w._id} value={w._id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Supply Item</label>
          <select
            value={newStock.itemName}
            onChange={(e) => setNewStock({ ...newStock, itemName: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          >
            {ITEMS.map((i) => (
              <option key={i} value={i}>{i}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Quantity</label>
          <input
            type="number"
            min={0}
            value={newStock.quantity}
            onChange={(e) => setNewStock({ ...newStock, quantity: Number(e.target.value) })}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Min Threshold</label>
          <input
            type="number"
            min={0}
            value={newStock.minThreshold}
            onChange={(e) => setNewStock({ ...newStock, minThreshold: Number(e.target.value) })}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" /> Add / Set Stock
        </button>
      </form>

      <div className="rounded-xl bg-[#0B1120] border border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/70 text-slate-400 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Warehouse</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Quantity</th>
                <th className="px-4 py-3 text-right">Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {inventory.map((row) => {
                const isLow = row.quantity <= row.minThreshold;
                return (
                  <tr key={row._id} className="hover:bg-slate-900/40">
                    <td className="px-4 py-3 font-medium text-white flex items-center gap-2">
                      <Package className="w-4 h-4 text-blue-400" />
                      {row.itemName}
                    </td>
                    <td className="px-4 py-3 text-slate-300">{row.warehouse?.name}</td>
                    <td className="px-4 py-3 text-slate-400">{row.category}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          isLow
                            ? 'bg-orange-500/15 text-orange-300 border border-orange-500/35'
                            : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                        }`}
                      >
                        {isLow ? 'LOW STOCK' : 'HEALTHY'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          value={editValues[row._id] ?? row.quantity}
                          onChange={(e) => setEditValues({ ...editValues, [row._id]: e.target.value })}
                          className="w-24 px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-white font-mono"
                        />
                        <span className="text-slate-400">{row.unit}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() => handleSaveRow(row._id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-blue-600 text-slate-200 hover:text-white transition-colors"
                      >
                        <Save className="w-3.5 h-3.5" /> Save
                      </button>
                      <button
                        onClick={() => handleDeleteRow(row)}
                        title="Remove item safely"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/30 text-red-300 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inventory Transaction Audit Trail */}
      <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
        <h2 className="font-semibold text-sm text-white flex items-center gap-2">
          <History className="w-4 h-4 text-cyan-400" />
          Inventory Activity &amp; Allocation History
        </h2>
        {transactions.length === 0 ? (
          <div className="text-xs text-slate-400 py-4">No stock transactions recorded yet in this session.</div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {transactions.map((tx) => (
              <div
                key={tx._id}
                className="px-3 py-2 rounded-lg bg-slate-900/60 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono text-[11px] text-cyan-300 mr-2">{tx.type}</span>
                  <span className="font-medium text-white">{tx.itemName}</span>
                  <span className="text-slate-400"> · {tx.warehouse?.name}</span>
                  {tx.note && <div className="text-[11px] text-slate-400 mt-0.5">{tx.note}</div>}
                </div>
                <div className="text-right font-mono">
                  <span className={tx.delta >= 0 ? 'text-emerald-300' : 'text-orange-300'}>
                    {tx.delta >= 0 ? `+${tx.delta}` : tx.delta} {tx.unit}
                  </span>
                  <div className="text-[10px] text-slate-500">
                    {tx.quantityBefore} → {tx.quantityAfter} · {new Date(tx.createdAt).toLocaleTimeString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
        </>
      )}
    </DashboardLayout>
  );
}
