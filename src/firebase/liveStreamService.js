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
