import React, { useEffect, useState, useCallback } from 'react';
import { Users, ShieldCheck } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { LoadingBlock, ErrorBanner } from '../../components/StateFeedback';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';

const ROLES = ['CITIZEN', 'ADMIN', 'WAREHOUSE_MANAGER'];

export default function AdminUsersPage() {
  const { addToast } = useToast();
  const [users, setUsers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [uRes, wRes] = await Promise.all([api.get('/auth/users'), api.get('/warehouses')]);
      setUsers(uRes.data.users || []);
      setWarehouses(wRes.data.warehouses || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const updateUser = async (id, patch) => {
    try {
      await api.patch(`/auth/users/${id}`, patch);
      addToast('User permissions updated', 'success');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <DashboardLayout
      title="User & Role Management"
      subtitle="Manage Citizen, Warehouse Manager, and Admin access permissions"
    >
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingBlock label="Loading platform users..." />
      ) : (
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center gap-2 text-sm font-semibold text-white">
            <Users className="w-4 h-4 text-blue-400" /> Registered Platform Accounts ({users.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/70 text-slate-400 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Assigned Warehouse</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {users.map((u) => (
                  <tr key={u._id} className="hover:bg-slate-900/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white">{u.name}</div>
                      <div className="text-[11px] text-slate-400">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{u.location || 'Bengaluru'}</td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role}
                        onChange={(e) => updateUser(u._id, { role: e.target.value })}
                        className="px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={u.assignedWarehouse?._id || ''}
                        onChange={(e) =>
                          updateUser(u._id, { assignedWarehouse: e.target.value || null })
                        }
                        className="px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                      >
                        <option value="">None</option>
                        {warehouses.map((w) => (
                          <option key={w._id} value={w._id}>
                            {w.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => updateUser(u._id, { active: !u.active })}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border ${
                          u.active
                            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                            : 'bg-red-500/15 border-red-500/35 text-red-300'
                        }`}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        {u.active ? 'ACTIVE' : 'DISABLED'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
