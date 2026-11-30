import React, { useState, useEffect, useRef } from 'react';
import { X, Heart, Send, Gift, UserPlus, Check, Users, Sparkles, Volume2, VolumeX, ShieldCheck } from 'lucide-react';
import {
  subscribeLiveComments,
  sendLiveComment,
  incrementLiveLikes,
  updateLiveViewers,
} from '../firebase/liveStreamService';
import GiftsDrawer from './GiftsDrawer';

export default function LiveViewerModal({
  isOpen,
  liveStream,
  currentUser,
  onClose,
  onToggleFollow,
  isFollowing = false,
  onOpenGifts,
}) {
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [likesCount, setLikesCount] = useState(liveStream?.likes || 0);
  const [floatingHearts, setFloatingHearts] = useState([]);
  const [isGiftsOpen, setIsGiftsOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [streamEnded, setStreamEnded] = useState(false);
  const commentsEndRef = useRef(null);

  const hostId = liveStream?.hostId || liveStream?.id;
  const hostUsername = liveStream?.hostUsername || 'creador';
  const hostName = liveStream?.hostName || 'Spot Play';
  const hostAvatar = liveStream?.hostAvatar || '/icon-512.png';
  const liveTitle = liveStream?.title || '¡En Vivo en Spot Play! 🔴';
  const viewers = liveStream?.viewers || 1;

  // Escuchar comentarios en tiempo real desde Firestore
  useEffect(() => {
    if (!isOpen || !hostId) return;

    // Reportar entrada de espectador
    updateLiveViewers(hostId, 1);

    const unsubscribe = subscribeLiveComments(hostId, (newComments) => {
      if (newComments && newComments.length > 0) {
        setComments(newComments);
      }
    });

    return () => {
      unsubscribe();
      updateLiveViewers(hostId, -1);
    };
  }, [isOpen, hostId]);

  // Auto-scroll en comentarios
  useEffect(() => {
    if (commentsEndRef.current) {
      commentsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [comments]);

  // Si la transmisión en vivo se cierra desde el servidor
  useEffect(() => {
    if (!liveStream && isOpen) {
      setStreamEnded(true);
    }
  }, [liveStream, isOpen]);

  const handleSendComment = async (e) => {
    if (e) e.preventDefault();
    const text = newComment.trim();
    if (!text || !hostId) return;

    setNewComment('');
    await sendLiveComment(hostId, {
      user: currentUser?.username || 'espectador',
      text,
      avatar: currentUser?.avatar || null,
      isHost: false,
    });
  };

  const handleScreenTapLike = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const heartId = `${Date.now()}-${Math.random()}`;
    const newHeart = { id: heartId, x, y };

    setFloatingHearts((prev) => [...prev, newHeart]);
    setLikesCount((prev) => prev + 1);
    incrementLiveLikes(hostId, 1);

    setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((h) => h.id !== heartId));
    }, 1500);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between overflow-hidden select-none animate-in fade-in duration-200">
      {/* 🔴 ESCENARIO DE TRANSMISIÓN EN VIVO (Simulación interactiva y ambientación de estudio) */}
      <div
        onClick={handleScreenTapLike}
        className="absolute inset-0 bg-gradient-to-b from-[#140b22] via-[#07090e] to-[#040608] flex items-center justify-center cursor-pointer overflow-hidden"
      >
        {/* Iluminación Dinámica de Estudio */}
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-purple-600/30 rounded-full blur-[140px] animate-pulse pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-[#FE2C55]/25 rounded-full blur-[140px] animate-pulse pointer-events-none" style={{ animationDelay: '1.5s' }} />

        {/* Avatar Central del Creador Transmitiendo */}
        <div className="flex flex-col items-center gap-4 z-10 pointer-events-none">
          <div className="relative">
            <div className="w-32 h-32 rounded-full p-1 bg-gradient-to-tr from-amber-400 via-[#FE2C55] to-purple-600 shadow-[0_0_35px_rgba(254,44,85,0.6)] animate-pulse">
              <img
                src={hostAvatar}
                alt={hostUsername}
                className="w-full h-full rounded-full object-cover border-2 border-black"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/icon-512.png';
                }}
              />
            </div>
            <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-gradient-to-r from-red-600 to-pink-600 text-white font-black text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-lg border border-black flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-white animate-ping" />
              <span>EN VIVO</span>
            </span>
          </div>

          <div className="text-center">
            <h3 className="text-white text-lg font-black drop-shadow flex items-center justify-center gap-1.5">
              <span>{hostName}</span>
              <ShieldCheck size={16} className="text-[#ffb800] fill-[#ffb800]/20" />
            </h3>
            <p className="text-xs text-[#ffb800] font-bold">@{hostUsername}</p>
            <p className="text-xs text-zinc-300 mt-2 max-w-xs font-medium px-4 py-1.5 rounded-full bg-black/40 backdrop-blur-md border border-white/10">
              {liveTitle}
            </p>
          </div>
        </div>

        {/* 💖 Corazones flotantes interactivos al tocar la pantalla */}
        {floatingHearts.map((h) => (
          <div
            key={h.id}
            style={{ left: h.x - 14, top: h.y - 14 }}
            className="absolute pointer-events-none text-[#FE2C55] animate-float-heart drop-shadow-[0_0_10px_rgba(254,44,85,0.8)] z-30"
          >
            <Heart size={32} className="fill-[#FE2C55]" />
          </div>
        ))}
      </div>

      {/* 👑 CABECERA DEL LIVE (Host Info, Espectadores y Salida) */}
      <div className="relative z-20 flex items-center justify-between p-3.5 pt-[max(12px,env(safe-area-inset-top,12px))] bg-gradient-to-b from-black/80 to-transparent">
        <div className="flex items-center gap-2 bg-black/60 backdrop-blur-md p-1.5 pr-3 rounded-full border border-white/15">
          <img
            src={hostAvatar}
            alt={hostUsername}
            className="w-9 h-9 rounded-full object-cover border border-[#ffb800]"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/icon-512.png';
            }}
          />
          <div>
            <div className="flex items-center gap-1">
              <span className="text-xs font-black text-white truncate max-w-[110px]">{hostName}</span>
              <span className="bg-red-600 text-white font-black text-[8px] px-1.5 py-0.2 rounded-full uppercase tracking-wider animate-pulse">
                LIVE
              </span>
            </div>
            <div className="flex items-center gap-1 text-[10px] text-zinc-300">
              <Users size={11} className="text-amber-400" />
              <span>{viewers} espectadores</span>
            </div>
          </div>

          {onToggleFollow && currentUser?.id !== hostId && (
            <button
              onClick={() => onToggleFollow(hostId, hostUsername)}
              className={`ml-1 px-2.5 py-1 rounded-full text-[10px] font-black transition-all cursor-pointer ${
                isFollowing
                  ? 'bg-zinc-700 text-zinc-300'
                  : 'bg-gradient-to-r from-red-600 to-pink-600 text-white shadow-[0_0_8px_rgba(254,44,85,0.6)]'
              }`}
            >
              {isFollowing ? 'Siguiendo' : '+ Seguir'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsMuted(!isMuted)}
            className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white flex items-center justify-center cursor-pointer"
            title={isMuted ? 'Desmutear' : 'Mutear'}
          >
            {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white hover:bg-white/20 flex items-center justify-center cursor-pointer"
            title="Salir de la transmisión"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* 💬 ÁREA DE CHAT EN VIVO Y REGALOS */}
      <div className="relative z-20 p-3 pb-[max(14px,env(safe-area-inset-bottom,14px))] space-y-2 bg-gradient-to-t from-black via-black/80 to-transparent">
        {/* Contenedor de Comentarios en Tiempo Real */}
        <div className="h-44 overflow-y-auto no-scrollbar space-y-1.5 pr-2 pointer-events-auto">
          {comments.map((c, i) => (
            <div
              key={c.id || i}
              className="bg-black/55 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-white/10 text-xs text-white max-w-[85%] animate-in fade-in duration-150 inline-block"
            >
              <span className={`font-black mr-1.5 ${c.isHost ? 'text-amber-400' : 'text-cyan-300'}`}>
                @{c.user}{c.isHost ? ' (Creador):' : ':'}
              </span>
              <span className="text-zinc-100">{c.text}</span>
            </div>
          ))}
          <div ref={commentsEndRef} />
        </div>

        {/* 🎛️ BARRA DE INTERACCIÓN INFERIOR */}
        <div className="flex items-center gap-2 pt-1">
          <form onSubmit={handleSendComment} className="flex-1 flex items-center gap-1.5 bg-black/70 backdrop-blur-md rounded-full border border-white/20 px-3 py-1.5">
            <input
              type="text"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Envía un comentario en el LIVE..."
              className="flex-1 bg-transparent text-xs text-white placeholder-zinc-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!newComment.trim()}
              className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#ffb800] to-[#ff8800] text-black flex items-center justify-center disabled:opacity-30 cursor-pointer"
            >
              <Send size={13} className="ml-0.5" />
            </button>
          </form>

          {/* Botón de Regalos Virtuales */}
          <button
            onClick={() => setIsGiftsOpen(true)}
            className="w-10 h-10 rounded-full bg-gradient-to-tr from-pink-600 to-purple-600 text-white flex items-center justify-center shadow-[0_0_15px_rgba(236,72,153,0.5)] active:scale-95 transition-transform cursor-pointer border border-white/20"
            title="Enviar Regalo Virtual"
          >
            <Gift size={18} className="animate-pulse" />
          </button>

          {/* Botón de Corazones */}
          <button
            onClick={(e) => {
              handleScreenTapLike({
                currentTarget: { getBoundingClientRect: () => ({ left: 0, top: 0 }) },
                clientX: window.innerWidth * 0.75,
                clientY: window.innerHeight * 0.5,
              });
            }}
            className="w-10 h-10 rounded-full bg-[#FE2C55] text-white flex items-center justify-center shadow-[0_0_15px_rgba(254,44,85,0.6)] active:scale-90 transition-transform cursor-pointer"
            title="Dar Me Gusta"
          >
            <Heart size={20} className="fill-white" />
          </button>
        </div>
      </div>

      {/* Drawer de Regalos Virtuales */}
      {isGiftsOpen && (
        <GiftsDrawer
          isOpen={isGiftsOpen}
          onClose={() => setIsGiftsOpen(false)}
          targetCreator={{
            id: hostId,
            name: hostName,
            username: hostUsername,
            avatar: hostAvatar,
          }}
          currentUser={currentUser}
        />
      )}

      {/* Modal de Finalización del LIVE si el host terminó */}
      {streamEnded && (
        <div className="absolute inset-0 z-50 bg-black/90 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center animate-in fade-in duration-200">
          <div className="w-16 h-16 rounded-full bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-500 mb-4 animate-pulse">
            <X size={32} />
          </div>
          <h2 className="text-xl font-black text-white">Transmisión Finalizada</h2>
          <p className="text-xs text-zinc-300 mt-2 max-w-xs">
            @{hostUsername} ha finalizado su transmisión en vivo. ¡Gracias por participar y apoyar al creador!
          </p>
          <button
            onClick={onClose}
            className="mt-6 px-6 py-2.5 rounded-full bg-gradient-to-r from-[#ffb800] to-[#ff8800] text-black font-black text-xs uppercase tracking-wider shadow-lg active:scale-95 cursor-pointer"
          >
            Volver a Spot Play
          </button>
        </div>
      )}
    </div>
  );
}
