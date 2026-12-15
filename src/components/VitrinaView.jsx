import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Capacitor } from '@capacitor/core';
import { ArrowLeft, Store } from 'lucide-react';
import { tryShowNativeInterstitialAd } from '../services/admobService';

export default function VitrinaView({
  currentUser,
  onBack,
  onReturnToAdmin,
  onOpenAuth,
  openStore = false,
  openSavedSeq = 0,
  openAdminSeq = 0,
  storeTarget = null,
  isVisible = true,
}) {
  const [isLoading, setIsLoading] = useState(true);
  const [isSwitchingStore, setIsSwitchingStore] = useState(false);
  const [iframeKey, setIframeKey] = useState(1);
  const iframeRef = useRef(null);
  const wasVisibleRef = useRef(isVisible);

  // URL oficial de Spot Vitrina (en producción viene de VITE_VITRINA_URL o dominio propio unificado)
  const configuredVitrinaUrl = (
    import.meta.env.VITE_VITRINA_URL || 'https://vitrina.spotplayapp.com'
  ).replace(/\/+$/, '') + '/';

  // Escuchar mensajes nativos de Vitrina (retorno al feed, autenticación y puente universal de compartir/copiar)
  useEffect(() => {
    const copyFromParent = (txt) => {
      if (!txt) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).catch(() => {});
      } else {
        try {
          const inp = document.createElement('textarea');
          inp.value = txt;
          document.body.appendChild(inp);
          inp.select();
          document.execCommand('copy');
          document.body.removeChild(inp);
        } catch {}
      }
    };

    const handleMessage = async (event) => {
      if (!event.data || !event.data.type) return;

      if (event.data.type === 'SPOTPLAY_NAVIGATE') {
        if (event.data.tab === 'feed' && onBack) {
          onBack();
        }
      }

      if (event.data.type === 'SPOTPLAY_NAVIGATE_AUTH') {
        if (onOpenAuth) {
          onOpenAuth(event.data.mode || 'register');
        }
      }

      if (event.data.type === 'SPOTPLAY_COPY') {
        copyFromParent(event.data.text || '');
      }

      if (event.data.type === 'SPOTPLAY_SHARE') {
        const { title = 'Spot Vitrina', text = '', url = '', mode = 'auto' } = event.data;
        const fullText = text || url;

        if (mode === 'whatsapp') {
          const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(fullText)}`;
          const win = window.open(waUrl, '_blank', 'noopener,noreferrer');
          if (!win) window.location.href = waUrl;
          return;
        }

        if (mode === 'telegram') {
          const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
          window.open(tgUrl, '_blank', 'noopener,noreferrer');
          return;
        }

        if (mode === 'facebook') {
          const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
          window.open(fbUrl, '_blank', 'noopener,noreferrer');
          return;
        }

        if (navigator.share) {
          try {
            await navigator.share({ title, text, url });
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }

        // Respaldo garantizado en PC / navegadores sin Web Share API
        copyFromParent(url || fullText);
        const waFallback = `https://api.whatsapp.com/send?text=${encodeURIComponent(fullText)}`;
        window.open(waFallback, '_blank', 'noopener,noreferrer');
      }

      if (event.data && event.data.type === 'SPOTPLAY_OPEN_ADMIN') {
        if (onReturnToAdmin) onReturnToAdmin();
      }

      if (event.data && event.data.type === 'SPOTPLAY_TRIGGER_ADMOB_INTERSTITIAL') {
        tryShowNativeInterstitialAd();
      }

      if (event.data && event.data.type === 'SPOTPLAY_STORE_READY') {
        setIsSwitchingStore(false);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onBack, onOpenAuth, onReturnToAdmin]);

  const dispatchStoreTarget = useCallback((target) => {
    if (!target || !iframeRef.current || !iframeRef.current.contentWindow) return;
    try {
      iframeRef.current.contentWindow.postMessage(
        {
          type: 'SPOTPLAY_VIEW_CREATOR_STORE',
          storeId: target.storeId || '',
          creatorUid: target.creatorUid || '',
          creatorEmail: target.creatorEmail || '',
          creatorWhatsapp: target.creatorWhatsapp || '',
          creatorName: target.creatorName || '',
          productName: target.productName || '',
          spotId: target.spotId || '',
          fromVideo: Boolean(target.fromVideo),
        },
        '*'
      );
    } catch (err) {}
  }, []);

  // Si openStore cambia dinámicamente (ej. desde Perfil), sincronizamos con la vitrina ya cargada
  useEffect(() => {
    if (openStore && iframeRef.current && iframeRef.current.contentWindow) {
      try {
        iframeRef.current.contentWindow.postMessage(
          {
            type: 'SPOTPLAY_OPEN_STORE',
            openStore: true,
            uid: currentUser?.id,
          },
          '*'
        );
      } catch (err) {}
    }
  }, [openStore, currentUser]);

  // Si venimos desde el Panel Maestro de Spot Play hacia el Panel Maestro de Vitrina
  useEffect(() => {
    if (openAdminSeq > 0 && isVisible && iframeRef.current && iframeRef.current.contentWindow) {
      const sendOpenAdmin = () => {
        try {
          iframeRef.current?.contentWindow?.postMessage({ type: 'SPOTPLAY_OPEN_ADMIN' }, '*');
        } catch (err) {}
      };
      sendOpenAdmin();
      const retryTimer = setTimeout(sendOpenAdmin, 350);
      return () => clearTimeout(retryTimer);
    }
  }, [openAdminSeq, isVisible]);

  // Si venimos desde Favoritos del Perfil para ver Mis Spots Guardados en Vitrina
  useEffect(() => {
    if (openSavedSeq > 0 && isVisible && iframeRef.current && iframeRef.current.contentWindow) {
      const sendOpenSaved = () => {
        try {
          iframeRef.current?.contentWindow?.postMessage({ type: 'SPOTPLAY_OPEN_SAVED' }, '*');
        } catch (err) {}
      };
      sendOpenSaved();
      const retryTimer = setTimeout(sendOpenSaved, 350);
      return () => clearTimeout(retryTimer);
    }
  }, [openSavedSeq, isVisible]);

  // Si venimos desde el botón comercial de un video en el Feed, abrir la tienda específica en Vitrina sin mostrar el feed antes
  useEffect(() => {
    if (storeTarget && isVisible) {
      setIsSwitchingStore(true);
      dispatchStoreTarget(storeTarget);
      const retryTimer = setTimeout(() => {
        dispatchStoreTarget(storeTarget);
      }, 350);
      const safetyTimer = setTimeout(() => {
        setIsSwitchingStore(false);
      }, 1200);
      return () => {
        clearTimeout(retryTimer);
        clearTimeout(safetyTimer);
      };
    }
    setIsSwitchingStore(false);
  }, [storeTarget, isVisible, dispatchStoreTarget]);

  // Si se abre Spot Vitrina normalmente (sin tienda específica, ni Mi Tienda, ni Admin, ni Guardados), volver al feed principal
  useEffect(() => {
    const justBecameVisible = isVisible && !wasVisibleRef.current;
    wasVisibleRef.current = isVisible;
    if (justBecameVisible && !storeTarget && !openStore && openAdminSeq === 0 && openSavedSeq === 0) {
      try {
        iframeRef.current?.contentWindow?.postMessage({ type: 'SPOTPLAY_SHOW_FEED' }, '*');
      } catch (err) {}
    }
  }, [isVisible, storeTarget, openStore, openAdminSeq, openSavedSeq]);

  // Temporizador de seguridad para ocultar spinner si la carga tarda más de 3.5 segundos
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 3500);
    return () => clearTimeout(timer);
  }, [iframeKey]);

  // Detección de entorno: Nativo Android (APK) vs Render producción vs Túnel Cloudflare vs Desarrollo local
  const isNative = typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
  const isLocal =
    !isNative &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const baseUrl = isLocal ? 'http://127.0.0.1:4000/' : configuredVitrinaUrl;

  const params = new URLSearchParams();
  params.set('v', '30.8');
  params.set('embedded', '1');
  if (typeof window !== 'undefined') {
    const origin = isNative ? 'https://www.spotplayapp.com' : window.location.origin;
    params.set('spotplay_origin', origin);
  }

  const isGuest = !currentUser || !currentUser.id || currentUser.id === 'guest';

  if (openStore && !isGuest) {
    params.set('open_store', '1');
  }

  if (isGuest) {
    params.set('guest', '1');
    params.delete('open_store');
  } else {
    params.set('sso', '1');
    params.set('uid', currentUser.id);
    params.set('name', currentUser.name || currentUser.username || '');
    if (currentUser.avatar && !currentUser.avatar.startsWith('data:') && currentUser.avatar.length < 300) {
      params.set('avatar', currentUser.avatar);
    }
    params.set('email', currentUser.email || '');
  }

  const vitrinaUrl = `${baseUrl}?${params.toString()}`;

  const handleIframeLoad = () => {
    setIsLoading(false);
    if (iframeRef.current && iframeRef.current.contentWindow) {
      if (isGuest) {
        try {
          iframeRef.current.contentWindow.postMessage(
            {
              type: 'SPOTPLAY_LOGOUT_STORE',
            },
            '*'
          );
        } catch (e) {}
      } else {
        try {
          iframeRef.current.contentWindow.postMessage(
            {
              type: 'SPOTPLAY_AUTH_SYNC',
              user: {
                id: currentUser.id,
                name: currentUser.name || currentUser.username || '',
                avatar: currentUser.avatar || '',
                email: currentUser.email || '',
              },
            },
            '*'
          );
        } catch (err) {}
      }

      if (storeTarget) {
        dispatchStoreTarget(storeTarget);
        setTimeout(() => dispatchStoreTarget(storeTarget), 500);
      }
      if (openAdminSeq > 0) {
        try {
          iframeRef.current.contentWindow.postMessage({ type: 'SPOTPLAY_OPEN_ADMIN' }, '*');
        } catch (err) {}
      }
    }
  };

  const cameFromVideo = Boolean(storeTarget?.fromVideo);
  const cameFromAdmin = Boolean(openAdminSeq > 0 && onReturnToAdmin);

  return (
    <div
      className="relative w-full h-full flex flex-col bg-[#121723] z-20 pb-[max(78px,calc(env(safe-area-inset-bottom,14px)+66px))]"
      style={{ paddingTop: 'max(1px, calc(env(safe-area-inset-top, 10px) - 9px))' }}
    >
      {/* 🔙 Barra Superior Directa para Devolverse al Feed de Spot Play */}
      <div
        className={`w-full shrink-0 px-3 py-2 flex items-center justify-between gap-2 border-b z-30 ${
          cameFromVideo
            ? 'bg-gradient-to-r from-[#1a1405] via-[#141926] to-[#121723] border-amber-400/35 shadow-[0_4px_16px_rgba(0,0,0,0.5)]'
            : 'bg-[#0e121b] border-white/10'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            try {
              iframeRef.current?.contentWindow?.postMessage({ type: 'SPOTPLAY_SHOW_FEED' }, '*');
            } catch (err) {}
            if (onBack) onBack();
          }}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold transition-all active:scale-95 cursor-pointer shadow-md ${
            cameFromVideo
              ? 'bg-gradient-to-r from-[#ffb800] via-[#ffa000] to-[#ff8800] text-black border border-amber-200'
              : 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
          }`}
        >
          <ArrowLeft size={14} className="stroke-[2.8]" />
          <span>{cameFromVideo ? 'Volver al video en Spot Play' : 'Volver al Feed de Spot Play'}</span>
        </button>

        {cameFromVideo && (
          <div className="flex items-center gap-1.5 min-w-0 text-[11px] text-amber-300 font-bold truncate">
            <Store size={13} className="shrink-0 text-[#ffb800]" />
            <span className="truncate">
              {storeTarget?.creatorName ? `Tienda de ${storeTarget.creatorName}` : 'Tienda en Vitrina'}
            </span>
          </div>
        )}

        {!cameFromVideo && cameFromAdmin && (
          <button
            type="button"
            onClick={onReturnToAdmin}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold bg-amber-400/20 hover:bg-amber-400/30 text-amber-300 border border-amber-400/45 transition-all active:scale-95 cursor-pointer shrink-0"
          >
            <span>🛡️ Panel Spot Play</span>
          </button>
        )}
      </div>

      {/* Contenedor del Iframe / Webview a Pantalla Completa Nativa */}
      <div className="relative flex-1 w-full min-h-0 overflow-hidden bg-[#0c0f14]">
        {(isLoading || isSwitchingStore) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0c0f14] z-10">
            <div className="w-10 h-10 border-3 border-[#ffb800]/20 border-t-[#ffb800] rounded-full animate-spin" />
            <div className="text-center">
              <p className="text-xs font-bold text-white">
                {isSwitchingStore ? 'Abriendo tienda...' : 'Conectando con Spot Vitrina...'}
              </p>
              <p className="text-[10px] text-zinc-400">Cargando catálogo comercial seguro</p>
            </div>
          </div>
        )}

        <iframe
          ref={iframeRef}
          key={iframeKey}
          src={vitrinaUrl}
          title="Spot Vitrina Comercial"
          className="w-full h-full border-0"
          onLoad={handleIframeLoad}
          loading="eager"
          allow="camera; microphone; geolocation; clipboard-write; web-share"
        />
      </div>
    </div>
  );
}
