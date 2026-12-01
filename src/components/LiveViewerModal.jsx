import React, { useState, useEffect, useRef } from 'react';
import { X, Heart, Send, Gift, Users, Volume2, VolumeX, ShieldCheck, Radio, Wifi, Zap } from 'lucide-react';
import {
  subscribeLiveComments,
  sendLiveComment,
  incrementLiveLikes,
  updateLiveViewers,
  subscribeLiveStreamDoc,
  joinLiveRoomAsViewer,
  leaveLiveRoom,
  updateViewerHeartbeat,
  subscribeViewerDoc,
  sendViewerAnswer,
  addViewerCandidate,
  subscribeHostCandidates,
  RTC_ICE_SERVERS,
  createSafeIceCandidate,
} from '../firebase/liveStreamService';
import GiftsDrawer from './GiftsDrawer';

export default function LiveViewerModal({
  isOpen,
  liveStream,
  currentUser,
  onClose,
  onToggleFollow,
  onFollowCreator,
  isFollowing = false,
  isFollowingCreator = false,
  onOpenGifts,
}) {
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [likesCount, setLikesCount] = useState(liveStream?.likes || 0);
  const [floatingHearts, setFloatingHearts] = useState([]);
  const [isGiftsOpen, setIsGiftsOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [streamEnded, setStreamEnded] = useState(false);
  const [liveDocData, setLiveDocData] = useState(null);
  const [isWebRtcConnected, setIsWebRtcConnected] = useState(false);
  const [viewerSessionId] = useState(() => {
    const userPrefix = (currentUser?.id && currentUser.id !== 'guest')
      ? currentUser.id
      : (currentUser?.username && currentUser.username !== 'invitado' ? currentUser.username : 'user');
    return `${userPrefix}_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`;
  });

  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const remoteStreamRef = useRef(new MediaStream());
  const commentsEndRef = useRef(null);
  const isMutedRef = useRef(isMuted);

  // Mantener isMutedRef sincronizado
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  // 💖 Corazones flotantes interactivos estilo TikTok
  const triggerFloatingHeart = (x, y) => {
    const heartId = `${Date.now()}-${Math.random()}`;
    const newHeart = { id: heartId, x, y };
    setFloatingHearts((prev) => [...prev.slice(-30), newHeart]);
    setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((h) => h.id !== heartId));
    }, 1600);
  };

  const triggerRandomFloatingHeart = () => {
    const randomX = Math.floor(window.innerWidth * (0.65 + Math.random() * 0.28));
    const randomY = Math.floor(window.innerHeight * (0.55 + Math.random() * 0.3));
    triggerFloatingHeart(randomX, randomY);
  };

  // 🔇 SILENCIADOR DE FONDO PERMANENTE:
  // Congela y silencia al 100% cualquier video o audio del Feed mientras el espectador esté en el Live
  useEffect(() => {
    if (!isOpen) return;

    const silenceBackgroundFeed = () => {
      document.querySelectorAll('video, audio').forEach((media) => {
        if (media === remoteVideoRef.current || media === remoteAudioRef.current) return;
        try {
          if (!media.paused) media.pause();
          media.muted = true;
          media.volume = 0;
        } catch (e) {}
      });
    };

    silenceBackgroundFeed();
    const interval = setInterval(silenceBackgroundFeed, 200);

    return () => {
      clearInterval(interval);
    };
  }, [isOpen]);

  // 💡 Pantalla SIEMPRE activa (Screen WakeLock): evita que el celular de Erik se suspenda o apague
  useEffect(() => {
    if (!isOpen) return;

    let wakeLockSentinel = null;
    const acquireWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && navigator.wakeLock.request) {
          wakeLockSentinel = await navigator.wakeLock.request('screen');
        }
      } catch (err) {}
    };

    acquireWakeLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !wakeLockSentinel) {
        acquireWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (wakeLockSentinel && wakeLockSentinel.release) {
        wakeLockSentinel.release().catch(() => {});
        wakeLockSentinel = null;
      }
    };
  }, [isOpen]);

  const effectiveOnToggleFollow = onToggleFollow || onFollowCreator;
  const effectiveIsFollowing = isFollowing || isFollowingCreator;

  const hostId = liveStream?.hostId || liveStream?.id;
  const hostUsername = liveDocData?.hostUsername || liveStream?.hostUsername || 'creador';
  const hostName = liveDocData?.hostName || liveStream?.hostName || 'Spot Play';
  const hostAvatar = liveDocData?.hostAvatar || liveStream?.hostAvatar || '/icon-512.png';
  const liveTitle = liveDocData?.title || liveStream?.title || '¡En Vivo en Spot Play! 🔴';
  const viewers = typeof liveDocData?.viewers === 'number'
    ? liveDocData.viewers
    : (typeof liveStream?.viewers === 'number' ? liveStream.viewers : 0);
  const previewFrame = liveDocData?.previewFrame || null;

  // 1. Escuchar datos en tiempo real del documento del LIVE (Preview frame, viewers, likes, estado)
  useEffect(() => {
    if (!isOpen || !hostId) return;

    let streamEndedDebounceTimer = null;

    // Latido de presencia activo cada 8 segundos
    const heartbeatTimer = setInterval(() => {
      updateViewerHeartbeat(hostId, viewerSessionId);
    }, 8000);

    const handleViewerLeave = () => {
      leaveLiveRoom(hostId, viewerSessionId);
    };

    window.addEventListener('beforeunload', handleViewerLeave);
    window.addEventListener('pagehide', handleViewerLeave);

    const unsubDoc = subscribeLiveStreamDoc(hostId, (docData) => {
      if (!docData || docData.status === 'ended') {
        if (!streamEndedDebounceTimer) {
          streamEndedDebounceTimer = setTimeout(() => {
            setStreamEnded(true);
          }, 3500);
        }
      } else {
        if (streamEndedDebounceTimer) {
          clearTimeout(streamEndedDebounceTimer);
          streamEndedDebounceTimer = null;
        }
        setStreamEnded(false);
        setLiveDocData(docData);
        if (typeof docData.likes === 'number') {
          setLikesCount((prev) => {
            const newLikes = docData.likes;
            if (newLikes > prev) {
              const diff = Math.min(newLikes - prev, 8);
              for (let i = 0; i < diff; i++) {
                setTimeout(triggerRandomFloatingHeart, i * 120);
              }
            }
            return newLikes;
          });
        }
      }
    });

    const unsubComments = subscribeLiveComments(hostId, (newComments) => {
      if (newComments && newComments.length > 0) {
        setComments(newComments);
      }
    });

    return () => {
      clearInterval(heartbeatTimer);
      window.removeEventListener('beforeunload', handleViewerLeave);
      window.removeEventListener('pagehide', handleViewerLeave);
      if (streamEndedDebounceTimer) clearTimeout(streamEndedDebounceTimer);
      unsubDoc();
      unsubComments();
      leaveLiveRoom(hostId, viewerSessionId);
    };
  }, [isOpen, hostId, viewerSessionId]);

  // 2. 📡 WebRTC: Conectar video y audio en tiempo real directamente desde la cámara del streamer
  useEffect(() => {
    if (!isOpen || !hostId) return;

    let pc = null;
    let unsubDoc = () => {};
    let unsubHostCand = () => {};
    let offerProcessed = false;

    const initWebRTC = async () => {
      try {
        await joinLiveRoomAsViewer(hostId, viewerSessionId, {
          username: currentUser?.username || 'espectador',
        });

        pc = new RTCPeerConnection({
          iceServers: RTC_ICE_SERVERS,
          iceCandidatePoolSize: 2,
        });
        peerConnectionRef.current = pc;

        // Cuando llega una pista de audio o video remota desde la cámara del creador
        pc.ontrack = (event) => {
          let stream = event.streams && event.streams[0] ? event.streams[0] : null;
          if (!stream) {
            if (!remoteStreamRef.current) remoteStreamRef.current = new MediaStream();
            if (!remoteStreamRef.current.getTracks().some((t) => t.id === event.track.id)) {
              remoteStreamRef.current.addTrack(event.track);
            }
            stream = remoteStreamRef.current;
          } else {
            remoteStreamRef.current = stream;
          }

          if (remoteVideoRef.current && stream) {
            remoteVideoRef.current.srcObject = stream;
            // Intentar reproducir con sonido inmediatamente si el navegador móvil lo permite tras el toque de entrada
            remoteVideoRef.current.muted = false;
            remoteVideoRef.current.play().then(() => {
              setIsMuted(false);
              isMutedRef.current = false;
              setIsWebRtcConnected(true);
            }).catch(() => {
              // Si la política de autoplay móvil restringe sonido inicial, reproducir silenciado y permitir desmutear con un tap
              if (remoteVideoRef.current) {
                remoteVideoRef.current.muted = true;
                remoteVideoRef.current.play().then(() => setIsWebRtcConnected(true)).catch(() => {});
              }
            });
          }

          if (remoteAudioRef.current && stream) {
            remoteAudioRef.current.srcObject = stream;
            remoteAudioRef.current.muted = false;
            remoteAudioRef.current.play().catch(() => {
              if (remoteAudioRef.current) {
                remoteAudioRef.current.muted = true;
                remoteAudioRef.current.play().catch(() => {});
              }
            });
          }

          setIsWebRtcConnected(true);
        };

        // Enviar candidatos ICE del espectador
        pc.onicecandidate = (event) => {
          if (event.candidate) {
            addViewerCandidate(hostId, viewerSessionId, event.candidate);
          }
        };

        pc.oniceconnectionstatechange = () => {
          if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
            setIsWebRtcConnected(true);
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            setIsWebRtcConnected(true);
          }
        };

        let isOfferSet = false;
        const pendingHostCandidates = [];

        // Escuchar candidatos ICE del Host mediante subcolección dedicada (sin límites ni colisiones)
        unsubHostCand = subscribeHostCandidates(hostId, viewerSessionId, async (candData) => {
          const safeCand = createSafeIceCandidate(candData);
          if (!safeCand) return;
          if (isOfferSet && pc.remoteDescription) {
            try {
              await pc.addIceCandidate(safeCand);
            } catch (e) {}
          } else {
            pendingHostCandidates.push(safeCand);
          }
        });

        // Escuchar documento del espectador para recibir la oferta SDP del host
        unsubDoc = subscribeViewerDoc(hostId, viewerSessionId, async (data) => {
          if (!data || !pc) return;

          // 1. Procesar oferta SDP una sola vez
          if (data.offer && !offerProcessed) {
            offerProcessed = true;
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
              isOfferSet = true;
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);

              // Esperar brevemente a que STUN recolecte candidatos para incluirlos directamente en el answer SDP
              await new Promise((resolve) => {
                if (pc.iceGatheringState === 'complete') {
                  resolve();
                } else {
                  const checkState = () => {
                    if (pc.iceGatheringState === 'complete') {
                      pc.removeEventListener('icegatheringstatechange', checkState);
                      resolve();
                    }
                  };
                  pc.addEventListener('icegatheringstatechange', checkState);
                  setTimeout(resolve, 800);
                }
              });

              await sendViewerAnswer(hostId, viewerSessionId, {
                type: 'answer',
                sdp: pc.localDescription?.sdp || answer.sdp,
              });

              // Aplicar candidatos que hayan llegado antes de la oferta
              for (const c of pendingHostCandidates) {
                try {
                  await pc.addIceCandidate(c);
                } catch (e) {}
              }
              pendingHostCandidates.length = 0;
            } catch (e) {
              console.warn('Error en respuesta WebRTC de espectador:', e);
            }
          }
        });
      } catch (err) {
        console.warn('Error conectando WebRTC viewer:', err);
      }
    };

    initWebRTC();

    return () => {
      unsubDoc();
      if (typeof unsubHostCand === 'function') unsubHostCand();
      leaveLiveRoom(hostId, viewerSessionId);
      if (pc) {
        try {
          pc.close();
        } catch (e) {}
      }
      peerConnectionRef.current = null;
      setIsWebRtcConnected(false);
    };
  }, [isOpen, hostId, viewerSessionId]);

  // Auto-scroll en comentarios
  useEffect(() => {
    if (commentsEndRef.current) {
      commentsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [comments]);

  const handleUnmute = () => {
    isMutedRef.current = false;
    setIsMuted(false);
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = false;
      remoteVideoRef.current.volume = 1.0;
      remoteVideoRef.current.play().catch(() => {});
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = 1.0;
      remoteAudioRef.current.play().catch(() => {});
    }
  };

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
    // Si estaba silenciado por política de autoplay móvil, activar sonido en el primer tap
    if (isMuted) {
      handleUnmute();
    }

    const rect = e?.currentTarget?.getBoundingClientRect
      ? e.currentTarget.getBoundingClientRect()
      : { left: 0, top: 0 };
    const clientX = e?.clientX ?? (window.innerWidth * 0.75);
    const clientY = e?.clientY ?? (window.innerHeight * 0.5);
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    triggerFloatingHeart(x, y);
    setLikesCount((prev) => prev + 1);
    incrementLiveLikes(hostId, 1);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between overflow-hidden select-none animate-in fade-in duration-200">
      {/* 🔴 ESCENARIO DE TRANSMISIÓN EN VIVO REAL (Doble Capa: Fotogramas HD Continuos + WebRTC Fluido) */}
      <div
        onClick={handleScreenTapLike}
        className="absolute inset-0 bg-black flex items-center justify-center cursor-pointer overflow-hidden"
      >
        {/* 1. Capa Base HD (Fotogramas de cámara en vivo directos: NUNCA SE PONE NEGRA) */}
        {previewFrame ? (
          <img
            src={previewFrame}
            alt="Cámara en vivo"
            className="absolute inset-0 w-full h-full object-cover z-0"
          />
        ) : (
          /* Iluminación de estudio inicial mientras llega la primera señal */
          <div className="absolute inset-0 bg-gradient-to-b from-[#140b22] via-[#07090e] to-[#040608] flex items-center justify-center z-0">
            <div className="absolute -top-32 -left-32 w-96 h-96 bg-purple-600/30 rounded-full blur-[140px] animate-pulse pointer-events-none" />
            <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-[#FE2C55]/25 rounded-full blur-[140px] animate-pulse pointer-events-none" style={{ animationDelay: '1.5s' }} />

            <div className="flex flex-col items-center gap-4 z-10 pointer-events-none">
              <div className="relative">
                <div className="w-28 h-28 rounded-full p-1 bg-gradient-to-tr from-amber-400 via-[#FE2C55] to-purple-600 shadow-[0_0_35px_rgba(254,44,85,0.6)] animate-pulse">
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
                <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-gradient-to-r from-red-600 to-pink-600 text-white font-black text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full shadow-lg border border-black flex items-center gap-1 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                  <span>CONECTANDO</span>
                </span>
              </div>

              <div className="text-center">
                <h3 className="text-white text-base font-black drop-shadow flex items-center justify-center gap-1.5">
                  <span>{hostName}</span>
                  <ShieldCheck size={15} className="text-[#ffb800] fill-[#ffb800]/20" />
                </h3>
                <p className="text-xs text-[#ffb800] font-bold">@{hostUsername}</p>
                <div className="flex items-center justify-center gap-1.5 mt-2 px-3 py-1 rounded-full bg-black/60 border border-white/10 text-[11px] text-zinc-300">
                  <Radio size={12} className="text-red-500 animate-pulse" />
                  <span>Sintonizando cámara en vivo...</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. Capa Superior: Video WebRTC fluido (30fps) + Audio de micrófono sincronizado */}
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          muted={isMuted}
          onPlaying={() => setIsWebRtcConnected(true)}
          className={`absolute inset-0 w-full h-full object-cover z-10 transition-opacity duration-300 ${
            isWebRtcConnected ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <audio
          ref={remoteAudioRef}
          autoPlay
          playsInline
          muted={isMuted}
          className="hidden"
        />

        {/* Badge flotante de señal en vivo activa sobre el video */}
        <div className="absolute top-16 left-3.5 z-20 pointer-events-none flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-[10px] text-white font-black shadow-md">
          {isWebRtcConnected ? (
            <>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span className="text-emerald-400 uppercase tracking-wider font-extrabold flex items-center gap-1">
                <Zap size={11} className="fill-emerald-400" /> 30 FPS EN DIRECTO
              </span>
              <Wifi size={11} className="text-emerald-400 ml-0.5" />
            </>
          ) : (
            <>
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
              <span className="text-red-400 uppercase tracking-wider font-extrabold">CÁMARA EN VIVO</span>
            </>
          )}
        </div>

        {/* 🔊 Píldora para activar audio */}
        {isMuted && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleUnmute();
            }}
            className="absolute top-28 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-gradient-to-r from-amber-500 to-pink-600 text-white text-xs font-black flex items-center gap-2 shadow-[0_0_20px_rgba(255,184,0,0.6)] active:scale-95 animate-bounce cursor-pointer border border-white/20"
          >
            <VolumeX size={15} className="text-white" />
            <span>Toca para activar sonido 🔊</span>
          </button>
        )}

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
      <div className="relative z-20 flex items-center justify-between p-3.5 pt-[max(12px,env(safe-area-inset-top,12px))] bg-gradient-to-b from-black/85 via-black/40 to-transparent">
        <div className="flex items-center gap-2 bg-black/60 backdrop-blur-md p-1.5 pr-3 rounded-full border border-white/15 shadow-lg">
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
            <div className="flex items-center gap-1.5 text-[10px] text-zinc-300">
              <span className="flex items-center gap-0.5 text-amber-400 font-bold">
                <Users size={11} />
                <span>{viewers}</span>
              </span>
              <span>•</span>
              <span className="flex items-center gap-0.5 text-pink-400 font-bold">
                <Heart size={10} className="fill-pink-400" />
                <span>{likesCount}</span>
              </span>
            </div>
          </div>

          {effectiveOnToggleFollow && currentUser?.id !== hostId && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                effectiveOnToggleFollow(hostId, hostUsername);
              }}
              className={`ml-1 px-2.5 py-1 rounded-full text-[10px] font-black transition-all cursor-pointer ${
                effectiveIsFollowing
                  ? 'bg-zinc-700 text-zinc-300'
                  : 'bg-gradient-to-r from-red-600 to-pink-600 text-white shadow-[0_0_8px_rgba(254,44,85,0.6)]'
              }`}
            >
              {effectiveIsFollowing ? 'Siguiendo' : '+ Seguir'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsMuted(!isMuted)}
            className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white flex items-center justify-center cursor-pointer shadow-md"
            title={isMuted ? 'Desmutear' : 'Mutear'}
          >
            {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white hover:bg-white/20 flex items-center justify-center cursor-pointer shadow-md"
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
              className="bg-black/65 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-white/10 text-xs text-white max-w-[85%] animate-in fade-in duration-150 inline-block shadow"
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
          <form onSubmit={handleSendComment} className="flex-1 flex items-center gap-1.5 bg-black/70 backdrop-blur-md rounded-full border border-white/20 px-3 py-1.5 shadow">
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