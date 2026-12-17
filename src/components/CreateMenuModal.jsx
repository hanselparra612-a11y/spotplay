import React from 'react';
import { X, Camera, Sparkles, Upload } from 'lucide-react';

export default function CreateMenuModal({
  isOpen,
  onClose,
  onRecordNativeVideo,
  onRecordVideo,
  onUploadVideo,
}) {
  if (!isOpen) return null;

  return (
    <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-md flex flex-col justify-end animate-in fade-in duration-200">
      <div className="flex-1" onClick={onClose} />

      <div className="p-5 pb-8 rounded-t-3xl bg-gradient-to-b from-[#1c2230] to-[#0c0f14] border-t-2 border-[#ffb800]/50 shadow-[0_-10px_35px_rgba(255,184,0,0.25)] text-white animate-in slide-in-from-bottom duration-200">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-[#ffb800]" />
            <h2 className="text-sm font-bold tracking-wide">¿Qué deseas crear hoy?</h2>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Aviso previo de duración y peso máximo */}
        <div className="mb-3.5 px-3 py-2 rounded-xl bg-amber-400/10 border border-amber-400/30 text-[11px] font-semibold text-amber-200 flex items-center justify-center gap-2 text-center">
          <span>⏱️ Máx. <strong>2 minutos</strong> • 📦 Hasta <strong>280 MB</strong> por video</span>
        </div>

        {/* 2 Action Cards: Grabar (Cámara Nativa) + Subir Video (Galería) */}
        <div className="grid grid-cols-2 gap-3">
          {/* 1. Grabar con Cámara Nativa del Celular (Sin zoom, vertical/horizontal real) */}
          <button
            onClick={() => {
              onClose();
              if (onRecordNativeVideo) {
                onRecordNativeVideo();
              } else if (onRecordVideo) {
                onRecordVideo();
              }
            }}
            className="p-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 flex flex-col items-center text-center gap-2.5 group active:scale-95 transition-all shadow-lg cursor-pointer"
          >
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#ff2d55] to-pink-500 flex items-center justify-center text-white shadow-[0_0_15px_rgba(255,45,85,0.4)] group-hover:scale-110 transition-transform">
              <Camera size={22} />
            </div>
            <div>
              <p className="text-xs font-bold text-white">Grabar</p>
              <p className="text-[10px] text-zinc-400 mt-0.5">Cámara del celular · Sin zoom</p>
            </div>
          </button>

          {/* 2. Subir Video (Galería HD) */}
          <button
            onClick={() => {
              onClose();
              onUploadVideo();
            }}
            className="p-4 rounded-2xl bg-gradient-to-b from-[#ffb800]/15 to-amber-500/5 hover:bg-[#ffb800]/25 border-2 border-[#ffb800] flex flex-col items-center text-center gap-2.5 group active:scale-95 transition-all shadow-[0_0_20px_rgba(255,184,0,0.25)] cursor-pointer relative"
          >
            <span className="absolute -top-2 px-2 py-0.5 rounded-full bg-[#ffb800] text-black text-[8px] font-black uppercase tracking-wider shadow">
              Recomendado
            </span>
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#ffb800] via-[#ffa000] to-[#ff8800] flex items-center justify-center text-black shadow-[0_0_15px_rgba(255,184,0,0.5)] group-hover:scale-110 transition-transform">
              <Upload size={22} className="stroke-[2.5]" />
            </div>
            <div>
              <p className="text-xs font-black text-white">Subir Video</p>
              <p className="text-[10px] text-[#ffb800] font-bold mt-0.5">Galería HD</p>
            </div>
          </button>
        </div>

        {/* Opción secundaria: Cámara interna con filtros y aro de luz */}
        <button
          onClick={() => {
            onClose();
            if (onRecordVideo) onRecordVideo();
          }}
          className="mt-3 w-full py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 text-[11px] font-bold flex items-center justify-center gap-2 active:scale-98 transition-all cursor-pointer"
        >
          <Sparkles size={13} className="text-[#ffb800]" />
          <span>Cámara Spot Play con Efectos y Aro de Luz</span>
        </button>
      </div>
    </div>
  );
}
