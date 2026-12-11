import { Link, useLocation } from 'react-router-dom';
import { useState, useEffect, useCallback } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  Server,
  Puzzle,
  FileEdit,
  Network,
  Database,
  ScrollText,
  Terminal,
  Clock,
  Settings as SettingsIcon,
  Wrench,
  Cpu,
  Plug,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Folder,
  Search,
  X
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../utils/helpers';
import { useServerStore } from '../../stores/serverStore';
import asaLogo from '../../assets/ASA.png';

interface NavigationItem {
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  path?: string;
  children?: {
    name: string;
    path: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
  _forceOpen?: boolean;
}

export default function Sidebar() {
  const location = useLocation();
  const [appVersion, setAppVersion] = useState<string>('');
  const [openSections, setOpenSections] = useState<string[]>(['Tools']);
  const [searchQuery, setSearchQuery] = useState('');
  const { t } = useTranslation();

  const [isSidebarCollapsed, setCollapsed] = useState(() => localStorage.getItem('ark-sidebar-collapsed') === 'true');
  const setSidebarCollapsed = useCallback((collapsed: boolean) => {
    localStorage.setItem('ark-sidebar-collapsed', collapsed ? 'true' : 'false');
    setCollapsed(collapsed);
  }, []);

  // Auto-collapse sidebar on narrow screens (e.g. vertical displays)
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1200) {
        setSidebarCollapsed(true);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [setSidebarCollapsed]);

  const rawNavigation = [
    { name: t('sidebar.dashboard', 'Dashboard'), path: '/dashboard', icon: LayoutDashboard },
    { name: t('sidebar.serverManager', 'Server Manager'), path: '/servers', icon: Server },
    { name: t('sidebar.rconConsole', 'RCON Console'), path: '/rcon', icon: Terminal },
    { name: t('sidebar.scheduler', 'Scheduler'), path: '/scheduler', icon: Clock },
    { name: t('sidebar.modManager', 'Mod Manager'), path: '/mods', icon: Puzzle },
    { name: t('sidebar.configEditor', 'Config Editor'), path: '/config', icon: FileEdit },
    { name: t('sidebar.clusterManager', 'Cluster Manager'), path: '/clusters', icon: Network },
    { name: t('sidebar.backups', 'Backups & Rollbacks'), path: '/backups', icon: Database },
    { name: t('sidebar.logsConsole', 'Logs Console'), path: '/logs', icon: ScrollText },
    {
      name: t('sidebar.tools', 'Tools'),
      icon: Wrench,
      children: [
        { name: t('sidebar.advanced', 'Boot Launch Parameter'), path: '/tools/advanced', icon: Cpu },
        { name: t('sidebar.hardware', 'Hardware Allocation'), path: '/hardware', icon: Cpu },
        { name: t('sidebar.plugins', 'Plugins'), path: '/tools/plugins', icon: Plug },
        { name: t('sidebar.fileManager', 'File Manager'), path: '/tools/files', icon: Folder },
        { name: t('sidebar.tribeLogs', 'Tribe Logs'), path: '/tools/tribe-logs', icon: ScrollText },
        { name: t('sidebar.serverOrganization', 'Server Organization'), path: '/tools/organization', icon: Folder },
      ]
    },
    { name: t('sidebar.settings', 'Settings'), path: '/settings', icon: SettingsIcon },
  ];


  const servers = useServerStore((state) => state.servers);
  const hasInstalledServers = servers.length > 0;

  const navigation = hasInstalledServers
    ? rawNavigation
    : rawNavigation.filter(item => {
        const p = item.path || '';
        return p === '/servers' || p === '/settings';
      });

  const accentText = 'text-sky-400';
  const accentBg = 'bg-sky-500/15';
  const accentBorder = 'border-sky-500/40';
  const accentGlow = 'shadow-[0_0_20px_rgba(14,165,233,0.2)]';
  const accentGradient = 'from-sky-500/20 via-sky-500/10 to-transparent';
  const accentBar = 'bg-gradient-to-b from-sky-400 to-blue-500 shadow-[0_0_10px_rgba(56,189,248,0.8)]';
  const accentDot = 'bg-sky-400 shadow-[0_0_8px_rgba(14,165,233,0.9)]';


  const runningServers = servers.filter((s) => 
    s.status === 'running' || 
    s.status === 'online' || 
    s.status === 'starting' || 
    s.status === 'updating' || 
    s.status === 'restarting'
  );
  const isAnyServerRunning = runningServers.length > 0;
  const systemStatus = isAnyServerRunning 
    ? t('common.online', 'Online') 
    : t('common.offline', 'Offline');

  useEffect(() => {
    getVersion().then(setAppVersion).catch(() => setAppVersion('?.?.?'));
  }, []);

  const toggleSection = (name: string) => {
    setOpenSections(prev =>
      prev.includes(name)
        ? prev.filter(n => n !== name)
        : [...prev, name]
    );
  };

  const filteredNavigation = navigation.map(item => {
    if (!searchQuery) return item;
    const query = searchQuery.toLowerCase();
    if (item.children) {
      const matchesParent = item.name.toLowerCase().includes(query);
      const matchingChildren = item.children.filter(child => child.name.toLowerCase().includes(query));
      
      if (matchesParent || matchingChildren.length > 0) {
        return {
          ...item,
          children: matchesParent ? item.children : matchingChildren,
          _forceOpen: true
        };
      }
      return null;
    }
    
    return item.name.toLowerCase().includes(query) ? item : null;
  }).filter(Boolean) as NavigationItem[];

  return (
    <aside className={cn(
      "bg-slate-950/95 border-r border-white/[0.07] flex flex-col h-full relative z-50 transition-all duration-300 ease-in-out backdrop-blur-2xl shadow-2xl select-none",
      isSidebarCollapsed ? "w-20" : "w-72"
    )}>
      {/* Subtle Top Ambient Glow Accent */}
      <div className={cn(
        "absolute top-0 left-0 right-0 h-40 bg-gradient-to-b to-transparent pointer-events-none opacity-40 blur-2xl",
        "from-sky-500/20"
      )} />

      {/* Brand Header */}
      <div className={cn(
        "relative z-10 shrink-0 border-b border-white/[0.04]",
        isSidebarCollapsed ? "p-3 pb-3 flex flex-col items-center gap-3" : "px-5 py-4"
      )}>
        <div className={cn("flex items-center w-full", isSidebarCollapsed ? "flex-col justify-center gap-3" : "justify-between")}>
          <div className="flex items-center gap-3 min-w-0">
            {/* Logo with Soft Ambient Halo */}
            <div className="relative group shrink-0">
              <div className={cn(
                "absolute -inset-1 rounded-2xl blur-md opacity-40 group-hover:opacity-80 transition-opacity",
                "bg-sky-500/30"
              )} />
              <img
                src={asaLogo}
                alt="ARK Manager"
                className={cn(
                  "relative rounded-xl object-contain transform transition-transform group-hover:scale-105 border border-white/10 bg-slate-900/60 p-1 shadow-lg",
                  isSidebarCollapsed ? "w-10 h-10" : "w-11 h-11"
                )}
              />
            </div>

            {!isSidebarCollapsed && (
              <div className="min-w-0">
                <h1 className={cn(
                  "text-lg font-black tracking-tight leading-tight text-transparent bg-clip-text bg-gradient-to-r truncate",
                  "from-sky-400 via-cyan-300 to-blue-500"
                )}>
                  ARK Manager
                </h1>
                <p className={cn(
                  "text-[10px] font-bold tracking-[0.18em] uppercase leading-none mt-0.5",
                  "text-sky-400/80"
                )}>
                  {t('sidebar.commandCenter', 'Command Center')} <span className="text-slate-400 font-mono">2.1</span>
                </p>
              </div>
            )}
          </div>
          
          <button
            onClick={() => setSidebarCollapsed(!isSidebarCollapsed)}
            className={cn(
              "p-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] hover:border-white/20 text-slate-400 hover:text-white transition-all cursor-pointer flex items-center justify-center shadow-sm active:scale-95 shrink-0",
              isSidebarCollapsed ? "w-10 h-10" : ""
            )}
            title={isSidebarCollapsed ? t('sidebar.expand', 'Expand sidebar') : t('sidebar.collapse', 'Collapse sidebar')}
          >
            {isSidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Quick Search Bar */}
      {!isSidebarCollapsed && (
        <div className="px-4 pt-3 pb-2 shrink-0">
          <div className="relative group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 group-focus-within:text-sky-400 transition-colors z-10" />
            <input
              type="text"
              placeholder={t('sidebar.search', 'Search menu...')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-black/30 hover:bg-black/40 focus:bg-black/50 border border-white/[0.08] hover:border-white/15 focus:border-sky-500/50 focus:ring-2 focus:ring-sky-500/20 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none transition-all relative z-10 shadow-inner font-medium"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-500 hover:text-slate-300 z-20"
                title={t('sidebar.clearSearch', 'Clear search')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Navigation List */}
      <nav className={cn(
        "flex-1 py-2 space-y-1 overflow-y-auto custom-scrollbar relative z-10",
        isSidebarCollapsed ? "px-2" : "px-3"
      )}>
        <AnimatePresence>
          {filteredNavigation.map((item) => {
            if (item.children) {
              const isOpen = !isSidebarCollapsed && (item._forceOpen || openSections.includes(item.name));
              const isChildActive = item.children.some(child => location.pathname === child.path);

              return (
                <motion.div 
                  key={item.name} 
                  layout="position"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="space-y-1"
                >
                  <button
                    onClick={() => {
                      if (isSidebarCollapsed) {
                        setSidebarCollapsed(false);
                        if (!openSections.includes(item.name)) {
                          toggleSection(item.name);
                        }
                      } else {
                        toggleSection(item.name);
                      }
                    }}
                    className={cn(
                      'w-full flex items-center rounded-xl transition-all duration-200 group cursor-pointer border',
                      isSidebarCollapsed ? 'justify-center p-3' : 'justify-between px-3.5 py-2.5',
                      isChildActive || isOpen
                        ? 'text-white bg-white/[0.04] border-white/[0.08] shadow-sm font-bold'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.03] border-transparent'
                    )}
                    title={isSidebarCollapsed ? item.name : undefined}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <item.icon className={cn(
                        "w-4 h-4 transition-transform group-hover:scale-110 shrink-0",
                        (isChildActive || isOpen) ? accentText : `text-slate-400 group-hover:${accentText}`
                      )} />
                      {!isSidebarCollapsed && (
                        <span className="text-xs font-bold tracking-wide truncate">{item.name}</span>
                      )}
                    </div>
                    {!isSidebarCollapsed && (
                      <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ type: "spring", stiffness: 200, damping: 15 }}>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-300" />
                      </motion.div>
                    )}
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && !isSidebarCollapsed && (
                      <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ type: "spring", stiffness: 250, damping: 25 }}
                        className="overflow-hidden"
                      >
                        <div className="pl-3.5 pr-1 py-1 space-y-0.5 ml-4 border-l border-white/[0.08] relative">
                          {item.children.map(child => {
                            const isActive = location.pathname === child.path;
                            return (
                              <Link
                                key={child.path}
                                to={child.path}
                                className={cn(
                                  'flex items-center space-x-2.5 px-3 py-2 rounded-lg transition-all duration-200 group relative text-xs',
                                  isActive
                                    ? `text-white font-bold ${accentBg} shadow-sm border ${accentBorder}`
                                    : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                                )}
                              >
                                {isActive && (
                                  <motion.div 
                                    layoutId={`sidebar-sub-active-${item.name}`}
                                    className={cn("absolute left-0 w-1 h-3/5 rounded-r-full top-1/5", accentBar)} 
                                  />
                                )}
                                <child.icon className={cn(
                                  "w-3.5 h-3.5 transition-colors shrink-0",
                                  isActive ? accentText : `text-slate-500 group-hover:${accentText}`
                                )} />
                                <span className="font-medium tracking-wide truncate">{child.name}</span>
                              </Link>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            }

            const isActive = location.pathname === item.path;
            return (
              <motion.div
                key={item.path}
                layout="position"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
              >
                <Link
                  to={item.path || '#'}
                  className={cn(
                    'flex items-center rounded-xl transition-all duration-200 group relative overflow-hidden text-xs',
                    isSidebarCollapsed ? 'justify-center p-3' : 'space-x-3 px-3.5 py-2.5',
                    isActive
                      ? `text-white font-bold bg-gradient-to-r ${accentGradient} border ${accentBorder} ${accentGlow}`
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent'
                  )}
                  title={isSidebarCollapsed ? item.name : undefined}
                >
                  {/* Active Left Indicator Bar */}
                  {isActive && (
                    <motion.div 
                      layoutId="sidebar-active-bar" 
                      className={cn("absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full", accentBar)} 
                    />
                  )}

                  <item.icon className={cn(
                    "w-4 h-4 relative z-10 transition-transform group-hover:scale-110 shrink-0",
                    isActive ? `${accentText} drop-shadow-sm` : `text-slate-400 group-hover:${accentText}`
                  )} />

                  {!isSidebarCollapsed && (
                    <span className="font-semibold tracking-wide relative z-10 truncate">{item.name}</span>
                  )}

                  {/* Active Pulse Dot on the right */}
                  {isActive && !isSidebarCollapsed && (
                    <motion.div 
                      layoutId="sidebar-active-dot" 
                      className={cn("absolute right-3 w-1.5 h-1.5 rounded-full animate-pulse", accentDot)} 
                    />
                  )}
                </Link>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </nav>

      {/* Footer System Status Card */}
      <div className={cn("border-t border-white/[0.06] shrink-0 bg-slate-950/80", isSidebarCollapsed ? "p-3" : "p-3.5")}>
        {isSidebarCollapsed ? (
          <div className="flex flex-col items-center justify-center gap-2.5">
            <div
              className={cn(
                "w-2.5 h-2.5 rounded-full animate-pulse",
                isAnyServerRunning
                  ? "bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.6)]"
                  : "bg-slate-600 shadow-sm"
              )}
              title={`${t('sidebar.systemStatus', 'System Status')}: ${systemStatus}`}
            />
            <span className="text-[9px] font-mono text-slate-500 select-none">
              v{appVersion.split('-')[0]}
            </span>
          </div>
        ) : (
          <div className={cn(
            "rounded-2xl p-3.5 border border-white/[0.08] backdrop-blur-xl shadow-lg bg-gradient-to-br space-y-3",
            "from-sky-500/[0.08] via-slate-900/60 to-slate-950/80"
          )}>
            {/* Header: System Status */}
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                {t('sidebar.systemStatus', 'System Status')}
              </span>
              <span className={cn(
                "text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1.5 border",
                isAnyServerRunning 
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.15)]" 
                  : "bg-slate-800/80 border-slate-700 text-slate-400"
              )}>
                <span className={cn(
                  "w-1.5 h-1.5 rounded-full",
                  isAnyServerRunning ? "bg-emerald-400 animate-pulse" : "bg-slate-500"
                )} />
                {systemStatus}
              </span>
            </div>

            {/* Glowing Activity / Progress Bar */}
            <div className="w-full bg-slate-900 rounded-full h-1 overflow-hidden border border-white/[0.04]">
              <div className={cn(
                "h-full rounded-full w-full transition-all duration-500",
                isAnyServerRunning
                  ? "bg-gradient-to-r from-sky-500 via-cyan-400 to-blue-500 shadow-[0_0_8px_rgba(14,165,233,0.6)]"
                  : "bg-slate-700"
              )} />
            </div>
            
            {/* Version & Brand Footer */}
            <div className="pt-1.5 border-t border-white/[0.04] text-[10px] text-slate-400 font-mono flex items-center justify-between">
              <span className="text-slate-400">v{appVersion.replace('-0', '-beta')}</span>
              <span className="flex items-center gap-1 text-[10px] font-sans font-semibold text-slate-300">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                ASA Manager
              </span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
