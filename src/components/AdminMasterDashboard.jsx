import React, { useState, useEffect } from 'react';
import {
  X,
  Shield,
  DollarSign,
  TrendingUp,
  Users,
  CheckCircle2,
  Smartphone,
  ArrowLeft,
  Download,
  Send,
  Eye,
  EyeOff,
  Pin,
  Crown,
  Sliders,
  Lock,
  KeyRound,
  Radio,
  Play,
  Flag,
  ShoppingBag,
  ChevronRight,
  RefreshCw,
  Trash2,
  Edit3,
  Check,
  MessageSquare,
} from 'lucide-react';
import {
  subscribeUserFeedback,
  deleteUserFeedback,
} from '../firebase/feedbackService';
import {
  loadPersistedReports,
  savePersistedReports,
  loadPersistedBroadcasts,
  updateOfficialBroadcast,
  deleteOfficialBroadcast,
} from '../utils/storage';
import { formatNumber } from '../utils/format';
import {
  loadPlatformSettings,
  savePlatformSettings,
} from '../services/adminSettingsService';
import {
  loadAdMobConfig,
  saveAdMobConfig,
  loadAdMobMetrics,
  trackAdImpression,
} from '../services/admobService';
import { getMasterPin } from './MasterPinModal';

export default function AdminMasterDashboard({
  isOpen,
  onClose,
  currentUser,
  creators = [],
  videos = [],
  onToggleVerification,
  onTogglePinVideo,
  onToggleHideVideo,
  onDeleteVideo,
  onBroadcastNotification,
  onLock,
  onChangePin,
  onOpenVitrinaAdmin,
  pinVersion = 0,
  initialTab = 'overview',
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [platformSettings, setPlatformSettings] = useState(loadPlatformSettings);
  const [reports, setReports] = useState(loadPersistedReports);
  const [broadcastHistory, setBroadcastHistory] = useState(loadPersistedBroadcasts);
  const [admobConfig, setAdmobConfig] = useState(loadAdMobConfig);
  const [admobMetrics, setAdmobMetrics] = useState(loadAdMobMetrics);
  const [admobSaved, setAdmobSaved] = useState(false);
  const [adminNotice, setAdminNotice] = useState('');
  const [currentPinLen, setCurrentPinLen] = useState(() => getMasterPin().length);

  // Notificación Push Masiva
  const [broadcastTitle, setBroadcastTitle] = useState('✨ ¡Nuevos videos tendencia en Spot Play!');
  const [broadcastMessage, setBroadcastMessage] = useState('Descubre el nuevo talento de la comunidad, comenta tus videos favoritos y explora la Vitrina comercial.');
  const [broadcastTarget, setBroadcastTarget] = useState('all');
  const [editingBcastId, setEditingBcastId] = useState(null);
  const [editBcastTitle, setEditBcastTitle] = useState('');
  const [editBcastMsg, setEditBcastMsg] = useState('');
  const [feedbackList, setFeedbackList] = useState([]);

  const showNotice = (msg) => {
    setAdminNotice(msg);
    setTimeout(() => {
      setAdminNotice((prev) => (prev === msg ? '' : prev));
    }, 3200);
  };

  const refreshAdminState = () => {
    setReports(loadPersistedReports());
    setBroadcastHistory(loadPersistedBroadcasts());
    setAdmobConfig(loadAdMobConfig());
    setAdmobMetrics(loadAdMobMetrics());
    setPlatformSettings(loadPlatformSettings());
    setCurrentPinLen(getMasterPin().length);
  };

  useEffect(() => {
    if (isOpen) {
      refreshAdminState();
      const unsub = subscribeUserFeedback((items) => setFeedbackList(items));
      return () => {
        if (typeof unsub === 'function') unsub();
      };
    }
  }, [isOpen, pinVersion]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!isOpen) return null;

  const totalViews = videos.reduce(
    (sum, v) => sum + (typeof v.stats?.views === 'number' ? v.stats.views : (typeof v.views === 'number' ? v.views : 0)),
    0
  );
  const totalLikes = videos.reduce(
    (sum, v) => sum + (typeof v.stats?.likes === 'number' ? v.stats.likes : 0),
    0
  );

  const admobEarnedUSD = Number(admobMetrics?.totalEarnedUSD ?? admobMetrics?.estimatedRevenueUSD ?? 0);
  const admobRate = Number(admobConfig?.usdToCopRate || 4000);
  const admobEarnedCOP = Math.round(admobEarnedUSD * admobRate);
  const admobEcpmUSD = Number(admobMetrics?.ecpmUSD ?? admobMetrics?.averageECPM ?? 1.85);
  const admobImpressions = Number(admobMetrics?.impressions ?? 0);
  const pendingReportsCount = reports.filter((r) => r.status === 'PENDING_REVIEW').length;

  const handleSaveAdMobConfig = (e) => {
    e.preventDefault();
    saveAdMobConfig(admobConfig);
    setAdmobSaved(true);
    setTimeout(() => setAdmobSaved(false), 2500);
    showNotice('✅ Configuración oficial de Google AdMob guardada.');
  };

  const handleSimulateAdImpression = () => {
    const updated = trackAdImpression();
    setAdmobMetrics(updated);
    showNotice('🧪 +1 impresión publicitaria registrada en AdMob.');
  };

  const handleSaveSettings = () => {
    savePlatformSettings(platformSettings);
    showNotice('✅ Ajustes generales de Spot Play guardados.');
  };

  const handleSendBroadcast = (e) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) return;
    if (onBroadcastNotification) {
      onBroadcastNotification({
        title: broadcastTitle.trim(),
        message: broadcastMessage.trim(),
        target: broadcastTarget,
      });
    }
    setTimeout(() => setBroadcastHistory(loadPersistedBroadcasts()), 150);
    showNotice('📢 Comunicado enviado a toda la comunidad.');
  };

  const handleDownloadAccountingReport = () => {
    const csvRows = [
      'Concepto,Valor',
      `Videos Publicados,${videos.length}`,
      `Creadores Activos,${creators.length}`,
      `Vistas Totales,${totalViews}`,
      `Me Gusta Totales,${totalLikes}`,
      `Impresiones Google AdMob,${admobImpressions}`,
      `Ingresos Estimados AdMob (USD),$${admobEarnedUSD.toFixed(2)}`,
      `Ingresos Estimados AdMob (COP),$${admobEarnedCOP}`,
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte_spotplay_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('📥 Reporte contable CSV descargado.');
  };

  const navItems = [
    { id: 'overview', label: 'Resumen', icon: TrendingUp },
    { id: 'moderation', label: 'Moderación', icon: Shield, badge: pendingReportsCount },
    { id: 'feedback', label: 'Opiniones', icon: MessageSquare, badge: feedbackList.length },
    { id: 'creators', label: 'Creadores', icon: Users },
    { id: 'broadcast', label: 'Difusión', icon: Radio },
    { id: 'admob', label: 'Google AdMob', icon: Smartphone },
    { id: 'settings', label: 'Ajustes', icon: Sliders },
    { id: 'accounting', label: 'Balance', icon: DollarSign },
  ];

  return (
    <div className="fixed inset-0 z-[120] bg-black/90 backdrop-blur-xl flex items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200 select-none">
      <div className="w-full max-w-[440px] h-[100dvh] sm:h-[92vh] bg-[#0b0e15] sm:rounded-3xl sm:border border-amber-400/30 shadow-[0_0_50px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden text-white relative">
        {/* Banner flotante de confirmación interna */}
        {adminNotice && (
          <div className="absolute top-16 left-4 right-4 z-30 px-3.5 py-2.5 rounded-2xl bg-emerald-950/95 border border-emerald-400/50 text-emerald-200 text-xs font-bold shadow-[0_8px_25px_rgba(0,0,0,0.75)] flex items-center justify-between animate-in fade-in slide-in-from-top-2 duration-200">
            <span>{adminNotice}</span>
            <button
              type="button"
              onClick={() => setAdminNotice('')}
              className="text-emerald-300 hover:text-white ml-2 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Header */}
        <header className="shrink-0 px-4 pt-[max(12px,env(safe-area-inset-top,12px))] pb-3 bg-gradient-to-r from-[#141824] to-[#0d1018] border-b border-white/10">
          <div className="flex items-center justify-between mb-3 gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-400 to-[#ffa000] text-black flex items-center justify-center shadow-md shrink-0">
                <Crown size={19} className="stroke-[2.5]" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-black tracking-wide text-white truncate">Panel Maestro Spot Play</h2>
                <p className="text-[10px] text-amber-400 font-semibold truncate">
                  Administración Oficial · PIN {currentPinLen} dígitos
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  refreshAdminState();
                  showNotice('🔄 Datos del Panel Maestro sincronizados.');
                }}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-amber-300 hover:text-white transition-colors cursor-pointer"
                title="Actualizar métricas"
              >
                <RefreshCw size={14} />
              </button>
              {onOpenVitrinaAdmin && (
                <button
                  type="button"
                  onClick={onOpenVitrinaAdmin}
                  className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500/20 to-yellow-500/20 hover:from-amber-500/35 hover:to-yellow-500/35 border border-[#ffb800]/55 text-[#ffb800] text-[11px] font-extrabold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-[0_0_12px_rgba(255,184,0,0.2)]"
                  title="Entrar al Panel Maestro de Spot Vitrina"
                >
                  <ShoppingBag size={13} />
                  <span>Admin Vitrina</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
                title="Cerrar panel"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Navigation Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {navItems.map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-gradient-to-r from-amber-400 to-[#ffa000] text-black shadow-md'
                      : 'bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon size={13} />
                  <span>{tab.label}</span>
                  {tab.badge > 0 && (
                    <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black ${isSelected ? 'bg-black text-amber-400' : 'bg-red-500 text-white'}`}>
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </header>

        {/* Main Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
          {/* 1. RESUMEN GENERAL */}
          {activeTab === 'overview' && (
            <div className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                  <p className="text-[10px] text-zinc-400 uppercase font-bold">Videos Publicados</p>
                  <p className="text-xl font-black text-white mt-1 flex items-center gap-1.5">
                    <Play size={15} className="text-amber-400 fill-amber-400" />
                    <span>{videos.length}</span>
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                  <p className="text-[10px] text-zinc-400 uppercase font-bold">Creadores</p>
                  <p className="text-xl font-black text-cyan-400 mt-1 flex items-center gap-1.5">
                    <Users size={15} />
                    <span>{creators.length}</span>
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                  <p className="text-[10px] text-zinc-400 uppercase font-bold">Vistas Totales</p>
                  <p className="text-lg font-black text-amber-300 mt-1">{formatNumber(totalViews)}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                  <p className="text-[10px] text-zinc-400 uppercase font-bold">Me Gusta Totales</p>
                  <p className="text-lg font-black text-[#FE2C55] mt-1">{formatNumber(totalLikes)}</p>
                </div>
              </div>

              {onOpenVitrinaAdmin && (
                <button
                  type="button"
                  onClick={onOpenVitrinaAdmin}
                  className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-[#ffb800]/20 via-amber-500/12 to-[#141824] hover:from-[#ffb800]/30 hover:via-amber-500/20 border border-[#ffb800]/45 flex items-center justify-between gap-3 transition-all active:scale-[0.99] cursor-pointer shadow-[0_6px_20px_rgba(255,184,0,0.12)]"
                >
                  <div className="flex items-center gap-3 min-w-0 text-left">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-400 to-[#ffa000] text-black flex items-center justify-center shadow-md shrink-0">
                      <ShoppingBag size={18} className="stroke-[2.5]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-white truncate">
                        🛡️ Panel Maestro de Spot Vitrina
                      </p>
                      <p className="text-[10.5px] text-amber-300/90 truncate mt-0.5">
                        Tiendas, spots comerciales, moderación y AdMob de Vitrina
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={18} className="text-[#ffb800] shrink-0" />
                </button>
              )}

              {onChangePin && (
                <button
                  type="button"
                  onClick={onChangePin}
                  className="w-full p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-amber-400/30 flex items-center justify-between gap-2 text-left transition-all active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
                      <KeyRound size={15} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">Seguridad PIN Maestro ({currentPinLen} dígitos)</p>
                      <p className="text-[10px] text-zinc-400 truncate">Cambiar clave actual a 4–8 dígitos</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-400/20 text-amber-300 font-bold text-[10.5px] shrink-0">
                    Cambiar
                  </span>
                </button>
              )}

              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-950/50 to-[#141824] border border-emerald-500/30 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 size={14} />
                    <span>Estado Google Play & AdMob</span>
                  </span>
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">
                    100% Limpio
                  </span>
                </div>
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  Versión de lanzamiento optimizada: videos cortos, Vitrina comercial, mensajería y moderación activa sin pasarelas externas.
                </p>
              </div>
            </div>
          )}

          {/* 2. GOOGLE ADMOB */}
          {activeTab === 'admob' && (
            <div className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <p className="text-[10px] text-zinc-400 font-bold uppercase">Impresiones</p>
                  <p className="text-lg font-black text-white mt-0.5">{formatNumber(admobImpressions)}</p>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <p className="text-[10px] text-zinc-400 font-bold uppercase">Ingreso Estimado</p>
                  <p className="text-lg font-black text-emerald-400 mt-0.5">${admobEarnedUSD.toFixed(2)} USD</p>
                  <p className="text-[10px] text-zinc-400">eCPM prom: ${admobEcpmUSD} USD</p>
                </div>
              </div>

              <form onSubmit={handleSaveAdMobConfig} className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 mb-1">App ID de AdMob (Android)</label>
                  <input
                    type="text"
                    value={admobConfig.appId || ''}
                    onChange={(e) => setAdmobConfig({ ...admobConfig, appId: e.target.value })}
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-2.5 py-2 text-white text-xs focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 mb-1">Frecuencia en el Feed (cada cuántos videos)</label>
                  <input
                    type="number"
                    min={3}
                    max={20}
                    value={admobConfig.feedAdFrequency || 6}
                    onChange={(e) => setAdmobConfig({ ...admobConfig, feedAdFrequency: Number(e.target.value) || 6 })}
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-2.5 py-2 text-white text-xs focus:outline-none focus:border-amber-400"
                  />
                </div>
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-black/40 border border-white/5 cursor-pointer">
                  <span className="text-xs font-bold text-zinc-200">Modo de Prueba Seguro (Google Test IDs)</span>
                  <input
                    type="checkbox"
                    checked={Boolean(admobConfig.isTestMode)}
                    onChange={(e) => setAdmobConfig({ ...admobConfig, isTestMode: e.target.checked })}
                    className="accent-amber-400 w-4 h-4"
                  />
                </label>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-gradient-to-r from-amber-400 to-[#ffa000] text-black font-black text-xs uppercase tracking-wider rounded-xl shadow-md active:scale-95 cursor-pointer"
                >
                  {admobSaved ? '✓ Guardado' : 'Guardar Configuración AdMob'}
                </button>
              </form>

              <button
                type="button"
                onClick={handleSimulateAdImpression}
                className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 font-bold text-xs cursor-pointer"
              >
                Registrar impresión de prueba (+1)
              </button>
            </div>
          )}

          {/* 3. CREADORES */}
          {activeTab === 'creators' && (
            <div className="space-y-3.5 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-white text-xs">Creadores y Verificación Oficial</h3>
                  <p className="text-[10px] text-zinc-400">Otorga o retira el Chulo Azul ✓ con 1 toque.</p>
                </div>
                <span className="text-[10px] text-amber-300 font-bold bg-amber-500/20 px-2 py-0.5 rounded-full border border-amber-400/30">
                  {creators.length} Creadores
                </span>
              </div>

              <div className="space-y-2">
                {creators.map((c, idx) => (
                  <div
                    key={c.id || idx}
                    className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        <img src={c.avatar} alt={c.username} className="w-10 h-10 rounded-full object-cover border border-white/20" />
                        {c.isVerified && (
                          <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-cyan-400 text-black rounded-full flex items-center justify-center text-[10px] font-black shadow">
                            ✓
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <span className="font-bold text-white text-xs block truncate">@{c.username}</span>
                        <p className="text-[10px] text-zinc-400 truncate">{c.name}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (onToggleVerification) onToggleVerification(c.id);
                        showNotice(c.isVerified ? `Chulo retirado a @${c.username}` : `✓ @${c.username} verificado`);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-[10px] font-bold border transition-all active:scale-95 cursor-pointer shrink-0 ${
                        c.isVerified
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                          : 'bg-white/10 border-white/10 text-zinc-300 hover:text-white'
                      }`}
                    >
                      {c.isVerified ? 'Verificado ✓' : 'Verificar'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. DIFUSIÓN MASIVA */}
          {activeTab === 'broadcast' && (
            <div className="space-y-3.5 text-xs">
              <div>
                <h3 className="font-bold text-white text-xs">Difusión Masiva a la Comunidad</h3>
                <p className="text-[10px] text-zinc-400">Envía un comunicado oficial a todos los usuarios.</p>
              </div>

              <form onSubmit={handleSendBroadcast} className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 mb-1">Audiencia Destino</label>
                  <select
                    value={broadcastTarget}
                    onChange={(e) => setBroadcastTarget(e.target.value)}
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-2.5 py-2 text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="all">Toda la Comunidad</option>
                    <option value="creators">Solo Creadores</option>
                    <option value="buyers">Solo Compradores de Vitrina</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 mb-1">Título</label>
                  <input
                    type="text"
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    required
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-2.5 py-2 text-white font-bold focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 mb-1">Mensaje</label>
                  <textarea
                    rows={3}
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    required
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-2.5 py-2 text-white focus:outline-none focus:border-amber-400 text-xs resize-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-gradient-to-r from-amber-400 to-[#ffa000] text-black font-black text-xs uppercase tracking-wider rounded-xl shadow-lg flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                >
                  <Send size={14} />
                  <span>Enviar Comunicado Masivo</span>
                </button>
              </form>

              <div className="space-y-2 mt-4">
                <h4 className="text-xs font-bold text-zinc-300 flex items-center gap-1.5">
                  <Radio size={14} className="text-amber-400" />
                  <span>Historial Reciente</span>
                </h4>
                {broadcastHistory.length === 0 ? (
                  <p className="text-[11px] text-zinc-500 italic p-3 bg-white/5 rounded-xl border border-white/5">
                    No se han emitido comunicados recientemente.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto no-scrollbar">
                    {broadcastHistory.map((b) => {
                      const isEditingB = editingBcastId === b.id;
                      return (
                        <div key={b.id} className="p-2.5 bg-white/5 border border-white/10 rounded-xl space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-amber-300 truncate">
                              {b.title} {b.edited ? '(editado)' : ''}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[9px] text-zinc-500">{b.timestamp}</span>
                              {!isEditingB && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingBcastId(b.id);
                                      setEditBcastTitle(b.title || '');
                                      setEditBcastMsg(b.message || '');
                                    }}
                                    className="px-2 py-0.5 rounded bg-amber-400/20 hover:bg-amber-400 text-amber-300 hover:text-black text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                    title="Editar comunicado"
                                  >
                                    <Edit3 size={10} />
                                    <span>Editar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (window.confirm('¿Eliminar este comunicado oficial?')) {
                                        deleteOfficialBroadcast(b.id);
                                        setBroadcastHistory(loadPersistedBroadcasts());
                                        showNotice('🗑️ Comunicado eliminado.');
                                      }
                                    }}
                                    className="p-1 rounded bg-red-500/20 hover:bg-red-600 text-red-300 hover:text-white cursor-pointer"
                                    title="Eliminar comunicado"
                                  >
                                    <Trash2 size={10} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {isEditingB ? (
                            <div className="space-y-1.5 pt-1 border-t border-white/10">
                              <input
                                type="text"
                                value={editBcastTitle}
                                onChange={(e) => setEditBcastTitle(e.target.value)}
                                className="w-full bg-black/60 border border-amber-400/40 rounded-lg px-2 py-1 text-white text-[11px] font-bold focus:outline-none select-text"
                              />
                              <textarea
                                rows={2}
                                value={editBcastMsg}
                                onChange={(e) => setEditBcastMsg(e.target.value)}
                                className="w-full bg-black/60 border border-amber-400/40 rounded-lg px-2 py-1 text-white text-[11px] focus:outline-none resize-none select-text"
                              />
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingBcastId(null)}
                                  className="px-2.5 py-1 rounded-lg bg-white/10 text-zinc-300 text-[10px] font-bold cursor-pointer"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!editBcastMsg.trim()) return;
                                    updateOfficialBroadcast(b.id, {
                                      title: editBcastTitle,
                                      message: editBcastMsg,
                                    });
                                    setEditingBcastId(null);
                                    setBroadcastHistory(loadPersistedBroadcasts());
                                    showNotice('✅ Comunicado oficial editado.');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-amber-400 text-black text-[10px] font-black flex items-center gap-1 cursor-pointer"
                                >
                                  <Check size={11} />
                                  <span>Guardar</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-[10px] text-zinc-300 leading-snug whitespace-pre-wrap">{b.message}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 💬 OPINIONES Y BUZÓN DE USUARIOS */}
          {activeTab === 'feedback' && (
            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-cyan-950/40 via-[#181a24] to-zinc-900 border border-cyan-500/30 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center border border-cyan-500/30">
                      <MessageSquare size={16} className="stroke-[2.3]" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-white">Opiniones y Soporte</h4>
                      <p className="text-[10px] text-zinc-400">Mensajes enviados a @spotplay_soporte</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-bold border border-cyan-500/30">
                    {feedbackList.length}
                  </span>
                </div>

                {feedbackList.length === 0 ? (
                  <div className="p-4 rounded-xl bg-black/30 border border-white/5 text-center text-zinc-400 text-xs">
                    💬 Aún no hay mensajes de usuarios en el buzón.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {feedbackList.map((item) => (
                      <div key={item.id} className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-cyan-300">
                            @{item.username || 'invitado'}
                            {item.email ? <span className="text-zinc-500 font-normal ml-1.5">({item.email})</span> : null}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[9px] text-zinc-500">
                              {item.createdAtClient ? new Date(item.createdAtClient).toLocaleDateString() : 'Reciente'}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteUserFeedback(item.id);
                                showNotice('🗑️ Mensaje eliminado del buzón.');
                              }}
                              className="p-1 rounded-lg bg-white/5 hover:bg-red-500/20 text-zinc-400 hover:text-red-300 cursor-pointer"
                              title="Eliminar mensaje"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                        <p className="text-[11px] text-white leading-relaxed select-text">{item.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. MODERACIÓN Y DENUNCIAS */}
          {activeTab === 'moderation' && (
            <div className="space-y-4 text-xs">
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-red-950/40 via-[#181a24] to-zinc-900 border border-red-500/30 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-red-500/20 text-red-400 flex items-center justify-center border border-red-500/30">
                    <Flag size={16} className="stroke-[2.5]" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-white flex items-center gap-2">
                      <span>Denuncias de la Comunidad</span>
                      <span className="px-1.5 py-0.2 bg-red-500/30 text-red-300 rounded text-[9px] font-bold border border-red-500/40">
                        {pendingReportsCount} pendientes
                      </span>
                    </h4>
                    <p className="text-[10px] text-zinc-400">Cumplimiento de normas UGC Google Play</p>
                  </div>
                </div>

                {reports.length === 0 ? (
                  <div className="p-3 rounded-xl bg-black/30 border border-white/5 text-center text-zinc-400 text-xs">
                    ✅ No hay denuncias pendientes.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {reports.map((rep) => (
                      <div key={rep.id} className="p-3 rounded-xl bg-black/40 border border-red-500/20 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-red-300">🚩 {rep.reasonTitle}</span>
                          <span className="text-[9px] text-zinc-500">{new Date(rep.createdAt).toLocaleDateString()}</span>
                        </div>
                        <p className="text-[11px] text-white">
                          <strong className="text-zinc-400">Video:</strong> {rep.videoTitle} (@{rep.creatorUsername})
                        </p>
                        {rep.details && (
                          <p className="text-[10px] text-zinc-300 bg-white/5 p-1.5 rounded-lg">"{rep.details}"</p>
                        )}
                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (onToggleHideVideo) onToggleHideVideo(rep.videoId);
                              const updated = reports.map((r) => (r.id === rep.id ? { ...r, status: 'RESOLVED' } : r));
                              setReports(updated);
                              savePersistedReports(updated);
                              showNotice('🚫 Video ocultado y denuncia resuelta.');
                            }}
                            className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-white font-bold text-[10px] rounded-lg cursor-pointer"
                          >
                            Ocultar Video
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const updated = reports.filter((r) => r.id !== rep.id);
                              setReports(updated);
                              savePersistedReports(updated);
                              showNotice('✓ Denuncia desestimada.');
                            }}
                            className="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-zinc-300 font-bold text-[10px] rounded-lg cursor-pointer"
                          >
                            Desestimar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <h3 className="font-bold text-white text-xs">Control de Videos Publicados</h3>
                  <p className="text-[10px] text-zinc-400">Fija videos destacados, oculta o elimina publicaciones.</p>
                </div>
                <span className="text-[10px] text-zinc-400 font-bold">{videos.length} videos</span>
              </div>

              <div className="space-y-2">
                {videos.map((vid) => (
                  <div key={vid.id} className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-white text-xs">@{vid.author?.username}</span>
                        {vid.isPinned && (
                          <span className="text-[9px] bg-amber-400/20 text-amber-300 px-1.5 rounded font-bold">Fijado 📌</span>
                        )}
                        {vid.isHidden && (
                          <span className="text-[9px] bg-red-500/20 text-red-300 px-1.5 rounded font-bold">Oculto 🚫</span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-300 truncate mt-0.5">{vid.description}</p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (onTogglePinVideo) onTogglePinVideo(vid.id);
                          showNotice(vid.isPinned ? 'Video desfijado.' : '📌 Video fijado al inicio.');
                        }}
                        className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                          vid.isPinned ? 'bg-amber-400 text-black border-amber-400 font-bold' : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white'
                        }`}
                        title={vid.isPinned ? 'Desfijar video' : 'Fijar video'}
                      >
                        <Pin size={13} />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (onToggleHideVideo) onToggleHideVideo(vid.id);
                          showNotice(vid.isHidden ? '👁️ Video restaurado en el feed.' : '🚫 Video ocultado del feed.');
                        }}
                        className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                          vid.isHidden
                            ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                            : 'bg-red-600/20 border-red-500/30 text-red-300 hover:bg-red-600/40'
                        }`}
                        title={vid.isHidden ? 'Restaurar video' : 'Ocultar video'}
                      >
                        {vid.isHidden ? <Eye size={13} /> : <EyeOff size={13} />}
                      </button>

                      {onDeleteVideo && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`¿Eliminar definitivamente el video "${vid.description || vid.id}"?`)) {
                              onDeleteVideo(vid.id);
                              showNotice('🗑️ Video eliminado permanentemente.');
                            }
                          }}
                          className="p-1.5 rounded-lg border border-red-500/30 bg-red-950/40 hover:bg-red-600 text-red-300 hover:text-white text-xs transition-colors cursor-pointer"
                          title="Eliminar definitivamente"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. AJUSTES GENERALES Y PIN MAESTRO */}
          {activeTab === 'settings' && (
            <div className="space-y-3.5 text-xs">
              {onChangePin && (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-[#161924] to-[#10131c] border border-amber-400/40 space-y-2.5 shadow-md">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                        <KeyRound size={17} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-black text-white text-xs">PIN Maestro de Seguridad</h3>
                        <p className="text-[10.5px] text-amber-300 font-semibold">
                          Clave actual activa: {currentPinLen} dígitos (soporta 4 a 8 dígitos)
                        </p>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onChangePin}
                    className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-[#ffa000] hover:brightness-105 text-black font-black text-xs uppercase tracking-wide flex items-center justify-center gap-2 shadow-md active:scale-95 transition-all cursor-pointer"
                  >
                    <KeyRound size={14} className="stroke-[2.5]" />
                    <span>Gestionar / Cambiar PIN Maestro (4–8 dígitos)</span>
                  </button>
                </div>
              )}

              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <h3 className="font-bold text-white text-xs">Reglas Generales de la Plataforma</h3>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-zinc-300">Permitir consultas de invitados en Vitrina</span>
                  <input
                    type="checkbox"
                    checked={Boolean(platformSettings.allowGuestPurchases)}
                    onChange={(e) => setPlatformSettings({ ...platformSettings, allowGuestPurchases: e.target.checked })}
                    className="accent-amber-400 w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-zinc-300">Aprobación automática de creadores verificados</span>
                  <input
                    type="checkbox"
                    checked={Boolean(platformSettings.autoApproveVerifiedCreators)}
                    onChange={(e) => setPlatformSettings({ ...platformSettings, autoApproveVerifiedCreators: e.target.checked })}
                    className="accent-amber-400 w-4 h-4"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleSaveSettings}
                  className="w-full py-2.5 bg-gradient-to-r from-amber-400 to-[#ffa000] text-black font-black text-xs uppercase tracking-wider rounded-xl shadow-md active:scale-95 cursor-pointer"
                >
                  Guardar Ajustes
                </button>
              </div>
            </div>
          )}

          {/* 7. BALANCE CONTABLE */}
          {activeTab === 'accounting' && (
            <div className="space-y-3.5 text-xs">
              <div>
                <h3 className="font-bold text-white text-xs">Resumen Financiero Google AdMob</h3>
                <p className="text-[10px] text-zinc-400">Ingresos publicitarios oficiales sin pasarelas externas.</p>
              </div>

              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2.5 font-mono text-[11px]">
                <div className="flex justify-between text-emerald-400">
                  <span>Ingresos Google AdMob (USD):</span>
                  <span className="font-bold">+${admobEarnedUSD.toFixed(2)} USD</span>
                </div>
                <div className="flex justify-between text-emerald-400">
                  <span>Equivalente estimado (COP):</span>
                  <span className="font-bold">+${admobEarnedCOP.toLocaleString('es-CO')} COP</span>
                </div>
                <div className="border-t border-white/10 pt-2 flex justify-between font-bold text-xs">
                  <span className="text-white">Balance Neto Estimado:</span>
                  <span className="text-emerald-400 font-black">${admobEarnedCOP.toLocaleString('es-CO')} COP</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDownloadAccountingReport}
                className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-600 hover:opacity-95 text-black font-black text-xs uppercase tracking-wider rounded-xl shadow-lg flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
              >
                <Download size={16} />
                <span>Descargar Reporte CSV</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="shrink-0 px-3 sm:px-4 py-2.5 bg-[#0a0d14] border-t border-white/10 flex items-center justify-between gap-3 pb-[max(10px,env(safe-area-inset-bottom,10px))] z-20">
          <div className="flex items-center gap-2 text-xs text-zinc-400 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="font-semibold text-zinc-300 truncate">Modo Maestro</span>
            <span className="hidden sm:inline text-zinc-500">• {currentUser?.name || 'Administrador'}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onLock && (
              <button
                type="button"
                onClick={onLock}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-amber-300 text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                title="Bloquear panel maestro"
              >
                <Lock size={14} />
                <span className="hidden sm:inline">Bloquear</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 via-[#ffb800] to-yellow-500 hover:brightness-110 active:scale-95 text-black font-black text-xs uppercase tracking-wide flex items-center gap-2 shadow-[0_0_15px_rgba(255,184,0,0.35)] transition-all cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>Volver al Feed</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
