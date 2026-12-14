import React, { useEffect, useRef } from 'react';
import { Sparkles, Store, ChevronUp, Play, MessageCircle } from 'lucide-react';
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
    <div className="relative w-full h-full bg-[#080a0f] flex flex-col items-center justify-between px-4 text-center select-none overflow-hidden pt-[max(54px,calc(env(safe-area-inset-top,12px)+44px))] pb-[calc(max(78px,calc(env(safe-area-inset-bottom,12px)+66px)))]">
      {/* Resplandores decorativos */}
      <div className="absolute -top-16 -left-16 w-72 h-72 bg-[#ffb800]/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 -right-20 w-72 h-72 bg-sky-400/12 rounded-full blur-3xl pointer-events-none" />

      {/* Etiqueta honesta de espacio comercial interno */}
      <div className="relative z-20 w-full flex items-center justify-between max-w-sm">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/70 border border-amber-400/35 backdrop-blur-md text-[10px] font-extrabold text-amber-300 uppercase tracking-wider shadow-md">
          <Sparkles size={11} className="text-[#ffb800]" />
          <span>Destacado · Spot Vitrina</span>
        </div>
        <span className="text-[10px] font-bold text-zinc-400 tracking-wide">COLOMBIA • OFICIAL</span>
      </div>

      {/* Tarjeta principal animada (sin QR) */}
      <div className="relative z-10 w-full max-w-sm flex-1 min-h-0 my-2 rounded-3xl border border-amber-400/40 bg-gradient-to-b from-[#101521]/95 via-[#0b0f18]/95 to-[#080a0f]/95 p-3.5 flex flex-col justify-between shadow-[0_14px_40px_rgba(0,0,0,0.75)] overflow-hidden">
        {/* Encabezado de marca */}
        <div className="flex items-center justify-center gap-2.5 shrink-0">
          <img
            src="/icon-192.png"
            alt="Spot Play"
            className="w-10 h-10 rounded-xl border border-amber-400/40 shadow-md shrink-0"
          />
          <div className="text-left leading-tight">
            <div className="text-xl font-black tracking-tight text-white">
              SPOT <span className="text-[#ffb800]">PLAY</span>
            </div>
            <div className="text-[11px] font-extrabold text-zinc-200 tracking-wide">&amp; SPOT VITRINA</div>
          </div>
        </div>
        <p className="text-[11px] text-zinc-300 font-medium mt-0.5 shrink-0">
          Videos Cortos, Talento y Catálogo Comercial
        </p>

        {/* Dos celulares animados: Chica de amarillo + Spot Vitrina */}
        <div className="flex items-center justify-center gap-3.5 my-2 flex-1 min-h-0">
          {/* Celular Spot Play animado */}
          <div className="flex flex-col items-center gap-1 h-full max-h-[255px] promo-phone-float-a">
            <div className="relative h-full aspect-[9/18.5] rounded-[22px] p-[3px] bg-gradient-to-b from-[#ffb800] via-amber-500/80 to-amber-700/70 shadow-[0_0_24px_rgba(255,184,0,0.28)]">
              <div className="relative w-full h-full rounded-[19px] overflow-hidden bg-black">
                <img
                  src="/promo/feed_yellow_girl_clean.png"
                  alt="Spot Play Feed"
                  className="w-full h-full object-cover promo-girl-kenburns"
                  loading="eager"
                />
                {/* Indicador animado de video en reproducción */}
                <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#ffb800] text-black flex items-center justify-center shadow-lg promo-play-pulse">
                  <Play size={11} className="fill-black ml-0.5" />
                </div>
              </div>
            </div>
            <span className="text-[10px] font-extrabold text-amber-300 shrink-0">Spot Play Feed</span>
          </div>

          {/* Celular Spot Vitrina animado */}
          <div className="flex flex-col items-center gap-1 h-full max-h-[245px] mt-3 promo-phone-float-b">
            <div className="relative h-full aspect-[9/18.5] rounded-[22px] p-[3px] bg-gradient-to-b from-sky-400 via-sky-500/75 to-cyan-700/70 shadow-[0_0_22px_rgba(56,189,248,0.25)]">
              <div className="relative w-full h-full rounded-[19px] overflow-hidden bg-[#0c111b]">
                <img
                  src="/promo/vitrina_spot_origen_alto_clean.png"
                  alt="Spot Vitrina"
                  className="w-full h-full object-cover"
                  loading="eager"
                />
              </div>
            </div>
            <span className="text-[10px] font-extrabold text-sky-300 shrink-0">Spot Vitrina</span>
          </div>
        </div>

        {/* Beneficios sin QR */}
        <div className="flex flex-col gap-1.5 shrink-0">
          <div className="px-3 py-1.5 rounded-xl bg-white/[0.04] border border-amber-400/35 text-[11px] font-bold text-amber-300 truncate">
            Spot Play Feed — Videos cortos y creadores
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-white/[0.04] border border-sky-400/35 text-[11px] font-bold text-sky-300 truncate">
            Spot Vitrina — Catálogo de tiendas locales
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-400/40 text-[11px] font-bold text-emerald-300 flex items-center justify-center gap-1.5 truncate">
            <MessageCircle size={12} className="shrink-0" />
            <span>Chat WhatsApp — Contacto directo $0 comisión</span>
          </div>
        </div>
      </div>

      {/* Botón táctil directo a Spot Vitrina + indicador para deslizar */}
      <div className="relative z-20 w-full max-w-xs flex flex-col items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            trackAdClick();
            if (onOpenVitrina) onOpenVitrina();
          }}
          className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-[#ffb800] via-[#ffa000] to-[#ff8800] hover:brightness-110 text-black font-black text-xs uppercase tracking-wider shadow-[0_8px_20px_rgba(255,184,0,0.4)] active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
        >
          <Store size={15} className="stroke-[2.5]" />
          <span>Explorar Spot Vitrina</span>
        </button>
        <div className="flex items-center gap-1 text-zinc-400/85 text-[10px] font-semibold pointer-events-none">
          <ChevronUp size={13} className="text-[#ffb800]" />
          <span>Desliza para seguir viendo videos</span>
        </div>
      </div>
    </div>
  );
}
