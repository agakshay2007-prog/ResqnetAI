import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  ShieldAlert,
  LayoutDashboard,
  AlertTriangle,
  Warehouse,
  Package,
  Truck,
  Bot,
  Route,
  BarChart3,
  Bell,
  FilePlus2,
  ClipboardList,
  LogOut,
  Menu,
  X,
  Wifi,
  WifiOff,
  Users,
  UserCog,
  Download,
  RefreshCw,
  CloudOff
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useNetwork } from '../context/NetworkContext';
import { SimulatedTag } from './StatusBadges';

const NAV_BY_ROLE = {
  ADMIN: [
    { to: '/admin', label: 'Command Centre', icon: LayoutDashboard, end: true },
    { to: '/admin/emergencies', label: 'Emergencies', icon: AlertTriangle },
    { to: '/admin/warehouses', label: 'Warehouses', icon: Warehouse },
    { to: '/admin/inventory', label: 'Inventory', icon: Package },
    { to: '/admin/vehicles', label: 'Vehicles', icon: Truck },
    { to: '/admin/agents', label: 'AI Agent Swarm', icon: Bot },
    { to: '/admin/deliveries', label: 'Deliveries', icon: Route },
    { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/admin/users', label: 'Users & Roles', icon: Users }
  ],
  CITIZEN: [
    { to: '/citizen', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/citizen/report', label: 'Report Emergency', icon: FilePlus2 },
    { to: '/citizen/requests', label: 'My Requests', icon: ClipboardList },
    { to: '/citizen/tracking', label: 'Track Delivery', icon: Route },
    { to: '/citizen/notifications', label: 'Notifications', icon: Bell }
  ],
  WAREHOUSE_MANAGER: [
    { to: '/warehouse', label: 'Warehouse Hub', icon: LayoutDashboard, end: true },
    { to: '/warehouse/inventory', label: 'Inventory Updates', icon: Package },
    { to: '/warehouse/requests', label: 'Supply Requests', icon: Truck }
  ]
};

export default function DashboardLayout({ title, subtitle, actions, children }) {
  const { user, logout } = useAuth();
  const { connected } = useSocket() || {};
  const { networkStatus, pendingSyncCount, installAvailable, triggerInstall, checkHealth } =
    useNetwork() || {};
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const networkPillStyles = {
    ONLINE: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300',
    OFFLINE: 'bg-red-500/15 border-red-500/40 text-red-300',
    SYNCING: 'bg-blue-500/15 border-blue-500/40 text-blue-300',
    SYNC_REQUIRED: 'bg-amber-500/15 border-amber-500/40 text-amber-300'
  };

  const navItems = NAV_BY_ROLE[user?.role] || [];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-[#0B1120] border-r border-slate-800/90 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <div className="font-bold tracking-tight text-sm text-white">RESQNET AI</div>
              <div className="text-[10px] font-mono text-cyan-400 uppercase tracking-wider">
                {user?.role?.replace('_', ' ')}
              </div>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2.5">
          <NavLink
            to="/profile"
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `block rounded-lg p-3 border transition-colors ${
                isActive
                  ? 'bg-blue-600/20 border-blue-500/40'
                  : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
              }`
            }
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-white truncate">{user?.name}</div>
              <UserCog className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </div>
            <div className="text-[11px] text-slate-400 truncate">{user?.email}</div>
            {user?.assignedWarehouse && (
              <div className="mt-1.5 text-[11px] text-cyan-300 truncate">
                Hub: {user.assignedWarehouse.name}
              </div>
            )}
          </NavLink>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-[#070B14]/90 backdrop-blur border-b border-slate-800/90 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-slate-800 text-slate-200"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight">{title}</h1>
                <SimulatedTag label="HACKATHON SIMULATION" />
              </div>
              {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            {installAvailable && (
              <button
                type="button"
                onClick={triggerInstall}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300"
              >
                <Download className="w-3 h-3" /> Install App
              </button>
            )}
            <button
              type="button"
              onClick={checkHealth}
              title="Check backend connectivity"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border ${
                networkPillStyles[networkStatus] || networkPillStyles.ONLINE
              }`}
            >
              {networkStatus === 'OFFLINE' ? (
                <CloudOff className="w-3 h-3" />
              ) : networkStatus === 'SYNCING' ? (
                <RefreshCw className="w-3 h-3 animate-spin" />
              ) : (
                <Wifi className="w-3 h-3" />
              )}
              <span>
                {networkStatus === 'SYNC_REQUIRED'
                  ? `SYNC REQUIRED (${pendingSyncCount})`
                  : networkStatus || 'ONLINE'}
              </span>
            </button>
            <div
              className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] border ${
                connected
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {connected ? 'Live Stream' : 'Stream Offline'}
            </div>
            {actions}
          </div>
        </header>

        <main className="flex-1 min-w-0 p-4 sm:p-6 max-w-[1600px] w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
