import React, { useState, useEffect } from 'react';
import { ArrowLeft, UserPlus, Check, MessageSquare, Share2, Play, Edit3, Flag, Flame } from 'lucide-react';
import { formatNumber } from '../utils/format';
import { resolveMediaUrl } from '../utils/apiUrl';
import { extractVideoThumbnail } from '../utils/thumbnailUtils';

function CreatorVideoThumb({ video }) {
  const [imgError, setImgError] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [extractedThumb, setExtractedThumb] = useState(null);

  const rawThumb = video.cover || video.thumbnail;
  const isDataThumb = rawThumb && typeof rawThumb === 'string' && rawThumb.startsWith('data:image');
  const isUserUpload = Boolean(video.isUserUploaded || (video.id && video.id.startsWith('uploaded-')));

  const thumbUrl = (isUserUpload && !isDataThumb)
    ? ''
    : (rawThumb ? resolveMediaUrl(rawThumb) : '');
  const videoUrl = video.videoUrl ? resolveMediaUrl(video.videoUrl) : '';

  useEffect(() => {
    let isMounted = true;
    if ((imgError || !thumbUrl) && !extractedThumb && (video.videoBlob || videoUrl)) {
      extractVideoThumbnail(video.videoBlob || videoUrl, 0.2)
        .then((dataUrl) => {
          if (isMounted && dataUrl) {
            setExtractedThumb(dataUrl);
          }
        })
        .catch(() => {});
    }
    return () => { isMounted = false; };
  }, [imgError, thumbUrl, extractedThumb, video.videoBlob, videoUrl]);

  if (isDataThumb) {
    return (
      <img
        src={rawThumb}
        alt={video.description || 'Video'}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
      />
    );
  }

  if (extractedThumb) {
    return (
      <img
        src={extractedThumb}
        alt={video.description || 'Video'}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
      />
    );
  }

  if (thumbUrl && !imgError) {
    return (
      <img
        src={thumbUrl}
        alt={video.description || 'Video'}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        loading="lazy"
        onError={() => setImgError(true)}
      />
    );
  }

  if (videoUrl && !videoError) {
    const cleanSrc = videoUrl.startsWith('blob:') || videoUrl.startsWith('data:')
      ? videoUrl
      : `${videoUrl}#t=0.001`;

    return (
      <video
        src={cleanSrc}
        className="w-full h-full object-cover pointer-events-none"
        muted
        playsInline
        preload="auto"
        onLoadedData={(e) => {
          try {
            if (e.currentTarget.currentTime === 0) {
              e.currentTarget.currentTime = 0.1;
            }
          } catch (err) {}
        }}
        onError={() => setVideoError(true)}
      />
    );
  }

  return (
    <div className="w-full h-full bg-gradient-to-br from-zinc-800 to-zinc-950 flex flex-col items-center justify-center p-2 text-center select-none">
      <Play size={18} className="text-amber-400 mb-1 opacity-80" />
      <span className="text-[9px] text-zinc-300 font-medium line-clamp-2 leading-tight">
        {video.description || 'Spot Play'}
      </span>
    </div>
  );
}

export default function CreatorProfileView({
  creator,
  creatorVideos = [],
  onBack,
  onToggleFollow,
  onSelectVideo,
  onOpenMessage,
  currentUser,
  onOpenMyProfile,
  onEditVideo,
  onOpenPromote,
  onOpenReport,
  activeLiveMap = {},
  onOpenLiveViewer,
}) {
  if (!creator) return null;

  const isCurrentUserLeonardo = Boolean(
    currentUser && (
      currentUser.id === 'user-1794726360816' ||
      currentUser.email === 'leonardoescarlata6@gmail.com' ||
      currentUser.username?.toLowerCase() === 'leonardo' ||
      currentUser.username?.toLowerCase() === 'spot play'
    )
  );

  const isOwn = Boolean(
    creator.isOwn ||
    (currentUser && currentUser.id !== 'guest' && (
      creator.id === currentUser.id ||
      (currentUser.username && creator.username?.toLowerCase() === currentUser.username?.toLowerCase()) ||
      (currentUser.name && creator.name?.toLowerCase() === currentUser.name?.toLowerCase())
    )) ||
    (isCurrentUserLeonardo && (
      creator.id === 'me' ||
      creator.id === 'user-1794726360816' ||
      creator.username?.toLowerCase() === 'leonardo' ||
      creator.username?.toLowerCase() === 'spot play' ||
      creator.name?.toLowerCase().includes('leonardo') ||
      creator.name?.toLowerCase().includes('spot play')
    ))
  );

  // 📈 Contador General Dinámico de Likes del Creador en Modo Real: suma exacta de likes en sus videos
  const creatorPublishedLikes = creatorVideos.reduce(
    (sum, v) => sum + (typeof v.stats?.likes === 'number' ? v.stats.likes : 0),
    0
  );
  const totalCreatorLikes = creatorPublishedLikes;

  // Base de seguidores y seguidos calculada en vivo en Modo Real
  const followersCount = typeof creator.followersCount === 'number'
    ? creator.followersCount
    : (parseInt(creator.followersCount, 10) || (creator.isFollowing ? 1 : 0));
  const followingCount = typeof creator.followingCount === 'number' ? creator.followingCount : 0;

  // 🔴 Detección si este perfil está transmitiendo en vivo actualmente
  const isThisCreatorLeonardo =
    creator.id === 'user-1794726360816' ||
    creator.id === 'me' ||
    creator.username?.toLowerCase() === 'spot play' ||
    creator.username?.toLowerCase() === 'spotplay' ||
    creator.username?.toLowerCase() === 'leonardo';

  const isCreatorLive = Boolean(
    activeLiveMap && (
      (creator.id && activeLiveMap[String(creator.id)]) ||
      (creator.username && activeLiveMap[creator.username.toLowerCase()]) ||
      (creator.username && activeLiveMap[creator.username.toLowerCase().replace(/\s+/g, '')]) ||
      (isThisCreatorLeonardo && (
        activeLiveMap['user-1794726360816'] ||
        activeLiveMap['me'] ||
        activeLiveMap['spot play'] ||
        activeLiveMap['@spot play'] ||
        activeLiveMap['spotplay'] ||
        activeLiveMap['leonardo']
      ))
    )
  );

  const liveStreamData = isCreatorLive
    ? (
      (creator.id && activeLiveMap[String(creator.id)]) ||
      (creator.username && activeLiveMap[creator.username.toLowerCase()]) ||
      (creator.username && activeLiveMap[creator.username.toLowerCase().replace(/\s+/g, '')]) ||
      activeLiveMap['user-1794726360816'] ||
      activeLiveMap['me'] ||
      activeLiveMap['spot play'] ||
      activeLiveMap['@spot play'] ||
      activeLiveMap['spotplay'] ||
      activeLiveMap['leonardo']
    )
    : null;

  return (
    <div className="absolute inset-0 z-40 bg-[#121316] overflow-y-auto overscroll-y-contain touch-pan-y no-scrollbar flex flex-col animate-in slide-in-from-right duration-200 text-white pb-20 select-none">
      {/* Top Navbar */}
      <div className="sticky top-0 z-20 flex items-center justify-between px-4 py-3 bg-[#121316]/90 backdrop-blur-md border-b border-white/10">
        <button onClick={onBack} className="p-1 text-white hover:text-zinc-300 active:scale-90 cursor-pointer">
          <ArrowLeft size={22} />
        </button>
        <span className="text-sm font-bold truncate max-w-[200px]">@{creator.username}</span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              if (navigator.clipboard) navigator.clipboard.writeText(window.location.href);
              alert('¡Enlace de perfil copiado!');
            }}
            className="p-1 text-white hover:text-zinc-300 cursor-pointer"
            title="Compartir perfil"
          >
            <Share2 size={20} />
          </button>
          {!isOwn && onOpenReport && (
            <button
              onClick={() => onOpenReport({ 
                author: creator, 
                id: `creator-${creator.id}`, 
                title: `Perfil de creador: @${creator.username}`,
                description: `Denuncia directa contra la cuenta de @${creator.username}` 
              })}
              className="p-1 text-zinc-400 hover:text-red-400 transition-colors cursor-pointer"
              title="Denunciar o bloquear este creador"
            >
              <Flag size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Creator Info */}
      <div className="pt-5 px-4 flex flex-col items-center text-center">
        <div className="relative mb-3">
          <div
            onClick={() => {
              if (isCreatorLive && onOpenLiveViewer) {
                onOpenLiveViewer(liveStreamData || creator);
              }
            }}
            className={
              isCreatorLive
                ? 'p-1 rounded-full bg-gradient-to-tr from-red-600 via-pink-600 to-amber-500 shadow-[0_0_25px_rgba(239,68,68,0.85)] animate-pulse cursor-pointer'
                : ''
            }
            title={isCreatorLive ? '🔴 ¡En Vivo! Toca para ver' : creator.name}
          >
            <img
              src={resolveMediaUrl(creator.avatar)}
              alt={creator.name}
              className={`w-24 h-24 rounded-full object-cover border-2 shadow-xl ${
                isCreatorLive
                  ? 'border-white'
                  : isOwn
                  ? 'border-amber-400'
                  : 'border-white/20'
              }`}
            />
          </div>
          {isCreatorLive ? (
            <button
              onClick={() => {
                if (onOpenLiveViewer) {
                  onOpenLiveViewer(liveStreamData || creator);
                }
              }}
              className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-red-600 to-pink-600 text-white text-[10px] font-black uppercase tracking-wider border-2 border-black shadow-lg animate-pulse flex items-center gap-1 cursor-pointer active:scale-95"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
              <span>LIVE</span>
            </button>
          ) : (
            creator.isVerified && (
              <span className="absolute bottom-0 right-1 w-5 h-5 rounded-full bg-cyan-400 text-black flex items-center justify-center text-xs font-black ring-2 ring-[#121316]">
                ✓
              </span>
            )
          )}
        </div>

        <h1 className="text-base font-bold text-white mb-0.5">{creator.name || creator.username}</h1>
        <p className="text-xs text-zinc-400 mb-3">@{creator.username}</p>

        {/* 🔴 Botón destacado para unirse al LIVE si el creador está transmitiendo */}
        {isCreatorLive && (
          <button
            onClick={() => onOpenLiveViewer && onOpenLiveViewer(liveStreamData || creator)}
            className="w-full max-w-xs mb-3 py-2.5 px-4 rounded-2xl bg-gradient-to-r from-red-600 via-pink-600 to-amber-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(239,68,68,0.7)] animate-pulse cursor-pointer active:scale-95 border border-white/20"
          >
            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
            <span>🔴 Ver Transmisión en Vivo Ahora</span>
          </button>
        )}

        {/* Stats */}
        <div className="flex items-center justify-center gap-6 mb-4">
          <div>
            <p className="text-sm font-bold text-white">{formatNumber(followingCount)}</p>
            <p className="text-[10px] text-zinc-400">Siguiendo</p>
          </div>
          <div className="w-[1px] h-5 bg-white/10" />
          <div>
            <p className="text-sm font-bold text-white">
              {formatNumber(followersCount)}
            </p>
            <p className="text-[10px] text-zinc-400">Seguidores</p>
          </div>
          <div className="w-[1px] h-5 bg-white/10" />
          <div>
            <p className="text-sm font-bold text-white">
              {formatNumber(totalCreatorLikes)}
            </p>
            <p className="text-[10px] text-zinc-400">Me gusta</p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 mb-4 w-full max-w-xs">
          {isOwn ? (
            <button
              onClick={() => {
                onBack();
                if (onOpenMyProfile) onOpenMyProfile();
              }}
              className="flex-1 py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-amber-400 via-[#ffa000] to-amber-500 text-black shadow-lg flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
            >
              <Edit3 size={15} />
              <span>Administrar Mi Perfil de Creador</span>
            </button>
          ) : (
            <>
              <button
                onClick={() => onToggleFollow(creator.id, creator.username)}
                className={`flex-1 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all active:scale-95 shadow-md cursor-pointer ${
                  creator.isFollowing
                    ? 'bg-zinc-800 text-emerald-400 border border-emerald-500/30 hover:bg-zinc-700'
                    : 'bg-gradient-to-r from-[#ffb800] via-[#ffa000] to-[#ff8800] text-black shadow-[0_0_15px_rgba(255,184,0,0.35)] hover:brightness-110'
                }`}
              >
                {creator.isFollowing ? (
                  <>
                    <Check size={14} strokeWidth={3} />
                    <span>Siguiendo</span>
                  </>
                ) : (
                  <>
                    <UserPlus size={14} strokeWidth={2.5} />
                    <span>+ Seguir</span>
                  </>
                )}
              </button>

              <button
                onClick={() => onOpenMessage(creator)}
                className="px-4 py-2 bg-white/10 hover:bg-white/15 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors active:scale-95 cursor-pointer"
              >
                <MessageSquare size={14} />
                <span>Mensaje</span>
              </button>
            </>
          )}
        </div>

        {/* Bio */}
        <p className="text-xs text-zinc-300 max-w-xs mb-5">
          {creator.bio || 'Creador de contenido visual y experiencias inmersivas ✨🎥'}
        </p>
      </div>

      {/* Videos Section */}
      <div className="border-t border-white/10 p-2">
        <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-2 px-1">
          Videos ({creatorVideos.length})
        </h3>
        <div className="grid grid-cols-3 gap-1">
          {creatorVideos.map((video) => (
            <div
              key={video.id}
              onClick={() => onSelectVideo(video.id, creator)}
              className="relative aspect-3/4 bg-zinc-900 rounded overflow-hidden cursor-pointer group active:scale-[0.98] transition-transform"
            >
              <CreatorVideoThumb video={video} />
              <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent transition-colors" />

              {/* Botón Editar si es tu propio perfil */}
              {isOwn && onEditVideo && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditVideo(video);
                  }}
                  className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-black/80 hover:bg-amber-400 hover:text-black text-white text-[9px] font-bold border border-white/20 z-10 flex items-center gap-1 shadow-md active:scale-95 transition-all"
                  title="Editar este video"
                >
                  <Edit3 size={10} />
                  <span>Editar</span>
                </button>
              )}

              {/* Fila Inferior: Contador de Vistas (Izquierda) + Botón Impulsar (Derecha) */}
              <div className="absolute bottom-1 left-1 right-1 flex items-center justify-between z-10 pointer-events-none gap-0.5">
                <div className="flex items-center gap-0.5 text-[9.5px] text-white font-medium drop-shadow pointer-events-auto shrink-0">
                  <Play size={9} className="fill-white" />
                  <span>{formatNumber(typeof video.stats?.views === 'number' ? video.stats.views : (typeof video.views === 'number' ? video.views : 0))}</span>
                </div>

                {/* Botón Promocionar / Impulsar con SpotCoins */}
                {isOwn && onOpenPromote && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenPromote(video);
                    }}
                    className="pointer-events-auto px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-400 to-[#ffb800] text-black text-[8.5px] font-black border border-amber-300/40 flex items-center gap-0.5 shadow-md active:scale-90 hover:brightness-110 cursor-pointer shrink-0"
                    title="Impulsar visibilidad de este video con SpotCoins"
                  >
                    <Flame size={9} className="fill-black stroke-black" />
                    <span>{video.isPromoted ? 'En Pauta' : 'Impulsar'}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
