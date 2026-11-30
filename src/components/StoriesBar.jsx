import React from 'react';

export default function StoriesBar({
  creators = [],
  activeLiveMap = {},
  onSelectCreator,
  onOpenLiveViewer,
}) {
  // Ordenar para que los creadores que están en vivo aparezcan de primeros a la izquierda
  const sortedCreators = [...creators].sort((a, b) => {
    const isLiveA = Boolean(
      activeLiveMap && (
        (a.id && activeLiveMap[String(a.id)]) ||
        (a.username && activeLiveMap[a.username.toLowerCase()]) ||
        ((a.id === 'user-1794726360816' || a.username?.toLowerCase() === 'spot play' || a.username?.toLowerCase() === 'leonardo') && (
          activeLiveMap['user-1794726360816'] || activeLiveMap['spot play'] || activeLiveMap['leonardo'] || activeLiveMap['me']
        ))
      )
    );
    const isLiveB = Boolean(
      activeLiveMap && (
        (b.id && activeLiveMap[String(b.id)]) ||
        (b.username && activeLiveMap[b.username.toLowerCase()]) ||
        ((b.id === 'user-1794726360816' || b.username?.toLowerCase() === 'spot play' || b.username?.toLowerCase() === 'leonardo') && (
          activeLiveMap['user-1794726360816'] || activeLiveMap['spot play'] || activeLiveMap['leonardo'] || activeLiveMap['me']
        ))
      )
    );
    if (isLiveA && !isLiveB) return -1;
    if (!isLiveA && isLiveB) return 1;
    return 0;
  });

  return (
    <div className="w-full px-3 py-1 flex items-center gap-3 overflow-x-auto no-scrollbar pointer-events-auto select-none">
      {sortedCreators.map((creator, idx) => {
        const isLeonardo =
          creator.id === 'user-1794726360816' ||
          creator.id === 'me' ||
          creator.username?.toLowerCase() === 'spot play' ||
          creator.username?.toLowerCase() === 'spotplay' ||
          creator.username?.toLowerCase() === 'leonardo';

        const isLive = Boolean(
          activeLiveMap && (
            (creator.id && activeLiveMap[String(creator.id)]) ||
            (creator.username && activeLiveMap[creator.username.toLowerCase()]) ||
            (creator.username && activeLiveMap[creator.username.toLowerCase().replace(/\s+/g, '')]) ||
            (isLeonardo && (
              activeLiveMap['user-1794726360816'] ||
              activeLiveMap['spot play'] ||
              activeLiveMap['spotplay'] ||
              activeLiveMap['leonardo'] ||
              activeLiveMap['me']
            ))
          )
        );

        const liveData = isLive
          ? (
            (creator.id && activeLiveMap[String(creator.id)]) ||
            (creator.username && activeLiveMap[creator.username.toLowerCase()]) ||
            (creator.username && activeLiveMap[creator.username.toLowerCase().replace(/\s+/g, '')]) ||
            activeLiveMap['user-1794726360816'] ||
            activeLiveMap['spot play'] ||
            activeLiveMap['spotplay'] ||
            activeLiveMap['leonardo'] ||
            activeLiveMap['me']
          )
          : null;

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
            title={isLive ? `🔴 ${creator.username} está en vivo. Toca para ver` : `@${creator.username}`}
          >
            {/* Avatar with Animated Gradient Neon Ring */}
            <div
              className={`relative p-[2.5px] rounded-full transition-all group-hover:scale-105 ${
                isLive
                  ? 'bg-gradient-to-tr from-red-600 via-pink-600 to-amber-500 shadow-[0_0_15px_rgba(239,68,68,0.8)] animate-pulse'
                  : 'bg-gradient-to-tr from-amber-400 via-[#FE2C55] to-purple-600 shadow-[0_0_12px_rgba(245,158,11,0.4)]'
              }`}
            >
              <img
                src={creator.avatar}
                alt={creator.username}
                className="w-11 h-11 rounded-full object-cover border-2 border-black"
              />
              {/* LIVE or STORY Badge */}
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

            {/* Handle */}
            <span className="text-[10px] text-zinc-300 font-medium truncate max-w-[56px] text-center">
              @{creator.username}
            </span>
          </div>
        );
      })}
    </div>
  );
}
