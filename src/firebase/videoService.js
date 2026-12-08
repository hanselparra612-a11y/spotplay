import {
  collection,
  getDocs,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  doc,
  setDoc,
  deleteDoc,
  updateDoc,
  increment,
  arrayUnion,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './config';
import { INITIAL_VIDEOS } from '../data/mockVideos';
import { uploadVideoToCloudinary } from '../services/cloudinaryService';
import { uploadVideoToR2 } from '../services/r2Service';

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
          // La base de datos es la única fuente de verdad autoritativa
          const loadedVideos = snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...docSnap.data(),
          }));

          onVideosUpdate(loadedVideos);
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
 * Actualiza los campos editables de un video en Firestore (incluyendo botón comercial Vitrina)
 */
export async function updateFirestoreVideo(videoId, updatedVideo) {
  if (!isFirebaseConfigured || !db || !videoId || !updatedVideo) return;
  try {
    const videoRef = doc(db, COLLECTION_NAME, videoId);
    const payload = {
      description: updatedVideo.description || '',
      tags: Array.isArray(updatedVideo.tags) ? updatedVideo.tags : [],
      category: updatedVideo.category || 'General',
      location: updatedVideo.location || 'Toda Colombia',
      visibility: updatedVideo.visibility || 'public',
      isHidden: Boolean(updatedVideo.isHidden),
      isPinned: Boolean(updatedVideo.isPinned),
      isAI: Boolean(updatedVideo.isAI),
      product: updatedVideo.product || null,
      primaryChat: updatedVideo.product?.primaryChat || updatedVideo.primaryChat || 'vitrina',
      updatedAt: serverTimestamp(),
    };
    if (
      updatedVideo.thumbnail &&
      typeof updatedVideo.thumbnail === 'string' &&
      updatedVideo.thumbnail.length < 750000
    ) {
      payload.thumbnail = updatedVideo.thumbnail;
      payload.cover = updatedVideo.cover || updatedVideo.thumbnail;
    }
    await updateDoc(videoRef, payload);
    console.log('✅ Video actualizado en Firestore:', videoId);
  } catch (error) {
    console.warn('Error al actualizar video en Firestore:', error);
  }
}

/**
 * Elimina físicamente un video de Firestore
 */
export async function deleteFirestoreVideo(videoId) {
  if (!isFirebaseConfigured || !db || !videoId) return;
  try {
    const videoRef = doc(db, COLLECTION_NAME, videoId);
    await deleteDoc(videoRef);
    console.log('🗑️ Video eliminado de Firestore:', videoId);
  } catch (error) {
    console.warn('Error al eliminar video de Firestore:', error);
  }
}

/**
 * Sincroniza la lista global de videos eliminados en la nube
 */
export async function syncDeletedVideoIdsToCloud(deletedIds) {
  if (!isFirebaseConfigured || !db || !Array.isArray(deletedIds) || deletedIds.length === 0) return;
  try {
    const ref = doc(db, 'system', 'deleted_videos');
    await setDoc(ref, { ids: deletedIds, updatedAt: serverTimestamp() }, { merge: true });
    console.log('✅ IDs eliminados sincronizados en la nube:', deletedIds.length);
  } catch (error) {
    console.warn('Error al sincronizar IDs eliminados con Firestore:', error);
  }
}

/**
 * Escucha la lista global de videos eliminados en Firestore
 */
export function subscribeDeletedVideoIds(onUpdate) {
  if (!isFirebaseConfigured || !db) return () => {};
  try {
    const ref = doc(db, 'system', 'deleted_videos');
    return onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (Array.isArray(data?.ids)) {
            onUpdate(new Set(data.ids));
          }
        }
      },
      (err) => {
        console.warn('Error al escuchar deleted_videos:', err);
      }
    );
  } catch (error) {
    return () => {};
  }
}

/**
 * Sube un archivo de video priorizando Cloudflare R2 ($0 banda ancha ilimitada),
 * con respaldo automático a Cloudinary si R2 aún no tiene llaves configuradas.
 */
export async function uploadVideoToFirebase(file, videoMeta, onProgress) {
  let downloadURL = '';
  let cloudThumbnail = '';

  // 1. Intentar subida directa a Cloudflare R2 ($0 de salida / banda ancha)
  try {
    const r2Res = await uploadVideoToR2(
      file,
      videoMeta.thumbnail || videoMeta.cover || '',
      (prog) => {
        if (onProgress) onProgress(prog);
      }
    );
    if (r2Res && r2Res.configured && r2Res.videoUrl) {
      downloadURL = r2Res.videoUrl;
      cloudThumbnail = r2Res.thumbnail || '';
      console.log('⚡ Video almacenado en Cloudflare R2 ($0 banda ancha):', downloadURL);
    }
  } catch (r2Err) {
    console.warn('Subida a Cloudflare R2 no disponible aún, usando respaldo automático:', r2Err?.message);
  }

  // 2. Respaldo automático a Cloudinary si R2 aún no está activo
  if (!downloadURL) {
    try {
      const cloudRes = await uploadVideoToCloudinary(file, (prog) => {
        if (onProgress) onProgress(prog);
      });
      downloadURL = cloudRes.videoUrl;
      cloudThumbnail = cloudRes.thumbnail;
    } catch (cloudErr) {
      console.error('Error al subir video al servidor de medios:', cloudErr);
      throw cloudErr;
    }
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
    isAI: Boolean(videoMeta.isAI),
    isUserUploaded: true,
    stats: {
      views: 0,
      likes: 0,
      comments: 0,
      bookmarks: 0,
      shares: 0,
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
 * Incrementa en +1 las reproducciones reales (views) de un video en Firestore
 */
export async function incrementFirestoreView(videoId) {
  if (!isFirebaseConfigured || !db || !videoId) return;

  try {
    const videoRef = doc(db, COLLECTION_NAME, videoId);
    await updateDoc(videoRef, {
      'stats.views': increment(1),
    });
  } catch (error) {
    console.warn('Error al actualizar vista en Firestore:', error);
  }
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

/**
 * Sincroniza el perfil oficial del dueño y actualiza la foto en todos los videos de Firestore
 */
export async function syncOwnerProfileToCloud(profile) {
  if (!isFirebaseConfigured || !db || !profile || !profile.avatar) return;
  try {
    const ref = doc(db, 'system', 'owner_profile');
    await setDoc(ref, {
      id: profile.id || 'user-1794726360816',
      name: profile.name || 'Spot play',
      username: profile.username || 'Spot play',
      avatar: profile.avatar,
      bio: profile.bio || '',
      updatedAt: serverTimestamp(),
    }, { merge: true });
    console.log('✅ Perfil del dueño sincronizado en Firestore con nueva foto');

    // Actualizar también los videos en Firestore en segundo plano
    const vidsSnap = await getDocs(collection(db, COLLECTION_NAME));
    const batchPromises = [];
    vidsSnap.forEach((docSnap) => {
      const data = docSnap.data();
      const isLeo = data.author?.id !== 'spotplay_oficial' && (!data.author || data.author.id === 'user-1794726360816' || data.author.username === 'Spot play' || data.author.name === 'Spot play' || data.author.username === 'Leonardo');
      if (isLeo) {
        batchPromises.push(
          updateDoc(doc(db, COLLECTION_NAME, docSnap.id), {
            'author.avatar': profile.avatar,
            'author.name': profile.name || data.author?.name || 'Spot play',
            'author.username': profile.username || data.author?.username || 'Spot play',
          }).catch(() => {})
        );
      }
    });
    await Promise.all(batchPromises);
    console.log('✅ Todos los videos en Firestore actualizados con la nueva foto');
  } catch (error) {
    console.warn('Error al sincronizar perfil del dueño con Firestore:', error);
  }
}

/**
 * Sincroniza el avatar/nombre de cualquier creador en todos sus videos publicados de Firestore
 */
export async function syncCreatorProfileToVideos(profile) {
  if (!isFirebaseConfigured || !db || !profile?.id || !profile?.avatar) return;
  try {
    const vidsSnap = await getDocs(collection(db, COLLECTION_NAME));
    const batchPromises = [];
    vidsSnap.forEach((docSnap) => {
      const data = docSnap.data();
      if (data.author?.id === profile.id || data.userId === profile.id) {
        batchPromises.push(
          updateDoc(doc(db, COLLECTION_NAME, docSnap.id), {
            'author.avatar': profile.avatar,
            'author.name': profile.name || data.author?.name || 'Creador',
            'author.username': profile.username || data.author?.username || 'creador',
          }).catch(() => {})
        );
      }
    });
    if (batchPromises.length > 0) {
      await Promise.all(batchPromises);
    }
  } catch (error) {
    console.warn('Error al sincronizar avatar del creador en videos:', error);
  }
}

/**
 * Escucha en tiempo real el perfil oficial del dueño
 */
export function subscribeOwnerProfile(onUpdate) {
  if (!isFirebaseConfigured || !db) return () => {};
  try {
    const ref = doc(db, 'system', 'owner_profile');
    return onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          onUpdate(snap.data());
        }
      },
      (err) => {
        console.warn('Error al escuchar owner_profile:', err);
      }
    );
  } catch (error) {
    return () => {};
  }
}
