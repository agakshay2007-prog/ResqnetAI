import React, { useEffect, useState, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid
} from 'recharts';
import DashboardLayout from '../../components/DashboardLayout';
import { LoadingBlock, ErrorBanner } from '../../components/StateFeedback';
import api from '../../api/client';

const COLORS = ['#3b82f6', '#06b6d4', '#f97316', '#ef4444', '#10b981', '#8b5cf6'];

export default function AdminAnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.get('/analytics/dashboard');
      setData(res.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (loading || !data) {
    return (
      <DashboardLayout title="Analytics Dashboard" subtitle="Operational telemetry & agent metrics">
        <ErrorBanner message={error} onRetry={loadAnalytics} />
        {loading && <LoadingBlock label="Loading analytics telemetry..." />}
      </DashboardLayout>
    );
  }

  const { charts, kpis } = data;

  return (
    <DashboardLayout
      title="Analytics Dashboard"
      subtitle="Disaster categories, supply distribution, and multi-agent execution telemetry"
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Completed Deliveries</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{kpis.deliveredCount}</div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Operational Warehouses</div>
          <div className="text-2xl font-bold text-blue-400 mt-1">{kpis.warehousesCount}</div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Low Stock Warnings</div>
          <div className="text-2xl font-bold text-orange-400 mt-1">{kpis.lowStockCount}</div>
        </div>
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Total Supply Units</div>
          <div className="text-2xl font-bold text-cyan-300 mt-1">{kpis.totalAvailableSupplies}</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5">
          <h3 className="font-semibold text-sm text-white mb-4">Available Inventory by Supply Type</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.supplyByItem}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="itemName" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                <Bar dataKey="totalQuantity" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5">
          <h3 className="font-semibold text-sm text-white mb-4">Emergencies by Category</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.categoryBreakdown}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                  label={({ name, count }) => `${name} (${count})`}
                >
                  {charts.categoryBreakdown.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-5 lg:col-span-2">
          <h3 className="font-semibold text-sm text-white mb-4">
            Multi-Agent Execution Performance (Runs &amp; Avg Latency ms)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.agentPerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="agentName" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                <Bar dataKey="runs" name="Total Runs" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="avgTimeMs" name="Avg Latency (ms)" fill="#f97316" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
