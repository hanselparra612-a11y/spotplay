// =====================================================================
// 📱 SERVICIO OFICIAL GOOGLE ADMOB - SPOT PLAY (100% GOOGLE PLAY SAFE)
// Monetización limpia mediante anuncios estándar (Banners, Intersticiales
// y Nativos en el Feed), sin monedas virtuales ni pasarelas externas.
// =====================================================================

import { Capacitor } from '@capacitor/core';
import { AdMob } from '@capacitor-community/admob';

const ADMOB_STORAGE_KEY = 'spotplay_admob_config_v1';
const ADMOB_METRICS_KEY = 'spotplay_admob_metrics_v1';

export const DEFAULT_ADMOB_CONFIG = {
  monetizationMode: 'ADMOB_ONLY',

  // App ID de AdMob (Android - ID de prueba oficial en desarrollo)
  appId: 'ca-app-pub-3940256099942544~3347511713',

  // Bloques de Anuncios Estándar y Bonificados (Ad Units)
  adUnits: {
    bannerId: 'ca-app-pub-3940256099942544/6300978111',
    interstitialId: 'ca-app-pub-3940256099942544/1033173712',
    nativeFeedId: 'ca-app-pub-3940256099942544/2247696110',
    rewardedUploadId: 'ca-app-pub-3940256099942544/5224354917',
  },

  feedAdFrequency: 6,
  usdToCopRate: 4000,

  isBannerEnabled: true,
  isNativeFeedEnabled: true,
  isInterstitialEnabled: true,
  isRewardedUploadEnabled: true,
  isTestMode: true,
};

export const DEFAULT_ADMOB_METRICS = {
  impressions: 0,
  clicks: 0,
  estimatedRevenueUSD: 0,
  averageECPM: 1.85,
  totalEarnedUSD: 0,
  ecpmUSD: 1.85,
  bannerImpressions: 0,
  recentEvents: [],
  history: [
    { date: 'Lun', impressions: 0, earningsUSD: 0 },
    { date: 'Mar', impressions: 0, earningsUSD: 0 },
    { date: 'Mié', impressions: 0, earningsUSD: 0 },
    { date: 'Jue', impressions: 0, earningsUSD: 0 },
    { date: 'Vie', impressions: 0, earningsUSD: 0 },
    { date: 'Sáb', impressions: 0, earningsUSD: 0 },
    { date: 'Dom', impressions: 0, earningsUSD: 0 },
  ],
};

let isAdMobInitialized = false;

export function isNativePlatform() {
  return typeof window !== 'undefined' && Capacitor.isNativePlatform();
}

export async function initializeAdMob() {
  if (isAdMobInitialized) return;
  if (!isNativePlatform()) return;

  try {
    const config = loadAdMobConfig();
    await AdMob.initialize({
      requestTrackingAuthorization: true,
      testingDevices: ['EMULATOR'],
      initializeForTesting: config.isTestMode,
    });
    isAdMobInitialized = true;
    console.log('✅ Google AdMob SDK inicializado con éxito');
  } catch (err) {
    console.warn('⚠️ No se pudo inicializar AdMob nativo:', err);
  }
}

export function loadAdMobConfig() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = localStorage.getItem(ADMOB_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return { ...DEFAULT_ADMOB_CONFIG, ...parsed };
      }
    }
  } catch (err) {
    console.error('Error al cargar configuración de AdMob:', err);
  }
  return DEFAULT_ADMOB_CONFIG;
}

export function saveAdMobConfig(config) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(ADMOB_STORAGE_KEY, JSON.stringify(config));
      window.dispatchEvent(new CustomEvent('spotplay_admob_config_updated', { detail: config }));
    }
  } catch (err) {
    console.error('Error al guardar configuración de AdMob:', err);
  }
}

export function isAdMobOnlyMode() {
  return true;
}

export function loadAdMobMetrics() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = localStorage.getItem(ADMOB_METRICS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const estUSD = Number(parsed.estimatedRevenueUSD ?? parsed.totalEarnedUSD ?? 0);
        const ecpm = Number(parsed.averageECPM ?? parsed.ecpmUSD ?? DEFAULT_ADMOB_METRICS.averageECPM);
        const banners = Number(parsed.bannerImpressions ?? parsed.impressions ?? 0);
        return {
          ...DEFAULT_ADMOB_METRICS,
          ...parsed,
          estimatedRevenueUSD: estUSD,
          totalEarnedUSD: estUSD,
          averageECPM: ecpm,
          ecpmUSD: ecpm,
          bannerImpressions: banners,
          recentEvents: Array.isArray(parsed.recentEvents) ? parsed.recentEvents : [],
        };
      }
    }
  } catch (err) {
    console.error('Error al cargar métricas de AdMob:', err);
  }
  return DEFAULT_ADMOB_METRICS;
}

export function saveAdMobMetrics(metrics) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(ADMOB_METRICS_KEY, JSON.stringify(metrics));
    }
  } catch (err) {
    console.error('Error al guardar métricas de AdMob:', err);
  }
}

export function trackAdImpression() {
  try {
    const current = loadAdMobMetrics();
    const rpmCents = 0.0018;
    const updatedEst = Number(((current.estimatedRevenueUSD || 0) + rpmCents).toFixed(4));
    const updated = {
      ...current,
      impressions: (current.impressions || 0) + 1,
      bannerImpressions: (current.bannerImpressions || 0) + 1,
      estimatedRevenueUSD: updatedEst,
      totalEarnedUSD: updatedEst,
    };
    saveAdMobMetrics(updated);
    return updated;
  } catch {
    return DEFAULT_ADMOB_METRICS;
  }
}

export function trackAdClick() {
  try {
    const current = loadAdMobMetrics();
    const updatedEst = Number(((current.estimatedRevenueUSD || 0) + 0.015).toFixed(4));
    const updated = {
      ...current,
      clicks: (current.clicks || 0) + 1,
      estimatedRevenueUSD: updatedEst,
      totalEarnedUSD: updatedEst,
    };
    saveAdMobMetrics(updated);
    return updated;
  } catch {
    return DEFAULT_ADMOB_METRICS;
  }
}

export function trackRewardedAdCompletion() {
  try {
    const current = loadAdMobMetrics();
    const rewardedRpm = 0.012; // Mayor eCPM oficial de anuncios bonificados
    const updatedEst = Number(((current.estimatedRevenueUSD || 0) + rewardedRpm).toFixed(4));
    const updated = {
      ...current,
      impressions: (current.impressions || 0) + 1,
      estimatedRevenueUSD: updatedEst,
      totalEarnedUSD: updatedEst,
    };
    saveAdMobMetrics(updated);
    return updated;
  } catch {
    return DEFAULT_ADMOB_METRICS;
  }
}

let lastInterstitialShownAt = 0;
const MIN_INTERSTITIAL_GAP_MS = 60 * 1000; // Mínimo 60s entre intersticiales (100% política AdMob anti-spam)

/**
 * Muestra un Anuncio Intersticial Nativo real vía @capacitor-community/admob en Android APK
 * cuando el usuario llega a una pausa del feed (cada 6 videos), respetando cooldown mínimo de 60s.
 */
export async function tryShowNativeInterstitialAd() {
  if (!isNativePlatform()) {
    return { shown: false };
  }

  const now = Date.now();
  if (now - lastInterstitialShownAt < MIN_INTERSTITIAL_GAP_MS) {
    return { shown: false, reason: 'cooldown' };
  }

  try {
    await initializeAdMob();
    const config = loadAdMobConfig();
    if (config.isInterstitialEnabled === false) {
      return { shown: false, reason: 'disabled' };
    }
    const adId = config?.adUnits?.interstitialId || DEFAULT_ADMOB_CONFIG.adUnits.interstitialId;

    await AdMob.prepareInterstitial({
      adId,
      isTesting: Boolean(config.isTestMode),
    });

    await AdMob.showInterstitial();
    lastInterstitialShownAt = Date.now();
    trackAdImpression();
    return { shown: true };
  } catch (err) {
    console.warn('AdMob Interstitial nativo sin inventario temporal:', err);
    return { shown: false };
  }
}

/**
 * Ejecuta un Anuncio Bonificado Nativo (Rewarded Video) en Android APK vía @capacitor-community/admob.
 * Devuelve `{ nativeCompleted: true }` si AdMob nativo mostró y completó la recompensa,
 * o `{ nativeCompleted: false }` en Web (o sin fill temporal) para usar el reproductor patrocinado de 15s.
 */
export async function tryShowNativeRewardedAd() {
  if (!isNativePlatform()) {
    return { nativeCompleted: false };
  }

  try {
    await initializeAdMob();
    const config = loadAdMobConfig();
    const adId = config?.adUnits?.rewardedUploadId || DEFAULT_ADMOB_CONFIG.adUnits.rewardedUploadId;

    await AdMob.prepareRewardVideoAd({
      adId,
      isTesting: Boolean(config.isTestMode),
    });

    const rewardItem = await AdMob.showRewardVideoAd();
    if (rewardItem) {
      trackRewardedAdCompletion();
      return { nativeCompleted: true };
    }
    return { nativeCompleted: false };
  } catch (err) {
    console.warn('AdMob Rewarded nativo aún sin inventario, usando respaldo patrocinado:', err);
    return { nativeCompleted: false };
  }
}
