import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Warehouse, Package, Truck, AlertTriangle, History } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { StatusBadge } from '../../components/StatusBadges';
import { LoadingBlock, ErrorBanner } from '../../components/StateFeedback';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

export default function WarehouseDashboard() {
  const { user } = useAuth();
  const { socket } = useSocket() || {};
  const [inventory, setInventory] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [invRes, delRes, txRes] = await Promise.all([
        api.get('/inventory'),
        api.get('/deliveries'),
        api.get('/inventory/transactions')
      ]);
      setInventory(invRes.data.inventory || []);
      setDeliveries(delRes.data.deliveries || []);
      setTransactions(txRes.data.transactions || []);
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
    socket.on('inventory:updated', load);
    socket.on('workflow:completed', load);
    socket.on('delivery:updated', load);
    return () => {
      socket.off('inventory:updated', load);
      socket.off('workflow:completed', load);
      socket.off('delivery:updated', load);
    };
  }, [socket, load]);

  const totalUnits = inventory.reduce((s, i) => s + i.quantity, 0);
  const lowStock = inventory.filter((i) => i.quantity <= i.minThreshold);
  const pendingDispatch = deliveries.filter((d) => ['ALLOCATED', 'DISPATCHED'].includes(d.status));

  return (
    <DashboardLayout
      title="Warehouse Operations Hub"
      subtitle={
        user?.assignedWarehouse
          ? `${user.assignedWarehouse.name} (${user.assignedWarehouse.code})`
          : 'Assigned Bengaluru Warehouse Overview'
      }
      actions={
        <Link
          to="/warehouse/inventory"
          className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
        >
          Update Stock
        </Link>
      }
    >
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingBlock label="Loading warehouse hub..." />
      ) : (
        <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Assigned Hub</div>
          <div className="text-base font-bold text-white mt-1 truncate">
            {user?.assignedWarehouse?.name || 'All Hubs'}
          </div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Total Stock On Hand</div>
          <div className="text-2xl font-bold text-cyan-300 mt-1">{totalUnits}</div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-orange-500/30 p-4">
          <div className="text-xs text-orange-300">Low Stock Items</div>
          <div className="text-2xl font-bold text-orange-400 mt-1">{lowStock.length}</div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-blue-500/30 p-4">
          <div className="text-xs text-blue-300">Pending Dispatches</div>
          <div className="text-2xl font-bold text-blue-300 mt-1">{pendingDispatch.length}</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-400" /> Current Hub Stock
            </h2>
            <Link to="/warehouse/inventory" className="text-xs text-blue-400 hover:text-blue-300">
              Manage Stock
            </Link>
          </div>
          <div className="space-y-2">
            {inventory.map((item) => {
              const isLow = item.quantity <= item.minThreshold;
              return (
                <div
                  key={item._id}
                  className={`p-3 rounded-lg border flex items-center justify-between text-xs ${
                    isLow ? 'bg-orange-950/30 border-orange-500/40' : 'bg-slate-900/60 border-slate-800'
                  }`}
                >
                  <div>
                    <div className="font-medium text-white flex items-center gap-1.5">
                      {isLow && <AlertTriangle className="w-3.5 h-3.5 text-orange-400" />}
                      {item.itemName}
                    </div>
                    <div className="text-[11px] text-slate-400">Min threshold: {item.minThreshold}</div>
                  </div>
                  <div className="font-mono font-bold text-sm text-white">
                    {item.quantity} <span className="text-xs font-normal text-slate-400">{item.unit}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm text-white flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-400" /> Assigned Supply Dispatches
            </h2>
            <Link to="/warehouse/requests" className="text-xs text-blue-400 hover:text-blue-300">
              Process Requests
            </Link>
          </div>
          {deliveries.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">No relief orders assigned to this warehouse.</div>
          ) : (
            <div className="space-y-2">
              {deliveries.map((d) => (
                <div key={d._id} className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-cyan-300">{d.orderNumber}</span>
                    <StatusBadge status={d.status} />
                  </div>
                  <div className="text-white">{d.emergency?.title}</div>
                  <div className="text-slate-400">
                    Vehicle: {d.vehicle?.vehicleId} · {d.allocatedSupplies.map((s) => `${s.quantity} ${s.item}`).join(', ')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Warehouse Activity & Stock Movement History */}
      <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
        <h2 className="font-semibold text-sm text-white flex items-center gap-2">
          <History className="w-4 h-4 text-cyan-400" />
          Incoming &amp; Outgoing Stock Activity
        </h2>
        {transactions.length === 0 ? (
          <div className="text-xs text-slate-400 py-4">No stock movement records yet.</div>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {transactions.map((tx) => (
              <div
                key={tx._id}
                className="px-3 py-2 rounded-lg bg-slate-900/60 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono text-[11px] text-cyan-300 mr-2">{tx.type}</span>
                  <span className="font-medium text-white">{tx.itemName}</span>
                  {tx.note && <div className="text-[11px] text-slate-400">{tx.note}</div>}
                </div>
                <div className="text-right font-mono">
                  <span className={tx.delta >= 0 ? 'text-emerald-300' : 'text-orange-300'}>
                    {tx.delta >= 0 ? `+${tx.delta}` : tx.delta} {tx.unit}
                  </span>
                  <div className="text-[10px] text-slate-500">
                    {tx.quantityBefore} → {tx.quantityAfter}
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
