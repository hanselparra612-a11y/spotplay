import React, { useState } from 'react';
import { 
  X, Copy, Check, Share2, Sparkles, QrCode, MessageCircle, Send, Smartphone 
} from 'lucide-react';

export default function ShareAppModal({ isOpen, onClose }) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  if (!isOpen) return null;

  const appUrl = typeof window !== 'undefined' ? window.location.origin : 'https://spotplay-lime.vercel.app';
  const shareTitle = '🎬 Únete a Spot Play - Videos Cortos, Talento y Vitrina Comercial';
  const shareMessage = `🔥 ¡Te invito a Spot Play! Mira videos virales, apoya creadores locales y compra directo en tiendas por WhatsApp sin intermediarios ni comisiones 👇\n${appUrl}`;

  const handleShareWhatsApp = () => {
    const encoded = encodeURIComponent(shareMessage);
    const waUrl = `https://api.whatsapp.com/send?text=${encoded}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleShareTelegram = () => {
    const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(appUrl)}&text=${encodeURIComponent(shareMessage)}`;
    window.open(tgUrl, '_blank', 'noopener,noreferrer');
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareMessage,
          url: appUrl,
        });
      } catch (err) {
        if (err.name !== 'AbortError') {
          handleCopyLink();
        }
      }
    } else {
      handleCopyLink();
    }
  };

  const fallbackCopyAppUrl = () => {
    const input = document.createElement('input');
    input.value = appUrl;
    document.body.appendChild(input);
    input.select();
    try {
      document.execCommand('copy');
    } catch {}
    document.body.removeChild(input);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleCopyLink = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(appUrl)
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        })
        .catch(() => fallbackCopyAppUrl());
    } else {
      fallbackCopyAppUrl();
    }
  };

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=10&color=000000&bgcolor=ffffff&data=${encodeURIComponent(appUrl)}`;

  return (
    <div 
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="w-full sm:max-w-md bg-[#12141c] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#ffe28a] via-[#ffb800] to-[#d97706] flex items-center justify-center shadow-[0_0_12px_rgba(255,184,0,0.5)]">
              <Share2 size={16} className="text-black font-black" />
            </div>
            <div>
              <h3 className="text-base font-black text-white leading-tight">Compartir Spot Play</h3>
              <p className="text-[11px] text-zinc-400">Invita a tus amigos a la nueva app de Colombia</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tarjeta Visual de Presentación */}
        <div className="bg-gradient-to-br from-amber-500/10 via-zinc-900/60 to-black p-3.5 rounded-2xl border border-amber-400/20 flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-r from-[#ffe28a] via-[#ffb800] to-[#d97706] flex items-center justify-center shadow-lg shrink-0 border border-white/40">
            <span className="text-black font-black text-xl">▶</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black text-white flex items-center gap-1.5">
              Spot <span className="text-[#ffb800]">Play</span>
              <span className="text-[9px] bg-amber-400/20 text-amber-300 font-bold px-1.5 py-0.5 rounded-full border border-amber-400/30">Oficial</span>
            </p>
            <p className="text-[11px] text-zinc-400 truncate mt-0.5">Videos Cortos, Talento y Vitrina Comercial</p>
            <p className="text-[10px] text-amber-400/90 font-mono truncate">{appUrl}</p>
          </div>
        </div>

        {/* Canales de Compartir */}
        <div className="grid grid-cols-4 gap-2 pt-1">
          {/* WhatsApp */}
          <button 
            onClick={handleShareWhatsApp}
            className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] active:scale-95 transition-all group"
          >
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 group-hover:bg-emerald-500 group-hover:text-black transition-all shadow-md">
              <MessageCircle size={24} />
            </div>
            <span className="text-[11px] font-bold text-zinc-200">WhatsApp</span>
          </button>

          {/* Menú Nativo (Instagram, Facebook, etc.) */}
          <button 
            onClick={handleNativeShare}
            className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] active:scale-95 transition-all group"
          >
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-400/20 to-orange-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 group-hover:from-amber-400 group-hover:to-orange-500 group-hover:text-black transition-all shadow-md">
              <Smartphone size={24} />
            </div>
            <span className="text-[11px] font-bold text-zinc-200">Redes</span>
          </button>

          {/* Telegram */}
          <button 
            onClick={handleShareTelegram}
            className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] active:scale-95 transition-all group"
          >
            <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400 group-hover:bg-sky-500 group-hover:text-black transition-all shadow-md">
              <Send size={22} className="-translate-x-0.5" />
            </div>
            <span className="text-[11px] font-bold text-zinc-200">Telegram</span>
          </button>

          {/* Código QR */}
          <button 
            onClick={() => setShowQr((prev) => !prev)}
            className={`flex flex-col items-center gap-1.5 p-2.5 rounded-2xl transition-all group active:scale-95 ${
              showQr ? 'bg-amber-400/15 border border-amber-400/30' : 'bg-white/[0.04] hover:bg-white/[0.08]'
            }`}
          >
            <div className="w-12 h-12 rounded-2xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-400 group-hover:bg-purple-500 group-hover:text-white transition-all shadow-md">
              <QrCode size={24} />
            </div>
            <span className="text-[11px] font-bold text-zinc-200">Código QR</span>
          </button>
        </div>

        {/* Sección de Código QR Desplegable */}
        {showQr && (
          <div className="bg-black/40 border border-white/10 rounded-2xl p-4 flex flex-col items-center justify-center gap-2 animate-in zoom-in-95 duration-150">
            <p className="text-xs font-bold text-zinc-300">Escanea desde otro celular con la cámara:</p>
            <div className="p-3 bg-white rounded-xl shadow-xl">
              <img src={qrImageUrl} alt="QR SpotPlay" className="w-44 h-44 object-contain" />
            </div>
            <p className="text-[10px] text-zinc-400 font-mono mt-1">spotplay-lime.vercel.app</p>
          </div>
        )}

        {/* Barra para Copiar Enlace Directo */}
        <div className="pt-2">
          <div className="flex items-center gap-2 bg-black/60 border border-white/15 rounded-2xl p-1.5 pl-3.5">
            <span className="text-xs text-zinc-400 font-mono truncate flex-1">{appUrl}</span>
            <button
              onClick={handleCopyLink}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shrink-0 active:scale-95 ${
                copied 
                  ? 'bg-emerald-500 text-black font-extrabold shadow-lg shadow-emerald-500/20' 
                  : 'bg-gradient-to-r from-[#ffe28a] via-[#ffb800] to-[#d97706] text-black font-extrabold hover:brightness-105'
              }`}
            >
              {copied ? (
                <>
                  <Check size={14} strokeWidth={3} />
                  <span>¡Copiado!</span>
                </>
              ) : (
                <>
                  <Copy size={14} />
                  <span>Copiar</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
