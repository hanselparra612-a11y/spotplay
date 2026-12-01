import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase/config';

const QUOTA_STORAGE_KEY = 'spotplay_daily_upload_quota_v1';

// Reglas internas silenciosas (nunca expuestas en carteles públicos)
export const DAILY_FREE_UPLOADS = 3;
export const MAX_DAILY_REWARDED_UNLOCKS = 3; // Máx 6 al día (3 gratis + 3 con anuncio 1 a 1)
const MIN_UPLOAD_COOLDOWN_MS = 45 * 1000; // 45s anti-ráfagas de bots

function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isExemptOwnerUser(user) {
  if (!user) return false;
  if (
    typeof window !== 'undefined' &&
    (localStorage.getItem('spotplay_is_owner_device_v1') === 'true' ||
      sessionStorage.getItem('spotplay_admin_auth') === 'true')
  ) {
    return true;
  }
  const uid = String(user.id || '').trim();
  const uname = String(user.username || '').trim().toLowerCase();
  const email = String(user.email || '').trim().toLowerCase();
  return (
    uid === 'user-1794726360816' ||
    uid === 'me' ||
    email === 'leonardoescarlata6@gmail.com' ||
    uname === 'spot play' ||
    uname === 'leonardo'
  );
}

function readLocalQuota(uid, dateKey) {
  try {
    const raw = localStorage.getItem(QUOTA_STORAGE_KEY);
    if (!raw) return { uploadsUsed: 0, unlocksGranted: 0, lastUploadAt: 0 };
    const parsed = JSON.parse(raw);
    const entry = parsed?.[`${uid}_${dateKey}`];
    if (!entry) return { uploadsUsed: 0, unlocksGranted: 0, lastUploadAt: 0 };
    return {
      uploadsUsed: Number(entry.uploadsUsed) || 0,
      unlocksGranted: Math.min(MAX_DAILY_REWARDED_UNLOCKS, Number(entry.unlocksGranted) || 0),
      lastUploadAt: Number(entry.lastUploadAt) || 0,
    };
  } catch {
    return { uploadsUsed: 0, unlocksGranted: 0, lastUploadAt: 0 };
  }
}

function writeLocalQuota(uid, dateKey, data) {
  try {
    const key = `${uid}_${dateKey}`;
    const next = { [key]: data };
    localStorage.setItem(QUOTA_STORAGE_KEY, JSON.stringify(next));
  } catch {}
}

async function readSyncedQuota(uid, dateKey) {
  const local = readLocalQuota(uid, dateKey);
  if (!isFirebaseConfigured || !db || !uid) return local;

  try {
    const ref = doc(db, 'upload_quotas', `${uid}_${dateKey}`);
    const snap = await getDoc(ref);
    if (!snap.exists()) return local;
    const cloud = snap.data() || {};
    const merged = {
      uploadsUsed: Math.max(local.uploadsUsed, Number(cloud.uploadsUsed) || 0),
      unlocksGranted: Math.min(
        MAX_DAILY_REWARDED_UNLOCKS,
        Math.max(local.unlocksGranted, Number(cloud.unlocksGranted) || 0)
      ),
      lastUploadAt: Math.max(local.lastUploadAt, Number(cloud.lastUploadAt) || 0),
    };
    writeLocalQuota(uid, dateKey, merged);
    return merged;
  } catch {
    return local;
  }
}

async function saveSyncedQuota(uid, dateKey, data) {
  writeLocalQuota(uid, dateKey, data);
  if (!isFirebaseConfigured || !db || !uid) return;
  try {
    const ref = doc(db, 'upload_quotas', `${uid}_${dateKey}`);
    await setDoc(
      ref,
      {
        uid,
        dateKey,
        uploadsUsed: data.uploadsUsed,
        unlocksGranted: data.unlocksGranted,
        lastUploadAt: data.lastUploadAt,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {}
}

/**
 * Verifica silenciosamente si el usuario puede publicar ahora o si necesita ver 1 anuncio bonificado.
 */
export async function checkUploadPermission(user) {
  if (!user || !user.id || user.id === 'guest') {
    return {
      allowed: false,
      reason: 'auth_required',
      message: '🔐 Inicia sesión o crea tu cuenta gratis para publicar videos en Spot Play.',
    };
  }

  if (isExemptOwnerUser(user)) {
    return { allowed: true, exempt: true };
  }

  const dateKey = getTodayKey();
  const state = await readSyncedQuota(user.id, dateKey);

  // 1. Enfriamiento anti-bots (45s entre subidas consecutivas)
  const elapsed = Date.now() - (state.lastUploadAt || 0);
  if (state.lastUploadAt > 0 && elapsed < MIN_UPLOAD_COOLDOWN_MS) {
    const waitSeconds = Math.max(1, Math.ceil((MIN_UPLOAD_COOLDOWN_MS - elapsed) / 1000));
    return {
      allowed: false,
      reason: 'cooldown',
      waitSeconds,
      message: `⏳ Por seguridad anti-spam, espera ${waitSeconds} segundos antes de tu siguiente publicación.`,
    };
  }

  const allowedSlotsToday = DAILY_FREE_UPLOADS + state.unlocksGranted;

  // 2. Tiene cupo disponible hoy (dentro de las 3 gratis o ya desbloqueó +1 con anuncio)
  if (state.uploadsUsed < allowedSlotsToday) {
    return { allowed: true };
  }

  // 3. Ya usó sus 3 gratis (o el desbloqueo previo), pero aún puede desbloquear de 1 en 1 viendo anuncio (hasta 3 extras)
  if (state.unlocksGranted < MAX_DAILY_REWARDED_UNLOCKS) {
    return {
      allowed: false,
      reason: 'requires_rewarded_ad',
      remainingUnlocks: MAX_DAILY_REWARDED_UNLOCKS - state.unlocksGranted,
      nextUploadNumber: state.uploadsUsed + 1,
    };
  }

  // 4. Ya alcanzó el máximo diario total (3 gratis + 3 con anuncio = 6 en el día)
  return {
    allowed: false,
    reason: 'daily_cap_reached',
    message:
      '🛡️ Ya completaste todas tus publicaciones disponibles por hoy. ¡Mañana se renovarán automáticamente tus espacios gratuitos!',
  };
}

/**
 * Otorga exactamente +1 publicación adicional hoy tras completar un anuncio bonificado completo.
 */
export async function grantOneRewardedUploadSlot(user) {
  if (!user || !user.id || user.id === 'guest' || isExemptOwnerUser(user)) return true;
  const dateKey = getTodayKey();
  const state = await readSyncedQuota(user.id, dateKey);
  if (state.unlocksGranted >= MAX_DAILY_REWARDED_UNLOCKS) return false;

  const updated = {
    ...state,
    unlocksGranted: Math.min(MAX_DAILY_REWARDED_UNLOCKS, state.unlocksGranted + 1),
  };
  await saveSyncedQuota(user.id, dateKey, updated);
  return true;
}

/**
 * Registra una subida exitosa en el contador diario interno del usuario.
 */
export async function recordCompletedUpload(user) {
  if (!user || !user.id || user.id === 'guest' || isExemptOwnerUser(user)) return;
  const dateKey = getTodayKey();
  const state = await readSyncedQuota(user.id, dateKey);
  const updated = {
    ...state,
    uploadsUsed: state.uploadsUsed + 1,
    lastUploadAt: Date.now(),
  };
  await saveSyncedQuota(user.id, dateKey, updated);
}
