import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Send,
  Sparkles,
  CheckCheck,
  Radio,
  ShieldCheck,
  Edit3,
  Trash2,
  Check,
  X,
} from 'lucide-react';
import {
  addOfficialBroadcast,
  loadPersistedBroadcasts,
  updateOfficialBroadcast,
  deleteOfficialBroadcast,
  OWNER_USER_ID,
  OWNER_DEVICE_KEY,
} from '../utils/storage';
import { saveUserFeedback } from '../firebase/feedbackService';

function extractBroadcastParts(msgObj) {
  const rawTitle = msgObj?.title || '👑 Comunicado Oficial Spot Play';
  if (msgObj?.rawMessage) {
    return { title: rawTitle, body: msgObj.rawMessage };
  }
  const full = String(msgObj?.text || '');
  const prefixMatch = full.match(/^📢\s*COMUNICADO OFICIAL:\s*([^\n]+)\n\n([\s\S]*)$/);
  if (prefixMatch) {
    return { title: prefixMatch[1].trim(), body: prefixMatch[2].trim() };
  }
  return { title: rawTitle, body: full.trim() };
}

function checkCanManageBroadcasts(isMasterAdmin, currentUser) {
  if (isMasterAdmin) return true;
  if (
    currentUser &&
    (currentUser.id === OWNER_USER_ID ||
      currentUser.id === 'me' ||
      currentUser.email === 'leonardoescarlata6@gmail.com' ||
      currentUser.username?.toLowerCase() === 'spot play' ||
      currentUser.username?.toLowerCase() === 'leonardo')
  ) {
    return true;
  }
  try {
    if (
      localStorage.getItem(OWNER_DEVICE_KEY) === 'true' ||
      localStorage.getItem('spotplay_is_owner_device_v1') === 'true'
    ) {
      return true;
    }
  } catch {}
  return false;
}

export default function DirectMessagesDrawer({
  isOpen,
  onClose,
  chatPartner,
  currentUser,
  onBroadcastNotification,
  isMasterAdmin = false,
}) {
  const canManageBroadcasts = checkCanManageBroadcasts(isMasterAdmin, currentUser);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [isBroadcastMode, setIsBroadcastMode] = useState(
    () => Boolean(chatPartner?.startInBroadcastMode) && canManageBroadcasts
  );
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editTitleDraft, setEditTitleDraft] = useState('');
  const [editBodyDraft, setEditBodyDraft] = useState('');
  const [chatNotice, setChatNotice] = useState('');

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const showChatNotice = (txt) => {
    setChatNotice(txt);
    setTimeout(() => {
      setChatNotice((prev) => (prev === txt ? '' : prev));
    }, 3000);
  };

  useEffect(() => {
    if (chatPartner?.startInBroadcastMode && canManageBroadcasts) {
      setIsBroadcastMode(true);
    } else if (!canManageBroadcasts) {
      setIsBroadcastMode(false);
    }
  }, [chatPartner, canManageBroadcasts]);

  const isSysChat = Boolean(
    chatPartner && (
      chatPartner.id === 'sys' ||
      chatPartner.id === 'spotplay_oficial' ||
      chatPartner.username === 'spotplay_oficial' ||
      chatPartner.username === 'spotplay_soporte'
    )
  );

  // Detección de teclado virtual en tiempo real
  useEffect(() => {
    const handleViewportChange = () => {
      if (window.visualViewport) {
        const vh = window.visualViewport.height;
        const wh = window.innerHeight;
        const diff = wh - vh;
        if (diff > 80) {
          setKeyboardHeight(diff);
        } else {
          setKeyboardHeight(0);
        }
      }
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportChange);
      window.visualViewport.addEventListener('scroll', handleViewportChange);
    }

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleViewportChange);
        window.visualViewport.removeEventListener('scroll', handleViewportChange);
      }
    };
  }, []);

  const handleInputFocus = () => {
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      if (messagesEndRef.current) {
        messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
      }
    }, 150);
  };

  const storageKey = isSysChat
    ? 'spotplay_chat_spotplay_oficial'
    : (chatPartner ? `spotplay_chat_${chatPartner.id || chatPartner.username}` : null);

  const getInitialMessages = () => {
    if (isSysChat) {
      const persistedBroadcasts = loadPersistedBroadcasts();
      const seenIds = new Set();
      const broadcastMessages = [];

      for (const b of [...persistedBroadcasts].reverse()) {
        if (b && b.message && !seenIds.has(b.id || b.message)) {
          seenIds.add(b.id || b.message);
          broadcastMessages.push({
            id: `msg-${b.id}`,
            broadcastId: b.id,
            sender: 'partner',
            isBroadcast: true,
            title: b.title,
            rawMessage: b.message,
            text: `📢 COMUNICADO OFICIAL: ${b.title}\n\n${b.message}`,
            time: b.timestamp || 'Reciente',
            edited: Boolean(b.edited),
            read: true,
          });
        }
      }

      const baseSys = [
        {
          id: 'sys-welcome',
          sender: 'partner',
          text: '🎉 ¡Bienvenido a Spot Play Oficial! Este es el canal institucional de la plataforma. Aquí recibirás novedades, soporte y comunicados directos para toda la comunidad.',
          time: 'Hoy',
          read: true,
        },
      ];

      return [...baseSys, ...broadcastMessages];
    }

    return [
      {
        id: 'm-1',
        sender: 'partner',
        text: '¡Hola! Gracias por apoyar mis videos en Spot Play ✨ ¿Qué tipo de contenido te gustaría ver en el próximo video?',
        time: '10:40 AM',
        read: true,
      },
      {
        id: 'm-2',
        sender: 'me',
        text: '¡Hola! Me encantó la edición del último reel. ¡Sigue así!',
        time: '10:42 AM',
        read: true,
      },
      {
        id: 'm-3',
        sender: 'partner',
        text: '¡Muchas gracias por la buena vibra! Viene contenido exclusivo muy pronto 🚀🔥',
        time: '10:43 AM',
        read: true,
      },
    ];
  };

  const [messages, setMessages] = useState(() => {
    if (!storageKey) return getInitialMessages();
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return getInitialMessages();
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed) || parsed.length === 0) return getInitialMessages();
      return parsed;
    } catch {
      return getInitialMessages();
    }
  });

  // Recargar mensajes al cambiar de contacto
  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      }
    } catch {}
    setMessages(getInitialMessages());
  }, [storageKey]);

  // Guardar mensajes automáticamente cuando cambian
  useEffect(() => {
    if (storageKey && messages.length > 0) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(messages));
      } catch (e) {
        console.error('Error guardando chat en localStorage', e);
      }
    }
  }, [messages, storageKey]);

  // Escuchar comunicados nuevos, editados o eliminados desde el Panel Maestro o la nube
  useEffect(() => {
    const handleLiveBroadcast = (e) => {
      if (isSysChat && e.detail) {
        const b = e.detail;
        setMessages((prev) => {
          if (
            prev.some(
              (m) =>
                (b.id && (m.broadcastId === b.id || m.id === `msg-${b.id}` || m.id === `msg-live-${b.id}`)) ||
                (m.text && m.text.includes(b.message))
            )
          ) {
            return prev;
          }
          const bcastMsg = {
            id: `msg-${b.id || Date.now()}`,
            broadcastId: b.id,
            sender: 'partner',
            isBroadcast: true,
            title: b.title,
            rawMessage: b.message,
            text: `📢 COMUNICADO OFICIAL: ${b.title}\n\n${b.message}`,
            time: b.timestamp || 'Ahora',
            edited: Boolean(b.edited),
            read: true,
          };
          return [...prev, bcastMsg];
        });
      }
    };

    const handleUpdatedBroadcast = (e) => {
      if (isSysChat && e.detail) {
        const updated = e.detail;
        const formatted = `📢 COMUNICADO OFICIAL: ${updated.title}\n\n${updated.message}`;
        setMessages((prev) =>
          prev.map((m) => {
            if (!m.isBroadcast) return m;
            const normM = String(m.broadcastId || m.id || '')
              .replace(/^msg-live-/, '')
              .replace(/^msg-/, '');
            if (normM && normM === updated.id) {
              return {
                ...m,
                broadcastId: updated.id,
                title: updated.title,
                rawMessage: updated.message,
                text: formatted,
                edited: true,
              };
            }
            return m;
          })
        );
      }
    };

    const handleDeletedBroadcast = (e) => {
      if (isSysChat && e.detail) {
        const { id, fallbackOldText } = e.detail;
        setMessages((prev) =>
          prev.filter((m) => {
            if (!m.isBroadcast) return true;
            const normM = String(m.broadcastId || m.id || '')
              .replace(/^msg-live-/, '')
              .replace(/^msg-/, '');
            if (id && normM === id) return false;
            if (fallbackOldText && m.text === fallbackOldText) return false;
            return true;
          })
        );
      }
    };

    window.addEventListener('spotplay_broadcast', handleLiveBroadcast);
    window.addEventListener('spotplay_broadcast_updated', handleUpdatedBroadcast);
    window.addEventListener('spotplay_broadcast_deleted', handleDeletedBroadcast);
    return () => {
      window.removeEventListener('spotplay_broadcast', handleLiveBroadcast);
      window.removeEventListener('spotplay_broadcast_updated', handleUpdatedBroadcast);
      window.removeEventListener('spotplay_broadcast_deleted', handleDeletedBroadcast);
    };
  }, [isSysChat]);

  useEffect(() => {
    if (!editingMsgId) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isTyping]);

  if (!isOpen || !chatPartner) return null;

  const handleStartEditBroadcast = (m) => {
    const parts = extractBroadcastParts(m);
    setEditingMsgId(m.id);
    setEditTitleDraft(parts.title);
    setEditBodyDraft(parts.body);
  };

  const handleSaveEditedBroadcast = (m) => {
    const cleanBody = editBodyDraft.trim();
    const cleanTitle = editTitleDraft.trim() || '👑 Comunicado Oficial Spot Play';
    if (!cleanBody) return;

    const updated = updateOfficialBroadcast(
      m.broadcastId || m.id,
      { title: cleanTitle, message: cleanBody },
      m.text
    );

    const newText = `📢 COMUNICADO OFICIAL: ${cleanTitle}\n\n${cleanBody}`;
    setMessages((prev) =>
      prev.map((item) =>
        item.id === m.id
          ? {
              ...item,
              broadcastId: updated?.id || item.broadcastId,
              title: cleanTitle,
              rawMessage: cleanBody,
              text: newText,
              edited: true,
            }
          : item
      )
    );
    setEditingMsgId(null);
    showChatNotice('✅ Comunicado oficial editado y sincronizado.');
  };

  const handleDeleteBroadcastMsg = (m) => {
    if (!window.confirm('¿Eliminar este comunicado oficial para toda la comunidad?')) return;
    deleteOfficialBroadcast(m.broadcastId || m.id, m.text);
    setMessages((prev) => prev.filter((item) => item.id !== m.id));
    if (editingMsgId === m.id) setEditingMsgId(null);
    showChatNotice('🗑️ Comunicado oficial eliminado.');
  };

  const handleSendMessage = (textToSend = inputText) => {
    const cleanText = textToSend.trim();
    if (!cleanText) return;

    // 📢 SI ESTÁ EN MODO DIFUSIÓN A TODA LA COMUNIDAD (DUEÑO / ADMIN)
    if (isSysChat && isBroadcastMode && canManageBroadcasts) {
      if (onBroadcastNotification) {
        onBroadcastNotification({
          title: '👑 Comunicado Oficial Spot Play',
          message: cleanText,
          target: 'all',
        });
      } else {
        addOfficialBroadcast({
          title: '👑 Comunicado Oficial Spot Play',
          message: cleanText,
          target: 'all',
        });
      }

      setInputText('');
      showChatNotice('🚀 ¡Comunicado difundido a toda la comunidad!');
      return;
    }

    // Mensaje normal enviado por el usuario
    const newMsg = {
      id: `msg-${Date.now()}`,
      sender: 'me',
      text: cleanText,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      read: true,
    };

    setMessages((prev) => [...prev, newMsg]);
    setInputText('');

    if (isSysChat) {
      saveUserFeedback({
        userId: currentUser?.id || 'guest',
        username: currentUser?.username || 'invitado',
        userName: currentUser?.name || '',
        email: currentUser?.email || '',
        message: cleanText,
        source: 'soporte_chat',
      });
      setIsTyping(true);
      setTimeout(() => {
        setIsTyping(false);
        const q = cleanText.toLowerCase();
        let reply =
          '¡Hola! Gracias por tu mensaje en Spot Play. Ya quedó guardado para nuestro equipo para leer tu opinión o ayudarte pronto. ✨';

        if (
          q.includes('vitrina') ||
          q.includes('producto') ||
          q.includes('tienda') ||
          q.includes('vender') ||
          q.includes('negocio')
        ) {
          reply =
            '🛍️ En Vitrina Spot puedes publicar tus productos o servicios gratis. Los clientes se contactan directo a tu WhatsApp o Telegram.';
        } else if (q.includes('video') || q.includes('subir') || q.includes('publicar')) {
          reply =
            '🎬 Para publicar un video corto, toca el botón "Crear" en la esquina superior derecha o el botón central "+" en el menú inferior.';
        } else if (q.includes('difusion') || q.includes('comunicado') || q.includes('todos') || q.includes('comunidad')) {
          reply =
            '📢 Los comunicados oficiales de la comunidad aparecen destacados en este canal verificado de Spot Play.';
        } else if (q.includes('hola') || q.includes('buenas')) {
          reply = '¡Hola! Me alegra saludarte. Soy el canal oficial de Spot Play. ¿En qué podemos ayudarte hoy? ✨';
        }

        const botReply = {
          id: `msg-${Date.now() + 1}`,
          sender: 'partner',
          text: reply,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          read: true,
        };

        setMessages((prev) => [...prev, botReply]);
      }, 1200);
      return;
    }

    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      let replyText = '¡Totalmente de acuerdo! Gracias por ser parte de la comunidad de Spot Play 🙌✨';

      if (cleanText.toLowerCase().includes('hola')) {
        replyText = '¡Hola! ¿Cómo estás? Me alegra verte por aquí en Spot Play ✨';
      }

      const botReply = {
        id: `msg-${Date.now() + 1}`,
        sender: 'partner',
        text: replyText,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        read: true,
      };

      setMessages((prev) => [...prev, botReply]);
    }, 1600);
  };

  const quickReactions = ['🔥', '❤️', '👏', '🚀', '✨'];

  return (
    <div className="absolute inset-0 z-50 bg-[#0c0f14] flex flex-col text-white animate-in slide-in-from-right duration-200 select-none">
      {/* Aviso flotante interno */}
      {chatNotice && (
        <div className="absolute top-16 left-3.5 right-3.5 z-40 px-3.5 py-2 rounded-2xl bg-emerald-950/95 border border-emerald-400/50 text-emerald-200 text-xs font-bold shadow-xl flex items-center justify-between animate-in fade-in duration-200">
          <span>{chatNotice}</span>
          <button
            type="button"
            onClick={() => setChatNotice('')}
            className="text-emerald-300 hover:text-white ml-2 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* 1. TOP HEADER DEL CHAT */}
      <div className="flex items-center justify-between px-3.5 py-3 border-b border-white/10 bg-[#12141c]/95 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white transition-all active:scale-90 cursor-pointer"
          >
            <ArrowLeft size={18} />
          </button>

          <div className="flex items-center gap-2.5">
            <div className="relative">
              <img
                src={chatPartner.avatar}
                alt={chatPartner.username}
                className="w-9 h-9 rounded-full object-cover border-1.5 border-[#ffb800]/50"
              />
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full ring-2 ring-[#12141c]" />
            </div>

            <div>
              <div className="flex items-center gap-1">
                <p className="text-xs font-black leading-tight text-white">
                  {chatPartner.name || chatPartner.username}
                </p>
                {isSysChat ? (
                  <ShieldCheck size={13} className="text-[#ffb800]" />
                ) : (
                  <Sparkles size={11} className="text-[#ffb800]" />
                )}
              </div>
              <p className="text-[10px] text-zinc-400 leading-tight">
                @{chatPartner.username} •{' '}
                <span className="text-emerald-400 font-semibold">
                  {isSysChat ? 'Canal Verificado' : 'En línea'}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 2. BARRA DE DIFUSIÓN MASIVA (SOLO DUEÑO / ADMIN EN CANAL OFICIAL) */}
      {isSysChat && canManageBroadcasts && (
        <div className="px-3.5 py-2.5 bg-[#161822] border-b-2 border-amber-400/40 flex items-center justify-between shrink-0 shadow-md">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shadow-sm ${
                isBroadcastMode
                  ? 'bg-amber-400 text-black animate-pulse'
                  : 'bg-amber-400/20 text-amber-400 border border-amber-400/40'
              }`}
            >
              <Radio size={16} />
            </div>
            <div>
              <p className="text-xs font-black text-white leading-tight">
                {isBroadcastMode ? '📢 Modo Difusión Masiva Activo' : 'Canal Oficial & Soporte'}
              </p>
              <p className="text-[10px] text-zinc-400 leading-tight mt-0.5">
                {isBroadcastMode
                  ? 'Tu mensaje se enviará a TODA la comunidad al instante'
                  : 'Toca el botón para hablar a todos'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsBroadcastMode(!isBroadcastMode)}
            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer shadow-md active:scale-95 ${
              isBroadcastMode
                ? 'bg-gradient-to-r from-amber-400 via-amber-300 to-[#FE2C55] text-black shadow-[0_0_15px_rgba(255,184,0,0.5)]'
                : 'bg-amber-400/20 hover:bg-amber-400 text-amber-300 hover:text-black border border-amber-400/60'
            }`}
          >
            {isBroadcastMode ? '📢 Transmitiendo a Todos' : '📢 Activar Difusión'}
          </button>
        </div>
      )}

      {/* 3. ÁREA DE MENSAJES (SCROLLABLE) */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 no-scrollbar">
        {messages.map((m) => {
          if (m.isBroadcast) {
            const isEditingThis = editingMsgId === m.id;
            return (
              <div
                key={m.id}
                className="w-full my-2 p-3 rounded-2xl bg-gradient-to-br from-amber-500/20 via-[#181a24] to-zinc-900 border border-amber-400/50 shadow-[0_0_20px_rgba(255,184,0,0.15)] animate-in zoom-in-95 duration-200"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="flex items-center gap-1.5 text-amber-400 text-[10px] font-black uppercase tracking-wider min-w-0 truncate">
                    <Radio size={13} className="animate-pulse shrink-0" />
                    <span className="truncate">Difusión Oficial</span>
                    {m.edited && (
                      <span className="text-[9px] font-semibold text-amber-200/80 normal-case">
                        (editado)
                      </span>
                    )}
                  </span>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[9px] text-zinc-400 font-mono">{m.time}</span>
                    {canManageBroadcasts && !isEditingThis && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleStartEditBroadcast(m)}
                          className="px-2 py-0.5 rounded-lg bg-amber-400/20 hover:bg-amber-400 text-amber-300 hover:text-black border border-amber-400/40 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                          title="Editar comunicado oficial"
                        >
                          <Edit3 size={11} />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBroadcastMsg(m)}
                          className="p-1 rounded-lg bg-red-500/15 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 transition-colors cursor-pointer"
                          title="Eliminar comunicado oficial"
                        >
                          <Trash2 size={11} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isEditingThis ? (
                  <div className="space-y-2 mt-2 pt-2 border-t border-white/10">
                    <div>
                      <label className="block text-[9.5px] font-bold text-amber-300 mb-0.5">
                        Título del Comunicado
                      </label>
                      <input
                        type="text"
                        value={editTitleDraft}
                        onChange={(e) => setEditTitleDraft(e.target.value)}
                        className="w-full bg-black/60 border border-amber-400/40 rounded-xl px-2.5 py-1.5 text-white text-xs font-bold focus:outline-none focus:border-amber-400 select-text"
                      />
                    </div>
                    <div>
                      <label className="block text-[9.5px] font-bold text-amber-300 mb-0.5">
                        Mensaje para la Comunidad
                      </label>
                      <textarea
                        rows={3}
                        value={editBodyDraft}
                        onChange={(e) => setEditBodyDraft(e.target.value)}
                        className="w-full bg-black/60 border border-amber-400/40 rounded-xl px-2.5 py-2 text-white text-xs leading-relaxed focus:outline-none focus:border-amber-400 resize-none select-text"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setEditingMsgId(null)}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-300 text-[11px] font-bold cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEditedBroadcast(m)}
                        disabled={!editBodyDraft.trim()}
                        className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-[#ffa000] disabled:opacity-40 text-black text-[11px] font-black flex items-center gap-1 shadow-md active:scale-95 cursor-pointer"
                      >
                        <Check size={13} className="stroke-[3]" />
                        <span>Guardar cambios</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-white leading-relaxed whitespace-pre-wrap select-text">
                    {m.text}
                  </p>
                )}
              </div>
            );
          }

          const isMe = m.sender === 'me';
          return (
            <div
              key={m.id}
              className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} animate-in fade-in duration-150`}
            >
              <div
                className={`max-w-[80%] rounded-2xl p-3 text-xs leading-relaxed shadow-md ${
                  isMe
                    ? 'bg-gradient-to-tr from-[#261e0b] via-[#1a1710] to-[#2b210c] text-white rounded-br-xs border border-[#ffb800]/40 shadow-[0_0_15px_rgba(255,184,0,0.12)]'
                    : 'bg-[#181a24] text-zinc-100 rounded-bl-xs border border-white/5'
                }`}
              >
                {m.text && <p className="leading-snug whitespace-pre-wrap">{m.text}</p>}
              </div>

              <div className="flex items-center gap-1 mt-1 px-1">
                <span className="text-[9px] text-zinc-500 font-medium">{m.time}</span>
                {isMe && <CheckCheck size={12} className="text-[#ffb800]" title="Leído" />}
              </div>
            </div>
          );
        })}

        {isTyping && (
          <div className="flex items-center gap-2 text-zinc-400 text-xs animate-in fade-in duration-200">
            <div className="p-2.5 bg-[#181a24] rounded-2xl rounded-bl-xs border border-white/5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-[#ffb800] rounded-full animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 bg-[#ffb800] rounded-full animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 bg-[#ffb800] rounded-full animate-bounce" />
            </div>
            <span className="text-[10px] text-zinc-500 font-medium">
              @{chatPartner.username} está escribiendo...
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Footer Elevado Dinámicamente sobre el Teclado */}
      <div
        style={{
          paddingBottom:
            keyboardHeight > 0 ? `${keyboardHeight}px` : 'max(8px, env(safe-area-inset-bottom, 8px))',
          transition: 'padding-bottom 0.12s cubic-bezier(0, 0, 0.2, 1)',
        }}
        className="bg-[#12141c] border-t border-white/10 shrink-0"
      >
        {!isBroadcastMode && (
          <div className="flex items-center gap-2 px-3.5 py-1.5 bg-[#10121a] border-b border-white/5 overflow-x-auto no-scrollbar">
            <span className="text-[10px] text-zinc-500 font-semibold shrink-0">Reacción rápida:</span>
            {quickReactions.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleSendMessage(emoji)}
                className="px-2 py-0.5 bg-white/5 hover:bg-white/10 active:scale-90 rounded-full text-xs transition-transform cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="p-3 flex items-center gap-2"
        >
          <input
            ref={inputRef}
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onFocus={handleInputFocus}
            placeholder={
              isBroadcastMode
                ? '📢 Escribe el comunicado para toda la comunidad...'
                : isSysChat
                ? 'Escribe tu consulta al soporte oficial...'
                : 'Escribe un mensaje al creador...'
            }
            className={`flex-1 bg-[#1a1d28] border text-white placeholder-zinc-500 text-xs rounded-2xl py-2.5 px-3.5 focus:outline-none transition-all select-text ${
              isBroadcastMode
                ? 'border-amber-400/80 focus:border-amber-400 focus:ring-1 focus:ring-amber-400 placeholder-amber-400/50'
                : 'border-white/10 focus:border-[#ffb800] focus:ring-1 focus:ring-[#ffb800]'
            }`}
          />

          <button
            type="submit"
            disabled={!inputText.trim()}
            className={`w-9 h-9 rounded-xl disabled:opacity-30 flex items-center justify-center shrink-0 active:scale-90 transition-transform font-bold cursor-pointer shadow-md ${
              isBroadcastMode
                ? 'bg-gradient-to-r from-amber-400 to-[#FE2C55] text-black shadow-[0_0_15px_rgba(255,184,0,0.5)]'
                : 'bg-gradient-to-r from-[#ffb800] to-[#ffa000] text-black'
            }`}
            title={isBroadcastMode ? 'Transmitir a toda la comunidad' : 'Enviar mensaje'}
          >
            {isBroadcastMode ? <Radio size={16} /> : <Send size={15} />}
          </button>
        </form>
      </div>
    </div>
  );
}
