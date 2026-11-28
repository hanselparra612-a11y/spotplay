import {
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  doc,
  updateDoc,
  increment,
  arrayUnion,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './config';
import { INITIAL_VIDEOS } from '../data/mockVideos';
import { uploadVideoToCloudinary } from '../services/cloudinaryService';

const COLLECTION_NAME = 'videos';

/**
 * Escucha en tiempo real la colección de videos de Firestore
 */
export function subscribeVideos(onVideosUpdate, onError) {
  if (!isFirebaseConfigured || !db) {
    // Si Firebase no está configurado en modo cloud, no sobreescribir la lista local del usuario
    return () => {};
  }

  try {
    const q = query(collection(db, COLLECTION_NAME), orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        if (snapshot.empty) {
          // Si la base de datos está vacía, entregamos los videos base
          onVideosUpdate(INITIAL_VIDEOS);
        } else {
          const loadedVideos = snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...docSnap.data(),
          }));
          // Unir videos en la nube de todos los usuarios + videos base
          onVideosUpdate([...loadedVideos, ...INITIAL_VIDEOS]);
        }
      },
      (error) => {
        console.warn('Error al escuchar videos de Firestore:', error);
        if (onError) onError(error);
        onVideosUpdate(INITIAL_VIDEOS);
      }
    );

    return unsubscribe;
  } catch (error) {
    console.warn('Error inicializando Firestore listener:', error);
    onVideosUpdate(INITIAL_VIDEOS);
    return () => {};
  }
}

/**
 * Sube un archivo de video a Cloudinary (CDN de alta velocidad) y guarda el documento en Firestore
 */
export async function uploadVideoToFirebase(file, videoMeta, onProgress) {
  // 1. Subir el archivo de video a Cloudinary con el preset sin firma
  let downloadURL = '';
  let cloudThumbnail = '';

  try {
    const cloudRes = await uploadVideoToCloudinary(file, (prog) => {
      if (onProgress) onProgress(prog);
    });
    downloadURL = cloudRes.videoUrl;
    cloudThumbnail = cloudRes.thumbnail;
  } catch (cloudErr) {
    console.error('Error al subir video a Cloudinary:', cloudErr);
    throw cloudErr;
  }

  // 2. Guardar metadata en Firestore
  const newDoc = {
    videoUrl: downloadURL,
    author: videoMeta.author,
    description: videoMeta.description || '',
    tags: videoMeta.tags || [],
    music: videoMeta.music || {
      title: 'Sonido original',
      author: videoMeta.author?.username || 'creador',
      cover: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=100&auto=format&fit=crop&q=80',
    },
    thumbnail: cloudThumbnail || videoMeta.thumbnail || videoMeta.cover || '',
    cover: cloudThumbnail || videoMeta.cover || videoMeta.thumbnail || '',
    product: videoMeta.product || null,
    whatsapp: videoMeta.whatsapp || '',
    telegram: videoMeta.telegram || '',
    primaryChat: videoMeta.primaryChat || 'whatsapp',
    isUserUploaded: true,
    stats: {
      likes: 0,
      comments: 0,
      bookmarks: 0,
      shares: 0,
      giftsCount: 0,
    },
    comments: [],
    createdAt: serverTimestamp(),
  };

  let docId = 'doc-' + Date.now();
  if (db) {
    try {
      const docRef = await addDoc(collection(db, COLLECTION_NAME), newDoc);
      docId = docRef.id;
    } catch (dbErr) {
      console.warn('Error guardando en Firestore:', dbErr);
    }
  }

  return {
    id: docId,
    ...newDoc,
    isLiked: false,
    isBookmarked: false,
  };
}

/**
 * Incrementa o decrementa likes en Firestore
 */
export async function toggleFirestoreLike(videoId, shouldLike) {
  if (!isFirebaseConfigured || !db) return;

  try {
    const videoRef = doc(db, COLLECTION_NAME, videoId);
    await updateDoc(videoRef, {
      'stats.likes': increment(shouldLike ? 1 : -1),
    });
  } catch (error) {
    console.warn('Error al actualizar like en Firestore:', error);
  }
}

/**
 * Incrementa o decrementa bookmarks (favoritos) en Firestore
 */
export async function toggleFirestoreBookmark(videoId, shouldBookmark) {
  if (!isFirebaseConfigured || !db) return;

  try {
    const videoRef = doc(db, COLLECTION_NAME, videoId);
    await updateDoc(videoRef, {
      'stats.bookmarks': increment(shouldBookmark ? 1 : -1),
    });
  } catch (error) {
    console.warn('Error al actualizar bookmark en Firestore:', error);
  }
}

/**
 * Agrega un nuevo comentario a Firestore
 */
export async function addFirestoreComment(videoId, comment) {
  if (!isFirebaseConfigured || !db) return;

  try {
    const videoRef = doc(db, COLLECTION_NAME, videoId);
    await updateDoc(videoRef, {
      comments: arrayUnion(comment),
      'stats.comments': increment(1),
    });
  } catch (error) {
    console.warn('Error al guardar comentario en Firestore:', error);
  }
}
