import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  query,
  where,
  onSnapshot,
  getDocs,
  increment,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './config';

const FOLLOWS_COLLECTION = 'follows';

/**
 * 🔗 Conmuta (seguir / dejar de seguir) en Firestore con persistencia global
 */
export async function toggleFirestoreFollow({
  follower,
  targetAuthorId,
  targetAuthorUsername,
  shouldFollow,
}) {
  if (!isFirebaseConfigured || !db) return;
  if (!follower?.id || follower.id === 'guest') return;

  try {
    const followerKey = (follower?.username || follower?.id || 'anon').toLowerCase().trim().replace(/[^a-z0-9_-]/g, '_');
    const targetKey = (targetAuthorUsername || targetAuthorId || 'creator').toLowerCase().trim().replace(/[^a-z0-9_-]/g, '_');
    const followDocId = `${followerKey}__follows__${targetKey}`;
    const followRef = doc(db, FOLLOWS_COLLECTION, followDocId);

    if (shouldFollow) {
      await setDoc(followRef, {
        followId: followDocId,
        followerId: follower?.id || 'anon',
        followerUsername: (follower?.username || '').toLowerCase().trim(),
        followerName: follower?.name || follower?.username || 'Usuario',
        followerAvatar: follower?.avatar || '',
        targetId: targetAuthorId || '',
        targetUsername: (targetAuthorUsername || '').toLowerCase().trim(),
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(followRef);
    }

    // 1. Actualizar el perfil del creador seguido si es el dueño
    const isTargetOwner =
      targetAuthorId === 'user-1794726360816' ||
      targetAuthorId === 'me' ||
      targetKey === 'spot_play' ||
      targetKey === 'spotplay' ||
      targetKey === 'leonardo';

    if (isTargetOwner) {
      const ownerRef = doc(db, 'system', 'owner_profile');
      await updateDoc(ownerRef, {
        followersCount: increment(shouldFollow ? 1 : -1),
      }).catch(() => {});
    } else if (targetAuthorId && targetAuthorId !== 'me' && !targetAuthorId.startsWith('user-1794726360816')) {
      // Si es un usuario regular en la colección 'users'
      const userRef = doc(db, 'users', targetAuthorId);
      await updateDoc(userRef, {
        followersCount: increment(shouldFollow ? 1 : -1),
      }).catch(() => {});
    }

    // 2. Actualizar el autor en sus videos dentro de Firestore para que todos los clientes vean el contador actualizado
    try {
      const vidsSnap = await getDocs(collection(db, 'videos'));
      const batchUpdates = [];
      vidsSnap.forEach((docSnap) => {
        const data = docSnap.data();
        const vidAuthorUsername = data.author?.username?.toLowerCase().trim();
        const vidAuthorId = data.author?.id;
        const matchesTarget =
          (targetAuthorUsername && vidAuthorUsername === targetAuthorUsername.toLowerCase().trim()) ||
          (targetAuthorId && vidAuthorId === targetAuthorId) ||
          (isTargetOwner && (!data.author || vidAuthorId === 'user-1794726360816' || vidAuthorId === 'me' || vidAuthorUsername === 'spot play' || vidAuthorUsername === 'leonardo'));

        if (matchesTarget) {
          const currentCount = typeof data.author?.followersCount === 'number' ? data.author.followersCount : 0;
          const nextCount = shouldFollow ? currentCount + 1 : Math.max(0, currentCount - 1);
          batchUpdates.push(
            updateDoc(doc(db, 'videos', docSnap.id), {
              'author.followersCount': nextCount,
            }).catch(() => {})
          );
        }
      });
      await Promise.all(batchUpdates);
    } catch (e) {
      console.warn('Error actualizando videos tras follow en Firestore:', e);
    }
  } catch (error) {
    console.warn('Error en toggleFirestoreFollow:', error);
  }
}

const OWNER_HANDLES = ['spot play', 'spotplay', 'leonardo', 'leonardoescarlata6'];

function isOwnerAccount(userId, username) {
  const cleanUser = (username || '').toLowerCase().trim();
  return (
    userId === 'user-1794726360816' ||
    userId === 'me' ||
    OWNER_HANDLES.includes(cleanUser)
  );
}

function normalizeFollowKey(username, id) {
  const cleanUser = (username || '').toLowerCase().trim();
  if (OWNER_HANDLES.includes(cleanUser) || id === 'user-1794726360816' || id === 'me') {
    return 'spot play';
  }
  return cleanUser || (id || '').toLowerCase().trim();
}

/**
 * 👥 Escucha en tiempo real quién sigue al usuario (seguidores)
 */
export function subscribeUserFollowers(userId, username, onUpdate) {
  if (!isFirebaseConfigured || !db || (!userId && !username)) return () => {};

  try {
    const cleanUser = (username || '').toLowerCase().trim();
    const isOwner = isOwnerAccount(userId, username);

    // Para el dueño, escuchar por 'spot play', 'leonardo', 'leonardoescarlata6' o ID;
    // para creadores con UID real, escuchar por targetId inmutable (resiste cambios de nombre/username)
    const hasRealUid = Boolean(userId && userId !== 'guest' && userId !== 'me');
    const q = isOwner
      ? query(collection(db, FOLLOWS_COLLECTION), where('targetUsername', 'in', [...OWNER_HANDLES, '']))
      : hasRealUid
        ? query(collection(db, FOLLOWS_COLLECTION), where('targetId', '==', userId))
        : query(collection(db, FOLLOWS_COLLECTION), where('targetUsername', '==', cleanUser));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const followers = snapshot.docs
          .map((d) => d.data())
          .filter((f) => f.followerId !== 'guest' && (f.followerUsername || '').toLowerCase() !== 'invitado');
        const uniqueKeys = new Set(
          followers.map((f) => normalizeFollowKey(f.followerUsername, f.followerId)).filter(Boolean)
        );
        onUpdate(uniqueKeys.size, followers);
      },
      (err) => {
        console.warn('Error al escuchar seguidores en Firestore:', err);
      }
    );

    return unsubscribe;
  } catch (e) {
    console.warn('Error inicializando subscribeUserFollowers:', e);
    return () => {};
  }
}

/**
 * 🚶 Escucha en tiempo real a quién sigue el usuario (siguiendo)
 */
export function subscribeUserFollowing(userId, username, onUpdate) {
  if (!isFirebaseConfigured || !db || (!userId && !username)) return () => {};

  try {
    const cleanUser = (username || '').toLowerCase().trim();
    const isOwner = isOwnerAccount(userId, username);
    const hasRealUid = Boolean(userId && userId !== 'guest' && userId !== 'me');
    const q = isOwner
      ? query(collection(db, FOLLOWS_COLLECTION), where('followerUsername', 'in', OWNER_HANDLES))
      : hasRealUid
        ? query(collection(db, FOLLOWS_COLLECTION), where('followerId', '==', userId))
        : query(collection(db, FOLLOWS_COLLECTION), where('followerUsername', '==', cleanUser));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const following = snapshot.docs.map((d) => d.data());
        const followedTargetKeys = following
          .map((f) => [f.targetId, f.targetUsername])
          .flat()
          .filter(Boolean);
        const uniqueTargets = new Set(
          following.map((f) => normalizeFollowKey(f.targetUsername, f.targetId)).filter(Boolean)
        );
        onUpdate(uniqueTargets.size, followedTargetKeys, following);
      },
      (err) => {
        console.warn('Error al escuchar seguidos en Firestore:', err);
      }
    );

    return unsubscribe;
  } catch (e) {
    console.warn('Error inicializando subscribeUserFollowing:', e);
    return () => {};
  }
}
