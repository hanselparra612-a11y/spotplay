import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './config';

const FEEDBACK_COLLECTION = 'feedback';

/**
 * Guarda la opinión, sugerencia o mensaje de soporte de un usuario en Firestore
 */
export async function saveUserFeedback({
  userId = 'guest',
  username = 'invitado',
  userName = '',
  email = '',
  message = '',
  source = 'soporte_chat',
}) {
  if (!isFirebaseConfigured || !db || !message?.trim()) return false;
  try {
    await addDoc(collection(db, FEEDBACK_COLLECTION), {
      userId,
      username: username || 'invitado',
      userName: userName || '',
      email: email || '',
      message: message.trim(),
      source,
      createdAt: serverTimestamp(),
      createdAtClient: new Date().toISOString(),
    });
    return true;
  } catch (error) {
    console.warn('Error al guardar opinión en Firestore:', error);
    return false;
  }
}

/**
 * Escucha en tiempo real las opiniones y mensajes enviados al soporte oficial
 */
export function subscribeUserFeedback(onUpdate) {
  if (!isFirebaseConfigured || !db) return () => {};
  try {
    const q = query(collection(db, FEEDBACK_COLLECTION), orderBy('createdAt', 'desc'));
    return onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }));
        onUpdate(items);
      },
      (err) => {
        console.warn('Error al escuchar opiniones de usuarios:', err);
      }
    );
  } catch (error) {
    return () => {};
  }
}

/**
 * Elimina una opinión o mensaje ya atendido desde el Panel Maestro
 */
export async function deleteUserFeedback(feedbackId) {
  if (!isFirebaseConfigured || !db || !feedbackId) return false;
  try {
    await deleteDoc(doc(db, FEEDBACK_COLLECTION, feedbackId));
    return true;
  } catch (error) {
    console.warn('Error al eliminar opinión en Firestore:', error);
    return false;
  }
}
