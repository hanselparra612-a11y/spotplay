import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  updateDoc,
  increment,
  addDoc,
  orderBy,
  limit,
  arrayUnion,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './config';

const LIVE_COLLECTION = 'live_streams';

/**
 * 🌐 Servidores STUN públicos de ultra-baja latencia (Sub-segundo / 30 FPS)
 * Utiliza los servidores más estables del mundo (Google, Cloudflare, Mozilla, Sipgate) con respuesta < 20ms
 */
export const RTC_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  {
    urls: 'turn:openrelay.metered.ca:80',
    username: 'openrelay',
    credential: 'openrelay',
  },
  {
    urls: 'turn:openrelay.metered.ca:443',
    username: 'openrelay',
    credential: 'openrelay',
  },
  {
    urls: 'turn:openrelay.metered.ca:443?transport=tcp',
    username: 'openrelay',
    credential: 'openrelay',
  },
];

/**
 * Limpia espectadores residuales o fantasmas de transmisiones anteriores
 */
export async function cleanStaleLiveViewers(hostId) {
  if (!isFirebaseConfigured || !db || !hostId) return;
  try {
    const viewersCol = collection(db, LIVE_COLLECTION, String(hostId), 'viewers');
    const snap = await getDocs(viewersCol);
    for (const d of snap.docs) {
      await deleteDoc(d.ref).catch(() => {});
    }
  } catch (e) {}
}

/**
 * Instancia de forma segura un RTCIceCandidate compatible con todos los navegadores
 */
export function createSafeIceCandidate(c) {
  if (!c || !c.candidate) return null;
  const init = { candidate: c.candidate };
  if (c.sdpMid !== null && c.sdpMid !== undefined && c.sdpMid !== '') {
    init.sdpMid = String(c.sdpMid);
  }
  if (typeof c.sdpMLineIndex === 'number') {
    init.sdpMLineIndex = c.sdpMLineIndex;
  }
  try {
    return new RTCIceCandidate(init);
  } catch (err) {
    console.warn('Error construyendo RTCIceCandidate:', err);
    return null;
  }
}

/**
 * Publica o actualiza una transmisión en vivo activa en Firestore
 */
export async function publishLiveStream({
  hostId,
  hostUsername,
  hostName,
  hostAvatar,
  title = '¡En Vivo en Spot Play! 🔴',
}) {
  if (!isFirebaseConfigured || !db || !hostId) return null;

  try {
    cleanStaleLiveViewers(hostId).catch(() => {});

    const liveDocRef = doc(db, LIVE_COLLECTION, String(hostId));
    // Evitar guardar avatares base64 gigantes en el documento del live para máxima velocidad
    const safeAvatar = (typeof hostAvatar === 'string' && hostAvatar.length < 3000)
      ? hostAvatar
      : '/icon-512.png';

    const liveData = {
      id: String(hostId),
      hostId: String(hostId),
      hostUsername: hostUsername || 'spot play',
      hostName: hostName || 'Spot play',
      hostAvatar: safeAvatar,
      title: title || '¡En Vivo en Spot Play! 🔴',
      status: 'active',
      viewers: 0,
      likes: 0,
      previewFrame: null,
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(liveDocRef, liveData, { merge: true });
    return liveData;
  } catch (error) {
    console.error('Error publicando LIVE en Firestore:', error);
    return null;
  }
}

/**
 * Actualiza el frame de previsualización en vivo (cámara en tiempo real)
 */
export async function updateLivePreviewFrame(hostId, previewFrame) {
  if (!isFirebaseConfigured || !db || !hostId || !previewFrame) return;

  try {
    const liveDocRef = doc(db, LIVE_COLLECTION, String(hostId));
    await updateDoc(liveDocRef, {
      previewFrame,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Silencioso para no saturar consola en transmisiones de alta frecuencia
  }
}

/**
 * Finaliza la transmisión en vivo y la retira de Firestore
 */
export async function endLiveStream(hostId) {
  if (!isFirebaseConfigured || !db || !hostId) return false;

  try {
    cleanStaleLiveViewers(hostId).catch(() => {});
    const liveDocRef = doc(db, LIVE_COLLECTION, String(hostId));
    await deleteDoc(liveDocRef);
    return true;
  } catch (error) {
    console.error('Error finalizando LIVE en Firestore:', error);
    return false;
  }
}

/**
 * Envía un latido de vida (heartbeat) para mantener el stream activo en la comunidad
 */
export async function keepLiveHeartbeat(hostId) {
  if (!isFirebaseConfigured || !db || !hostId) return;
  try {
    const liveDocRef = doc(db, LIVE_COLLECTION, String(hostId));
    await updateDoc(liveDocRef, {
      updatedAt: serverTimestamp(),
    });
  } catch (e) {}
}

/**
 * Escucha en tiempo real todas las transmisiones activas
 */
export function subscribeActiveLiveStreams(onUpdate, onError) {
  if (!isFirebaseConfigured || !db) {
    onUpdate([]);
    return () => {};
  }

  try {
    const q = query(
      collection(db, LIVE_COLLECTION),
      where('status', '==', 'active')
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const lives = [];
        snapshot.forEach((docSnap) => {
          lives.push({
            id: docSnap.id,
            ...docSnap.data(),
          });
        });
        onUpdate(lives);
      },
      (error) => {
        console.warn('Error escuchando LIVEs activos:', error);
        if (onError) onError(error);
        onUpdate([]);
      }
    );

    return unsubscribe;
  } catch (error) {
    console.warn('Error configurando listener de LIVEs:', error);
    onUpdate([]);
    return () => {};
  }
}

/**
 * Envía un comentario al chat de la transmisión en vivo
 */
export async function sendLiveComment(hostId, { user, text, avatar, isHost = false }) {
  if (!isFirebaseConfigured || !db || !hostId) return null;

  try {
    const commentsRef = collection(db, LIVE_COLLECTION, String(hostId), 'comments');
    const commentData = {
      user: user || 'espectador',
      text: text || '',
      avatar: avatar || null,
      isHost: Boolean(isHost),
      createdAt: serverTimestamp(),
    };

    const docRef = await addDoc(commentsRef, commentData);
    return { id: docRef.id, ...commentData };
  } catch (error) {
    console.error('Error enviando comentario en LIVE:', error);
    return null;
  }
}

/**
 * Escucha en tiempo real los comentarios de un LIVE específico
 */
export function subscribeLiveComments(hostId, onCommentsUpdate) {
  if (!isFirebaseConfigured || !db || !hostId) {
    return () => {};
  }

  try {
    const q = query(
      collection(db, LIVE_COLLECTION, String(hostId), 'comments'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const comments = [];
        snapshot.forEach((d) => {
          comments.push({ id: d.id, ...d.data() });
        });
        onCommentsUpdate(comments);
      },
      (err) => {
        console.warn('Error en listener de comentarios LIVE:', err);
      }
    );
  } catch (e) {
    console.warn('Error inicializando comentarios LIVE:', e);
    return () => {};
  }
}

/**
 * Incrementa corazones/likes de la transmisión
 */
export async function incrementLiveLikes(hostId, amount = 1) {
  if (!isFirebaseConfigured || !db || !hostId) return;

  try {
    const liveDocRef = doc(db, LIVE_COLLECTION, String(hostId));
    await updateDoc(liveDocRef, {
      likes: increment(amount),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Error incrementando likes en LIVE:', err);
  }
}

/**
 * Actualiza la cantidad exacta de espectadores activos verificados
 */
export async function updateLiveViewersCount(hostId, count = 0) {
  if (!isFirebaseConfigured || !db || !hostId) return;
  try {
    const liveDocRef = doc(db, LIVE_COLLECTION, String(hostId));
    await updateDoc(liveDocRef, {
      viewers: Math.max(0, count),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {}
}

/**
 * 💓 Latido de vida de un espectador activo en la sala
 */
export async function updateViewerHeartbeat(hostId, viewerId) {
  if (!isFirebaseConfigured || !db || !hostId || !viewerId) return;
  try {
    const viewerRef = doc(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId));
    await updateDoc(viewerRef, {
      lastSeen: serverTimestamp(),
    });
  } catch (e) {}
}

/**
 * Actualiza la cantidad de espectadores activos (delta)
 */
export async function updateLiveViewers(hostId, delta = 1) {
  if (!isFirebaseConfigured || !db || !hostId) return;

  try {
    const liveDocRef = doc(db, LIVE_COLLECTION, String(hostId));
    await updateDoc(liveDocRef, {
      viewers: increment(delta),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Error actualizando espectadores en LIVE:', err);
  }
}

/**
 * Escucha en tiempo real el documento de un LIVE activo
 */
export function subscribeLiveStreamDoc(hostId, onUpdate) {
  if (!isFirebaseConfigured || !db || !hostId) return () => {};
  try {
    const liveDocRef = doc(db, LIVE_COLLECTION, String(hostId));
    return onSnapshot(
      liveDocRef,
      (docSnap) => {
        if (docSnap.exists()) {
          onUpdate({ id: docSnap.id, ...docSnap.data() });
        } else {
          onUpdate(null);
        }
      },
      (err) => {
        console.warn('Error escuchando documento de live:', err);
      }
    );
  } catch (e) {
    return () => {};
  }
}

/**
 * 📡 WebRTC Signaling: Registro de espectador en sala de LIVE
 */
export async function joinLiveRoomAsViewer(hostId, viewerId, viewerData = {}) {
  if (!isFirebaseConfigured || !db || !hostId || !viewerId) return null;
  try {
    const viewerRef = doc(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId));
    await setDoc(viewerRef, {
      joinedAt: serverTimestamp(),
      lastSeen: serverTimestamp(),
      ...viewerData,
    });
    return viewerRef;
  } catch (e) {
    console.warn('Error al unirse a sala LIVE:', e);
    return null;
  }
}

/**
 * 📡 WebRTC Signaling: Retiro de espectador de la sala
 */
export async function leaveLiveRoom(hostId, viewerId) {
  if (!isFirebaseConfigured || !db || !hostId || !viewerId) return;
  try {
    const viewerRef = doc(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId));
    await deleteDoc(viewerRef);
  } catch (e) {}
}

/**
 * 📡 WebRTC Signaling: El Host escucha a los espectadores que se van uniendo
 */
export function subscribeActiveViewers(hostId, onViewersChange) {
  if (!isFirebaseConfigured || !db || !hostId) return () => {};
  try {
    const viewersCol = collection(db, LIVE_COLLECTION, String(hostId), 'viewers');
    return onSnapshot(viewersCol, (snapshot) => {
      const now = Date.now();
      const list = [];
      snapshot.forEach((d) => {
        const data = d.data();
        const lastSeenMs = data.lastSeen?.toMillis
          ? data.lastSeen.toMillis()
          : (data.joinedAt?.toMillis ? data.joinedAt.toMillis() : now);
        // Si no ha emitido señal en más de 45 segundos, se descarta y limpia
        if (now - lastSeenMs < 45000) {
          list.push({ id: d.id, ...data });
        } else {
          deleteDoc(d.ref).catch(() => {});
        }
      });
      onViewersChange(list);
    });
  } catch (e) {
    return () => {};
  }
}

/**
 * 📡 WebRTC Signaling: Enviar oferta SDP completa del Host al Espectador
 */
export async function sendHostOffer(hostId, viewerId, offer) {
  if (!isFirebaseConfigured || !db || !hostId || !viewerId || !offer) return;
  try {
    const viewerRef = doc(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId));
    await setDoc(viewerRef, { offer, offerAt: serverTimestamp() }, { merge: true });
  } catch (e) {
    console.warn('Error enviando host offer:', e);
  }
}

/**
 * 📡 WebRTC Signaling: Enviar respuesta SDP completa del Espectador al Host
 */
export async function sendViewerAnswer(hostId, viewerId, answer) {
  if (!isFirebaseConfigured || !db || !hostId || !viewerId || !answer) return;
  try {
    const viewerRef = doc(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId));
    await setDoc(viewerRef, { answer, answerAt: serverTimestamp() }, { merge: true });
  } catch (e) {
    console.warn('Error enviando viewer answer:', e);
  }
}

/**
 * 📡 WebRTC Signaling: Agregar candidato ICE del Host usando subcolección dedicada
 */
export async function addHostCandidate(hostId, viewerId, candidate) {
  if (!isFirebaseConfigured || !db || !hostId || !viewerId || !candidate?.candidate) return;

  const cleanCand = {
    candidate: candidate.candidate,
    sdpMid: candidate.sdpMid !== undefined && candidate.sdpMid !== null ? String(candidate.sdpMid) : '',
    sdpMLineIndex: typeof candidate.sdpMLineIndex === 'number' ? candidate.sdpMLineIndex : 0,
    createdAt: Date.now(),
  };

  try {
    const colRef = collection(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId), 'hostCandidates');
    await addDoc(colRef, cleanCand);
  } catch (e) {
    console.warn('Error guardando host candidate:', e);
  }
}

/**
 * 📡 WebRTC Signaling: Agregar candidato ICE del Espectador usando subcolección dedicada
 */
export async function addViewerCandidate(hostId, viewerId, candidate) {
  if (!isFirebaseConfigured || !db || !hostId || !viewerId || !candidate?.candidate) return;

  const cleanCand = {
    candidate: candidate.candidate,
    sdpMid: candidate.sdpMid !== undefined && candidate.sdpMid !== null ? String(candidate.sdpMid) : '',
    sdpMLineIndex: typeof candidate.sdpMLineIndex === 'number' ? candidate.sdpMLineIndex : 0,
    createdAt: Date.now(),
  };

  try {
    const colRef = collection(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId), 'viewerCandidates');
    await addDoc(colRef, cleanCand);
  } catch (e) {
    console.warn('Error guardando viewer candidate:', e);
  }
}

/**
 * 📡 WebRTC Signaling: El espectador escucha candidatos del Host en tiempo real
 */
export function subscribeHostCandidates(hostId, viewerId, onCandidate) {
  if (!isFirebaseConfigured || !db || !hostId || !viewerId) return () => {};
  try {
    const colRef = collection(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId), 'hostCandidates');
    return onSnapshot(colRef, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          onCandidate(change.doc.data());
        }
      });
    });
  } catch (e) {
    return () => {};
  }
}

/**
 * 📡 WebRTC Signaling: El Host escucha candidatos del Espectador en tiempo real
 */
export function subscribeViewerCandidates(hostId, viewerId, onCandidate) {
  if (!isFirebaseConfigured || !db || !hostId || !viewerId) return () => {};
  try {
    const colRef = collection(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId), 'viewerCandidates');
    return onSnapshot(colRef, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          onCandidate(change.doc.data());
        }
      });
    });
  } catch (e) {
    return () => {};
  }
}

/**
 * 📡 WebRTC Signaling: Escucha en tiempo real del documento del espectador (intercambio offer/answer)
 */
export function subscribeViewerDoc(hostId, viewerId, onUpdate) {
  if (!isFirebaseConfigured || !db || !hostId || !viewerId) return () => {};
  try {
    const viewerRef = doc(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId));
    return onSnapshot(viewerRef, (docSnap) => {
      if (docSnap.exists()) {
        onUpdate(docSnap.data());
      }
    });
  } catch (e) {
    return () => {};
  }
}
