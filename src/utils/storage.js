// Capa de persistencia en LocalStorage para guardar cambios offline y mantener datos
import { INITIAL_VIDEOS, CURRENT_USER, SEED_CREATORS_MAP } from '../data/mockVideos.js';
import { doc, setDoc, onSnapshot } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase/config.js';

export const OWNER_USER_ID = 'user-1794726360816';
export const OWNER_DEVICE_KEY = 'spotplay_owner_pin_authenticated_v13';

export const GUEST_USER = {
  id: 'guest',
  name: 'Invitado',
  username: 'invitado',
  avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&auto=format&fit=crop&q=80',
  bio: 'Modo invitado. ¡Crea tu cuenta para subir videos, comentar y seguir creadores!',
  followingCount: 0,
  followersCount: '0',
  likesCount: '0',
};

// Purga forzada de caché para eliminar perfiles/videos de prueba antiguos y limpiar likes automáticos residuales
const PURGE_KEY = 'spotplay_purge_v9_clean_real_avatars';
if (typeof window !== 'undefined' && localStorage.getItem(PURGE_KEY) !== 'done') {
  try {
    localStorage.removeItem('spotplay_videos_v1');
    localStorage.removeItem('spotplay_videos_v2');
    localStorage.removeItem('spotplay_videos_v3');
    localStorage.removeItem('spotplay_videos_v4');
    localStorage.removeItem('spotplay_videos_offline_v2');
    localStorage.removeItem('spotplay_followed_creator_ids_v1');
    localStorage.removeItem('toktik_videos_1986_v2');
    localStorage.removeItem('spotplay_likes_v1');
    localStorage.removeItem('spotplay_likes_v2');
    // Sanitizar metadatos de videos subidos en localStorage para que los corazones inicien blancos (isLiked: false, likes: 0)
    const metaRaw = localStorage.getItem('spotplay_user_uploaded_meta_v2');
    if (metaRaw) {
      const metaList = JSON.parse(metaRaw);
      if (Array.isArray(metaList)) {
        const cleanedMeta = metaList.map((v) => ({
          ...v,
          isLiked: false,
          stats: { ...(v.stats || {}), likes: 0 },
        }));
        localStorage.setItem('spotplay_user_uploaded_meta_v2', JSON.stringify(cleanedMeta));
      }
    }
    localStorage.setItem(PURGE_KEY, 'done');
  } catch (e) {}
}

// Purga definitiva v13: Resetear a Modo Invitado en todos los dispositivos que no hayan verificado con el PIN 1986
const PURGE_V13_KEY = 'spotplay_purge_v13_reset_all_to_guest';
if (typeof window !== 'undefined' && localStorage.getItem(PURGE_V13_KEY) !== 'done') {
  try {
    const isOwner = localStorage.getItem('spotplay_owner_pin_authenticated_v13') === 'true';
    if (!isOwner) {
      localStorage.removeItem('spotplay_is_owner_device_v1');
      sessionStorage.removeItem('spotplay_admin_auth');
      localStorage.setItem('spotplay_user_v2', JSON.stringify(GUEST_USER));
      localStorage.removeItem('spotplay_videos_v4');
    }
    localStorage.setItem(PURGE_V13_KEY, 'done');
  } catch (e) {
    console.warn('Error en purga v13:', e);
  }
}

// Purga definitiva v12: Limpieza total de sesión de invitados y caché local
const PURGE_V12_KEY = 'spotplay_purge_v12_reset_guests';
if (typeof window !== 'undefined' && localStorage.getItem(PURGE_V12_KEY) !== 'done') {
  try {
    const isOwner = localStorage.getItem(OWNER_DEVICE_KEY) === 'true' || sessionStorage.getItem('spotplay_admin_auth') === 'true';
    if (!isOwner) {
      // Resetear al 100% el usuario guardado a Modo Invitado
      localStorage.setItem('spotplay_user_v2', JSON.stringify(GUEST_USER));
      localStorage.removeItem('spotplay_videos_v4');
      localStorage.removeItem('spotplay_videos_v1');
      localStorage.removeItem('spotplay_videos_v2');
      localStorage.removeItem('spotplay_videos_v3');
      localStorage.removeItem('spotplay_videos_offline_v2');
      sessionStorage.removeItem('spotplay_admin_auth');
    }
    localStorage.setItem(PURGE_V12_KEY, 'done');
  } catch (e) {
    console.warn('Error en purga v12:', e);
  }
}

const VIDEOS_STORAGE_KEY = 'spotplay_videos_v4';
const USER_STORAGE_KEY = 'spotplay_user_v2';
const ORDERS_STORAGE_KEY = 'spotplay_orders_v2';
const BOOKMARKS_STORAGE_KEY = 'spotplay_bookmarks_v2';
const LIKES_STORAGE_KEY = 'spotplay_likes_v3';
const REPORTS_STORAGE_KEY = 'spotplay_reports_v1';
const BLOCKED_USERS_STORAGE_KEY = 'spotplay_blocked_users_v1';
const DELETED_VIDEOS_KEY = 'spotplay_deleted_video_ids_v2';

export function getDeletedVideoIds() {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(DELETED_VIDEOS_KEY) : null;
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

export function markVideoAsDeleted(id, description = '') {
  if (!id && !description) return;
  try {
    const set = getDeletedVideoIds();
    if (id) set.add(String(id));
    localStorage.setItem(DELETED_VIDEOS_KEY, JSON.stringify(Array.from(set)));

    // Limpiar también de spotplay_user_uploaded_meta_v2 para que no resucite
    try {
      const metaKey = 'spotplay_user_uploaded_meta_v2';
      const existingMeta = JSON.parse(localStorage.getItem(metaKey) || '[]');
      const filtered = existingMeta.filter((v) => {
        if (id && v.id === id) return false;
        if (v.description && typeof v.description === 'string' && v.description.toLowerCase().includes('piloto')) return false;
        return true;
      });
      localStorage.setItem(metaKey, JSON.stringify(filtered));
    } catch {}
  } catch {}
}

// Claves legadas para migración transparente sin pérdida de datos
const LEGACY_VIDEOS_KEY = 'toktik_videos_1986_v2';
const LEGACY_USER_KEY = 'toktik_user_1986_v2';
const LEGACY_ORDERS_KEY = 'toktik_orders_1986_v1';

export const INITIAL_SAMPLE_ORDERS = [
  {
    orderId: 'DIR-849201',
    productName: 'Chaqueta Streetwear Rompevientos',
    storeName: 'Urban Streetwear SAS',
    storeCity: 'Medellín',
    storeWhatsapp: '573128525929',
    selectedSize: 'M',
    selectedColor: 'Negro Puro',
    quantity: 1,
    status: 'WHATSAPP_CONTACTED', // Contactado por WhatsApp
    totalPaid: 159000,
    commissionPercent: 10,
    commissionEarned: 15900,
    creatorUsername: 'carolina_style',
    date: 'Hoy',
    type: 'DIRECT_SHOWCASE',
  },
  {
    orderId: 'DIR-739102',
    productName: 'Combo Burger Master Doble Carne + Papas',
    storeName: 'Burger Master Artesanal',
    storeCity: 'Medellín',
    storeWhatsapp: '573147772211',
    selectedSize: 'Individual',
    selectedColor: 'Salsa Especial',
    quantity: 2,
    status: 'DELIVERED', // Entregado a satisfacción
    totalPaid: 64000,
    commissionPercent: 8,
    commissionEarned: 5120,
    creatorUsername: 'valeria_fit',
    date: 'Ayer',
    type: 'DIRECT_SHOWCASE',
  },
];

export function loadPersistedOrders() {
  try {
    const raw = localStorage.getItem(ORDERS_STORAGE_KEY) || localStorage.getItem(LEGACY_ORDERS_KEY);
    if (!raw) return INITIAL_SAMPLE_ORDERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_SAMPLE_ORDERS;
  } catch (err) {
    return INITIAL_SAMPLE_ORDERS;
  }
}

export function savePersistedOrders(orders) {
  try {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
  } catch (err) {
    console.warn('Error al guardar pedidos:', err);
  }
}

export function loadPersistedBookmarks() {
  try {
    const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

export function savePersistedBookmarks(bookmarkIds) {
  try {
    localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarkIds));
  } catch (err) {
    console.warn('Error al guardar favoritos en localStorage:', err);
  }
}

export function loadPersistedLikes() {
  try {
    const raw = localStorage.getItem(LIKES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

export function savePersistedLikes(likedIds) {
  try {
    localStorage.setItem(LIKES_STORAGE_KEY, JSON.stringify(likedIds));
  } catch (err) {
    console.warn('Error al guardar likes en localStorage:', err);
  }
}

export const FOLLOWS_STORAGE_KEY = 'spotplay_followed_creator_ids_v2';

export function loadPersistedFollows() {
  try {
    const raw = localStorage.getItem(FOLLOWS_STORAGE_KEY) || localStorage.getItem('spotplay_followed_creator_ids_v1');
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

export function savePersistedFollows(followedIds) {
  try {
    localStorage.setItem(FOLLOWS_STORAGE_KEY, JSON.stringify(followedIds));
  } catch (err) {
    console.warn('Error al guardar seguidos en localStorage:', err);
  }
}

export const VIEWS_STORAGE_KEY = 'spotplay_video_views';

export function loadPersistedViews() {
  try {
    const raw = localStorage.getItem(VIEWS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (err) {
    return {};
  }
}

export function savePersistedViews(viewsMap) {
  try {
    localStorage.setItem(VIEWS_STORAGE_KEY, JSON.stringify(viewsMap));
  } catch (err) {
    console.warn('Error al guardar vistas en localStorage:', err);
  }
}

export function loadPersistedVideos() {
  try {
    const raw = localStorage.getItem(VIDEOS_STORAGE_KEY);
    const bookmarkedIds = new Set(loadPersistedBookmarks());
    const likedIds = new Set(loadPersistedLikes());
    const followedCreators = new Set(loadPersistedFollows());
    const viewsMap = loadPersistedViews();
    let list = INITIAL_VIDEOS;
    if (raw) {
      const parsed = JSON.parse(raw);
      const mockAuthors = [
        'sofia_creative', 'valeria_fit', 'elparce_humor', 'burgermaster_oficial',
        'camila_nails', 'chef_mateo', 'daniel_beats', 'andres_tech',
        'lucia_travels', 'santiago_fitness', 'elena_pastry', 'felipe_art',
        'mariana_dance', 'alejo_skate', 'isa_makeup', 'david_gamestudio',
        'cata_yoga', 'juanma_tatuajes'
      ];
      const deletedIds = getDeletedVideoIds();
      const cleaned = Array.isArray(parsed)
        ? parsed.filter((v) => {
            // Descartar videos eliminados permanentemente o que contengan 'piloto'
            if (deletedIds.has(v.id)) return false;
            if (v.description && typeof v.description === 'string' && v.description.toLowerCase().includes('piloto')) return false;
            // Descartar videos mock de prueba antiguos
            if (v.id && (v.id.startsWith('vid-') || v.id.startsWith('demo-'))) return false;
            if (v.author && mockAuthors.includes(v.author.username)) return false;
            return true;
          })
        : [];

      // Integrar metadatos de videos subidos por el usuario desde el backup v2
      try {
        const userMetaRaw = localStorage.getItem('spotplay_user_uploaded_meta_v2');
        if (userMetaRaw) {
          const userMetaList = JSON.parse(userMetaRaw);
          if (Array.isArray(userMetaList) && userMetaList.length > 0) {
            const currentIds = new Set(cleaned.map((v) => v.id));
            userMetaList.forEach((uVid) => {
              if (
                !currentIds.has(uVid.id) &&
                !deletedIds.has(uVid.id) &&
                !(uVid.description && typeof uVid.description === 'string' && uVid.description.toLowerCase().includes('piloto'))
              ) {
                cleaned.unshift(uVid);
                currentIds.add(uVid.id);
              }
            });
          }
        }
      } catch (uErr) {}

      if (cleaned.length > 0) {
        // Asegurar que si INITIAL_VIDEOS tiene nuevos videos subidos, se incluyan siempre
        const existingIds = new Set(cleaned.map((v) => v.id));
        const missingFromInitial = INITIAL_VIDEOS.filter((v) => !existingIds.has(v.id) && !deletedIds.has(v.id) && !v.description?.toLowerCase().includes('piloto'));
        list = [...missingFromInitial, ...cleaned];
      }
    }
    const deletedIds = getDeletedVideoIds();
    return list.filter((v) => !deletedIds.has(v.id) && !v.description?.toLowerCase().includes('piloto')).map((v) => {
      const { isPromoted, promotedCta, ...cleanVid } = v;
      const realCommentsList = (v.comments || []).map((c) => ({
        ...c,
        text: typeof c.text === 'string'
          ? c.text.replace(/por Coordinadora/gi, 'por WhatsApp a la tienda').replace(/VideoSpot/gi, 'Spot Play').replace(/SpotPlay/gi, 'Spot Play')
          : c.text,
      }));
      const realCommentsCount = realCommentsList.reduce(
        (acc, curr) => acc + 1 + (curr.replies?.length || 0),
        0
      );

      const isBookmarked = bookmarkedIds.has(v.id);
      const isLiked = likedIds.has(v.id);

      // 👁️ Vistas reales persistidas
      const persistedViews = typeof viewsMap[v.id] === 'number' ? viewsMap[v.id] : 0;
      const rawViews = typeof v.stats?.views === 'number' ? v.stats.views : (typeof v.views === 'number' ? v.views : 0);
      const cleanViews = Math.max(rawViews, persistedViews);

      // 🎯 MODO REAL ESTRICTO: Los likes comunitarios reales del video
      const rawLikes = typeof v.stats?.likes === 'number' ? v.stats.likes : 0;
      const cleanLikes = typeof rawLikes === 'number' ? (isLiked ? Math.max(1, rawLikes) : Math.max(0, rawLikes)) : (isLiked ? 1 : 0);

      const rawBookmarks = typeof v.stats?.bookmarks === 'number' ? v.stats.bookmarks : 0;
      const cleanBookmarks = rawBookmarks > 99 ? (isBookmarked ? 1 : 0) : rawBookmarks;

      const rawShares = typeof v.stats?.shares === 'number' ? v.stats.shares : 0;
      const cleanShares = rawShares > 99 ? 0 : rawShares;

      // Saneamiento de autor a Modo Real con persistencia de seguidos
      const isOwnerVid = Boolean(
        v.author?.id === 'user-1794726360816' ||
        v.author?.id === 'me' ||
        v.author?.username?.toLowerCase() === 'leonardo' ||
        v.author?.username?.toLowerCase() === 'spot play' ||
        v.author?.username?.toLowerCase() === 'spotplay' ||
        v.userId === 'user-1794726360816'
      );
      const isFollowing = Boolean(
        v.author && (
          followedCreators.has(v.author.id) ||
          (v.author.username && followedCreators.has(v.author.username)) ||
          (isOwnerVid && (followedCreators.has('user-1794726360816') || followedCreators.has('spot play') || followedCreators.has('leonardo')))
        )
      );
      const cleanAuthor = isOwnerVid
        ? {
            ...v.author,
            id: CURRENT_USER.id,
            name: CURRENT_USER.name,
            username: CURRENT_USER.username,
            avatar: CURRENT_USER.avatar,
            isVerified: true,
            isFollowing,
            followersCount: typeof v.author?.followersCount === 'number' ? v.author.followersCount : 0,
            followingCount: typeof v.author?.followingCount === 'number' ? v.author.followingCount : 0,
            likesCount: typeof v.author?.likesCount === 'number' ? v.author.likesCount : 0,
          }
        : v.author
        ? {
            ...v.author,
            isFollowing,
            followersCount: typeof v.author.followersCount === 'number' ? v.author.followersCount : 0,
            followingCount: typeof v.author.followingCount === 'number' ? v.author.followingCount : 0,
            likesCount: typeof v.author.likesCount === 'number' ? v.author.likesCount : 0,
          }
        : v.author;

      return {
        ...cleanVid,
        author: cleanAuthor,
        isBookmarked,
        isLiked,
        stats: {
          ...v.stats,
          views: cleanViews,
          likes: cleanLikes,
          comments: realCommentsCount,
          bookmarks: cleanBookmarks,
          shares: cleanShares,
        },
        comments: realCommentsList,
        tags: Array.isArray(v.tags) ? v.tags.map((t) => (t === 'videospot' ? 'spotplay' : t)) : v.tags,
      };
    });
  } catch (err) {
    console.warn('Error al leer videos de localStorage:', err);
    return INITIAL_VIDEOS;
  }
}

export function savePersistedVideos(videos) {
  try {
    // Preservar los videos del usuario sin persistir URLs efímeras de blobs muertas en localStorage
    const serializableVideos = (videos || [])
      .map(({ isPromoted, promotedCta, ...cleanVid }) => {
        let cleanAuthor = cleanVid.author;
        if (cleanAuthor && typeof cleanAuthor.avatar === 'string' && cleanAuthor.avatar.startsWith('data:image')) {
          cleanAuthor = { ...cleanAuthor, avatar: '/default-avatar.png' };
        }
        const safeUrl = (cleanVid.videoUrl && cleanVid.videoUrl.startsWith('blob:')) ? '' : cleanVid.videoUrl;
        return { ...cleanVid, videoUrl: safeUrl, author: cleanAuthor };
      });
    localStorage.setItem(VIDEOS_STORAGE_KEY, JSON.stringify(serializableVideos));
  } catch (err) {
    console.warn('Error al guardar videos en localStorage:', err);
  }
}



export function loadPersistedUser() {
  try {
    const isOwnerDevice = typeof window !== 'undefined' && (
      localStorage.getItem(OWNER_DEVICE_KEY) === 'true' ||
      localStorage.getItem('spotplay_is_owner_device_v1') === 'true' ||
      sessionStorage.getItem('spotplay_admin_auth') === 'true'
    );

    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) {
      if (isOwnerDevice) {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(CURRENT_USER));
        return CURRENT_USER;
      }
      return GUEST_USER;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.id || parsed.id === 'guest') {
      if (isOwnerDevice) {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(CURRENT_USER));
        return CURRENT_USER;
      }
      return GUEST_USER;
    }
    const rawDeleted = typeof window !== 'undefined' ? localStorage.getItem(DELETED_VIDEOS_KEY) : null;
    let hasOwnerDeletedVideos = false;
    try {
      hasOwnerDeletedVideos = rawDeleted && JSON.parse(rawDeleted)?.length > 0;
    } catch {}

    const isOwnerId = parsed.id === OWNER_USER_ID || parsed.id === 'me';

    if (isOwnerId) {
      const isOwnerVerified = isOwnerDevice || (typeof window !== 'undefined' && sessionStorage.getItem('spotplay_admin_auth') === 'true');
      if (!isOwnerVerified) {
        // Si no está verificado como dueño, NUNCA heredar perfil de Leonardo en otro celular
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(GUEST_USER));
        return GUEST_USER;
      }
      if (typeof window !== 'undefined') {
        localStorage.setItem(OWNER_DEVICE_KEY, 'true');
      }
    }

    const isRealAvatar = parsed.avatar && typeof parsed.avatar === 'string' && (parsed.avatar.startsWith('data:image') || parsed.avatar.startsWith('http'));
    const cleanFollowers = typeof parsed.followersCount === 'number' ? parsed.followersCount : 0;
    const cleanFollowing = typeof parsed.followingCount === 'number' ? parsed.followingCount : 0;
    const cleanLikes = typeof parsed.likesCount === 'number' ? parsed.likesCount : 0;

    const cleanId = (!parsed.id || parsed.id === 'me') ? OWNER_USER_ID : parsed.id;
    const isLeonardo = isOwnerId && (isOwnerDevice || hasOwnerDeletedVideos);
    const cleanName = (!parsed.name || parsed.name === 'Mi Perfil Creador' || parsed.name === 'nuevo_creador' || parsed.name === 'Leonardo')
      ? (isLeonardo ? CURRENT_USER.name : 'Usuario')
      : parsed.name;
    const cleanUsername = (!parsed.username || parsed.username === 'nuevo_creador' || parsed.username === 'mi_spotplay' || parsed.username?.toLowerCase() === 'leonardo')
      ? (isLeonardo ? CURRENT_USER.username : 'usuario')
      : parsed.username;

    const isOldPersonalAvatar = typeof parsed.avatar === 'string' && parsed.avatar.startsWith('data:image/jpeg;base64,/9j/4QC4RXhpZgAATU0AKgAAAAg');
    const finalAvatar = (isLeonardo && (isOldPersonalAvatar || !isRealAvatar))
      ? CURRENT_USER.avatar
      : (isRealAvatar ? parsed.avatar : (isLeonardo ? CURRENT_USER.avatar : GUEST_USER.avatar));

    const { coins, wallet, receivedGifts, ...restParsed } = parsed;

    return {
      ...(isLeonardo ? CURRENT_USER : GUEST_USER),
      ...restParsed,
      id: cleanId,
      name: cleanName,
      username: cleanUsername,
      followersCount: cleanFollowers,
      followingCount: cleanFollowing,
      baseLikesCount: 0,
      likesCount: cleanLikes,
      avatar: finalAvatar,
      bio: typeof parsed.bio === 'string' && !parsed.bio.toLowerCase().includes('modo invitado') ? parsed.bio.replace(/VideoSpot/gi, 'Spot Play').replace(/SpotPlay/gi, 'Spot Play') : (isLeonardo ? CURRENT_USER.bio : GUEST_USER.bio),
    };
  } catch (err) {
    return GUEST_USER;
  }
}

export function markAsOwnerDevice(user = CURRENT_USER) {
  try {
    localStorage.setItem(OWNER_DEVICE_KEY, 'true');
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  } catch (e) {}
}

export function savePersistedUser(user) {
  try {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));

    // Sincronizar el perfil con el servidor compartido
    if (user && user.id && user.id !== 'guest') {
      fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(user),
      }).catch(() => {});
    }
  } catch (err) {
    console.warn('Error al guardar usuario en localStorage:', err);
  }
}

// 🛡️ Moderación y Denuncias de la Comunidad (Obligatorio Google Play & AdMob)
export function loadPersistedReports() {
  try {
    const raw = localStorage.getItem(REPORTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

export function savePersistedReports(reports) {
  try {
    localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(reports));
  } catch (err) {
    console.warn('Error al guardar denuncias en localStorage:', err);
  }
}

export function loadPersistedBlockedUsers() {
  try {
    const raw = localStorage.getItem(BLOCKED_USERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

export function savePersistedBlockedUsers(blockedList) {
  try {
    localStorage.setItem(BLOCKED_USERS_STORAGE_KEY, JSON.stringify(blockedList));
  } catch (err) {
    console.warn('Error al guardar usuarios bloqueados en localStorage:', err);
  }
}

// 📢 Comunicados Oficiales y Difusión Masiva a la Comunidad
export const BROADCASTS_STORAGE_KEY = 'spotplay_official_broadcasts';

export function loadPersistedBroadcasts() {
  try {
    const raw = localStorage.getItem(BROADCASTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

export function savePersistedBroadcasts(broadcasts, syncCloud = true) {
  try {
    localStorage.setItem(BROADCASTS_STORAGE_KEY, JSON.stringify(broadcasts));
  } catch (err) {
    console.warn('Error al guardar comunicados en localStorage:', err);
  }
  if (syncCloud && isFirebaseConfigured && db) {
    setDoc(
      doc(db, 'system', 'official_broadcasts'),
      {
        items: Array.isArray(broadcasts) ? broadcasts.slice(0, 50) : [],
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    ).catch(() => {});
  }
}

export function subscribeOfficialBroadcasts(onUpdate) {
  if (!isFirebaseConfigured || !db) return () => {};
  try {
    return onSnapshot(
      doc(db, 'system', 'official_broadcasts'),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (Array.isArray(data?.items)) {
          savePersistedBroadcasts(data.items, false);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('spotplay_broadcast_synced', { detail: data.items }));
          }
          if (onUpdate) onUpdate(data.items);
        }
      },
      () => {}
    );
  } catch {
    return () => {};
  }
}

function normalizeBroadcastId(rawId) {
  if (!rawId) return '';
  return String(rawId)
    .replace(/^msg-live-/, '')
    .replace(/^msg-/, '')
    .trim();
}

export function addOfficialBroadcast({ title, message, target = 'all' }) {
  try {
    const broadcasts = loadPersistedBroadcasts();

    // Evitar duplicados si se llama dos veces con el mismo contenido en menos de 3.5 segundos
    const recentDuplicate = broadcasts.find(
      (b) => b.title === title && b.message === message && Math.abs(Date.now() - new Date(b.date).getTime()) < 3500
    );
    if (recentDuplicate) {
      return recentDuplicate;
    }

    const newBcast = {
      id: `bcast-${Date.now()}`,
      title: title || '👑 Comunicado Oficial Spot Play',
      message: message || '',
      target,
      timestamp: new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }),
      date: new Date().toISOString(),
      edited: false,
    };
    const updatedBroadcasts = [newBcast, ...broadcasts];
    savePersistedBroadcasts(updatedBroadcasts, true);

    // Inyectar en el chat oficial de Spot Play Oficial en localStorage evitando duplicados
    const chatKeys = ['spotplay_chat_sys', 'spotplay_chat_spotplay_soporte'];
    chatKeys.forEach((key) => {
      try {
        let existing = [];
        const raw = localStorage.getItem(key);
        if (raw) existing = JSON.parse(raw);
        if (!Array.isArray(existing)) existing = [];

        if (existing.some((m) => m.broadcastId === newBcast.id || (m.text && m.text.includes(newBcast.message)))) {
          return;
        }

        const bcastMsg = {
          id: `msg-${newBcast.id}`,
          broadcastId: newBcast.id,
          sender: 'partner',
          isBroadcast: true,
          title: newBcast.title,
          rawMessage: newBcast.message,
          text: `📢 COMUNICADO OFICIAL: ${newBcast.title}\n\n${newBcast.message}`,
          time: newBcast.timestamp,
          edited: false,
          read: false,
        };

        const updatedMessages = [...existing, bcastMsg];
        localStorage.setItem(key, JSON.stringify(updatedMessages));
      } catch (e) {
        console.warn('Error inyectando comunicado en chat oficial:', e);
      }
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('spotplay_broadcast', { detail: newBcast }));
    }

    return newBcast;
  } catch (err) {
    console.warn('Error agregando comunicado oficial:', err);
    return null;
  }
}

export function updateOfficialBroadcast(targetId, { title, message }, fallbackOldText = '') {
  try {
    const cleanMsg = (message || '').trim();
    if (!cleanMsg) return null;

    const normId = normalizeBroadcastId(targetId);
    const broadcasts = loadPersistedBroadcasts();
    let updatedItem = null;

    const updatedBroadcasts = broadcasts.map((b) => {
      const matchesId = normId && b.id === normId;
      const matchesText = !matchesId && fallbackOldText && b.message && fallbackOldText.includes(b.message);
      if (matchesId || matchesText) {
        updatedItem = {
          ...b,
          title: (title || b.title || '👑 Comunicado Oficial Spot Play').trim(),
          message: cleanMsg,
          edited: true,
          updatedAt: new Date().toISOString(),
        };
        return updatedItem;
      }
      return b;
    });

    // Si el mensaje estaba solo en el historial local del chat sin entrada previa en broadcasts, registrarlo actualizado
    if (!updatedItem) {
      updatedItem = {
        id: normId || `bcast-${Date.now()}`,
        title: (title || '👑 Comunicado Oficial Spot Play').trim(),
        message: cleanMsg,
        target: 'all',
        timestamp: new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }),
        date: new Date().toISOString(),
        edited: true,
        updatedAt: new Date().toISOString(),
      };
      updatedBroadcasts.unshift(updatedItem);
    }

    savePersistedBroadcasts(updatedBroadcasts, true);

    const newFormattedText = `📢 COMUNICADO OFICIAL: ${updatedItem.title}\n\n${updatedItem.message}`;
    const chatKeys = ['spotplay_chat_sys', 'spotplay_chat_spotplay_soporte'];
    chatKeys.forEach((key) => {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return;
        const existing = JSON.parse(raw);
        if (!Array.isArray(existing)) return;

        const nextMessages = existing.map((m) => {
          if (!m.isBroadcast) return m;
          const mNorm = normalizeBroadcastId(m.broadcastId || m.id);
          const idMatch = normId && mNorm === normId;
          const txtMatch = !idMatch && fallbackOldText && m.text === fallbackOldText;
          if (idMatch || txtMatch) {
            return {
              ...m,
              broadcastId: updatedItem.id,
              title: updatedItem.title,
              rawMessage: updatedItem.message,
              text: newFormattedText,
              edited: true,
            };
          }
          return m;
        });
        localStorage.setItem(key, JSON.stringify(nextMessages));
      } catch {}
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('spotplay_broadcast_updated', { detail: updatedItem }));
    }

    return updatedItem;
  } catch (err) {
    console.warn('Error editando comunicado oficial:', err);
    return null;
  }
}

export function deleteOfficialBroadcast(targetId, fallbackOldText = '') {
  try {
    const normId = normalizeBroadcastId(targetId);
    const broadcasts = loadPersistedBroadcasts();
    const updatedBroadcasts = broadcasts.filter((b) => {
      const matchesId = normId && b.id === normId;
      const matchesText = !matchesId && fallbackOldText && b.message && fallbackOldText.includes(b.message);
      return !(matchesId || matchesText);
    });
    savePersistedBroadcasts(updatedBroadcasts, true);

    const chatKeys = ['spotplay_chat_sys', 'spotplay_chat_spotplay_soporte'];
    chatKeys.forEach((key) => {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return;
        const existing = JSON.parse(raw);
        if (!Array.isArray(existing)) return;
        const nextMessages = existing.filter((m) => {
          if (!m.isBroadcast) return true;
          const mNorm = normalizeBroadcastId(m.broadcastId || m.id);
          const idMatch = normId && mNorm === normId;
          const txtMatch = !idMatch && fallbackOldText && m.text === fallbackOldText;
          return !(idMatch || txtMatch);
        });
        localStorage.setItem(key, JSON.stringify(nextMessages));
      } catch {}
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('spotplay_broadcast_deleted', { detail: { id: normId, fallbackOldText } }));
    }
    return true;
  } catch {
    return false;
  }
}


