import React, { useEffect, useState, useCallback } from 'react';
import { Bell, Check } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { LoadingBlock, ErrorBanner, EmptyBlock } from '../../components/StateFeedback';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function NotificationsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchNotifs = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.get('/notifications');
      setNotifications(res.data.notifications || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifs();
  }, [fetchNotifs]);

  const markRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, readBy: [...(n.readBy || []), user._id] } : n))
      );
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <DashboardLayout
      title="Notifications"
      subtitle="Real-time alerts regarding your emergency triage and relief dispatches"
    >
      <ErrorBanner message={error} onRetry={fetchNotifs} />
      {loading ? (
        <LoadingBlock label="Loading notifications..." />
      ) : notifications.length === 0 ? (
        <EmptyBlock title="No Notifications Yet" description="Real-time emergency triage and delivery alerts will appear here." />
      ) : (
        <div className="space-y-3 max-w-3xl">
          {notifications.map((n) => {
            const isRead = n.readBy?.includes(user?._id);
            return (
              <div
                key={n._id}
                className={`p-4 rounded-xl border flex items-start justify-between gap-4 ${
                  isRead
                    ? 'bg-[#0B1120]/60 border-slate-800/80 opacity-75'
                    : 'bg-[#0B1120] border-blue-500/30'
                }`}
              >
                <div className="flex items-start gap-3">
                  <Bell className={`w-4 h-4 mt-1 shrink-0 ${isRead ? 'text-slate-500' : 'text-cyan-400'}`} />
                  <div>
                    <div className="font-semibold text-sm text-white">{n.title}</div>
                    <p className="text-xs text-slate-300 mt-1">{n.message}</p>
                    <div className="text-[11px] text-slate-500 mt-1.5">
                      {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>
                {!isRead && (
                  <button
                    onClick={() => markRead(n._id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" /> Mark Read
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
