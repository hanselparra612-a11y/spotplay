import React, { useEffect, useRef } from 'react';
import { Sparkles, Store, ChevronUp } from 'lucide-react';
import {
  isNativePlatform,
  tryShowNativeInterstitialAd,
  trackAdImpression,
  trackAdClick,
} from '../services/admobService';

export default function FeedAdCard({ isActive, onOpenVitrina }) {
  const hasTriggeredRef = useRef(false);

  useEffect(() => {
    if (!isActive) {
      hasTriggeredRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      if (!hasTriggeredRef.current) {
        hasTriggeredRef.current = true;
        if (isNativePlatform()) {
          // En Android APK dispara anuncio real del SDK oficial de Google AdMob
          tryShowNativeInterstitialAd().catch(() => {});
        } else {
          trackAdImpression();
        }
      }
    }, 650);
    return () => clearTimeout(timer);
  }, [isActive]);

  return (
    <div className="relative w-full h-full bg-gradient-to-b from-[#0d111a] via-[#111726] to-[#090c13] flex flex-col items-center justify-center px-6 text-center select-none overflow-hidden">
      {/* Resplandor decorativo sutil */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-[#ffb800]/10 rounded-full blur-3xl pointer-events-none" />

      {/* Etiqueta honesta de espacio comercial interno (no simula insignia de Google AdMob) */}
      <div className="absolute top-[max(56px,calc(env(safe-area-inset-top,12px)+46px))] left-4 z-20 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/70 border border-amber-400/35 backdrop-blur-md text-[10px] font-extrabold text-amber-300 uppercase tracking-wider shadow-md">
        <Sparkles size={11} className="text-[#ffb800]" />
        <span>Destacado · Spot Vitrina</span>
      </div>

      {/* Contenedor central */}
      <div className="relative z-10 w-full max-w-xs p-6 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl shadow-[0_20px_50px_rgba(0,0,0,0.75)] flex flex-col items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#ffb800]/25 to-amber-600/15 border border-[#ffb800]/40 flex items-center justify-center shadow-[0_0_25px_rgba(255,184,0,0.2)]">
          <Store size={30} className="text-[#ffb800]" />
        </div>

        <div className="space-y-1.5">
          <span className="inline-block text-[10px] font-black uppercase tracking-widest text-[#ffb800]">
            Comercio Local Verificado
          </span>
          <h3 className="text-base font-black text-white leading-snug">
            Descubre Tiendas y Ofertas Reales en Spot Vitrina
          </h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Explora productos y servicios de emprendedores locales con contacto directo sin intermediarios.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            trackAdClick();
            if (onOpenVitrina) onOpenVitrina();
          }}
          className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#ffb800] via-[#ffa000] to-[#ff8800] hover:brightness-110 text-black font-black text-xs uppercase tracking-wider shadow-[0_8px_20px_rgba(255,184,0,0.35)] active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
        >
          <Store size={15} className="stroke-[2.5]" />
          <span>Explorar Spot Vitrina</span>
        </button>

        <div className="pt-1 flex items-center gap-1.5 text-[10px] text-zinc-500 font-semibold">
          <span>Spot Play · Ecosistema Comercial</span>
        </div>
      </div>

      {/* Indicador suave para seguir deslizando */}
      <div className="absolute bottom-[calc(max(86px,calc(env(safe-area-inset-bottom,12px)+74px)))] inset-x-0 flex flex-col items-center gap-1 text-zinc-400/80 text-[11px] font-semibold pointer-events-none animate-pulse">
        <ChevronUp size={16} className="text-[#ffb800]" />
        <span>Desliza para seguir viendo videos</span>
      </div>
    </div>
  );
}
