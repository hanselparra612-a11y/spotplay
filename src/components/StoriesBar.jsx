import React from 'react';

export default function StoriesBar({
  creators = [],
  activeLiveStreams = [],
  activeLiveMap = {},
  onSelectCreator,
  onOpenLiveViewer,
}) {
  const activeStreams = activeLiveStreams || [];
  const liveMap = activeLiveMap || {};

  // 🔴 1. Creadores con Transmisión en Vivo Activa (Aparecen siempre de primeros a la izquierda)
  const liveIds = new Set();
  const liveCards = activeStreams.map((stream) => {
    const id = stream.hostId || stream.id;
    liveIds.add(String(id));
    if (stream.hostUsername) {
      liveIds.add(stream.hostUsername.toLowerCase());
      liveIds.add(stream.hostUsername.toLowerCase().replace(/\s+/g, ''));
    }
    return {
      id: `live_${id}`,
      originalId: id,
      username: stream.hostUsername || 'spot play',
      name: stream.hostName || 'Spot Play',
      avatar: stream.hostAvatar || '/icon-512.png',
      isLive: true,
      liveData: stream,
    };
  });

  // 2. Otros creadores de historias que no estén emitiendo en vivo en este instante
  const otherCreators = creators.filter((c) => {
    const idStr = String(c.id);
    const uStr = c.username?.toLowerCase();
    const uNoSpace = uStr?.replace(/\s+/g, '');
    const isLiveInMap = Boolean(
      (c.id && liveMap[String(c.id)]) ||
      (c.username && liveMap[c.username.toLowerCase()]) ||
      (c.username && liveMap[c.username.toLowerCase().replace(/\s+/g, '')])
    );
    if (isLiveInMap) return false;
    return !liveIds.has(idStr) && !liveIds.has(uStr) && !liveIds.has(uNoSpace);
  });

  const displayList = [...liveCards, ...otherCreators];

  return (
    <div className="w-full px-3 py-1 flex items-center gap-3.5 overflow-x-auto no-scrollbar pointer-events-auto select-none">
      {displayList.map((creator, idx) => {
        const isLive = Boolean(creator.isLive);
        const liveData = creator.liveData || null;

        const handleClick = () => {
          if (isLive && onOpenLiveViewer) {
            onOpenLiveViewer(liveData || creator);
          } else if (onSelectCreator) {
            onSelectCreator(creator);
          }
        };

        return (
          <div
            key={creator.id || idx}
            onClick={handleClick}
            className="flex flex-col items-center gap-1 cursor-pointer shrink-0 group active:scale-95 transition-transform"
            title={isLive ? `🔴 @${creator.username} está en vivo. Toca para ver` : `@${creator.username}`}
          >
            {/* Avatar con aro animado de gradiente (Rojo/Rosa Neón pulsante si está en LIVE) */}
            <div
              className={`relative p-[2.5px] rounded-full transition-all group-hover:scale-105 ${
                isLive
                  ? 'bg-gradient-to-tr from-red-600 via-pink-600 to-amber-500 shadow-[0_0_15px_rgba(239,68,68,0.9)] animate-pulse'
                  : 'bg-gradient-to-tr from-amber-400 via-[#FE2C55] to-purple-600 shadow-[0_0_12px_rgba(245,158,11,0.4)]'
              }`}
            >
              <img
                src={creator.avatar}
                alt={creator.username}
                className="w-12 h-12 rounded-full object-cover border-2 border-black"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/icon-512.png';
                }}
              />
              {/* Badge LIVE o NUEVO */}
              <span
                className={`absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded-full text-[8px] font-black uppercase tracking-wider text-white border border-black shadow ${
                  isLive ? 'bg-gradient-to-r from-red-600 to-pink-600 animate-pulse flex items-center gap-0.5' : 'bg-cyan-500'
                }`}
              >
                {isLive ? (
                  <>
                    <span className="w-1 h-1 rounded-full bg-white animate-ping" />
                    <span>LIVE</span>
                  </>
                ) : (
                  'NUEVO'
                )}
              </span>
            </div>

            {/* Handle / Nombre */}
            <span className={`text-[10px] font-semibold truncate max-w-[62px] text-center ${
              isLive ? 'text-red-400 font-extrabold' : 'text-zinc-300'
            }`}>
              @{creator.username}
            </span>
          </div>
        );
      })}
    </div>
  );
}
