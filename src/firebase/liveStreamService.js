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
    const liveDocRef = doc(db, LIVE_COLLECTION, String(hostId));
    const liveData = {
      id: String(hostId),
      hostId: String(hostId),
      hostUsername: hostUsername || 'creador',
      hostName: hostName || 'Creador Spot Play',
      hostAvatar: hostAvatar || '/icon-512.png',
      title: title || '¡En Vivo en Spot Play! 🔴',
      status: 'active',
      viewers: 1,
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
        const nowMs = Date.now();

        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const updatedSeconds = data.updatedAt?.seconds || data.startedAt?.seconds || 0;
          const updatedMs = updatedSeconds * 1000;

          // 🛡️ Filtro Anti-Fantasmas: si no ha recibido latido en más de 45 segundos, se descarta y limpia
          const isStale = updatedMs > 0 && (nowMs - updatedMs > 45000);

          if (!isStale) {
            lives.push({
              id: docSnap.id,
              ...data,
            });
          } else {
            // Auto-limpieza en segundo plano de transmisiones huérfanas
            try {
              deleteDoc(doc(db, LIVE_COLLECTION, docSnap.id)).catch(() => {});
            } catch (e) {}
          }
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
 * Actualiza la cantidad de espectadores activos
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
      const list = [];
      snapshot.forEach((d) => list.push({ id: d.id, ...d.data() }));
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
 * 📡 WebRTC Signaling: Agregar candidato ICE del Host usando arrayUnion (Atómico y sin colisiones)
 */
export async function addHostCandidate(hostId, viewerId, candidate) {
  if (!isFirebaseConfigured || !db || !hostId || !viewerId || !candidate) return;
  try {
    const viewerRef = doc(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId));
    await updateDoc(viewerRef, {
      hostCandidates: arrayUnion(candidate),
    });
  } catch (e) {
    // Si el doc aún no existe con array, reintentar con merge
    try {
      const viewerRef = doc(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId));
      await setDoc(viewerRef, { hostCandidates: [candidate] }, { merge: true });
    } catch (e2) {}
  }
}

/**
 * 📡 WebRTC Signaling: Agregar candidato ICE del Espectador usando arrayUnion (Atómico y sin colisiones)
 */
export async function addViewerCandidate(hostId, viewerId, candidate) {
  if (!isFirebaseConfigured || !db || !hostId || !viewerId || !candidate) return;
  try {
    const viewerRef = doc(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId));
    await updateDoc(viewerRef, {
      viewerCandidates: arrayUnion(candidate),
    });
  } catch (e) {
    try {
      const viewerRef = doc(db, LIVE_COLLECTION, String(hostId), 'viewers', String(viewerId));
      await setDoc(viewerRef, { viewerCandidates: [candidate] }, { merge: true });
    } catch (e2) {}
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
