import React, { useState, useEffect } from 'react';
import { Lock, X, Delete, KeyRound, Check, AlertCircle, Eye, EyeOff, ShieldAlert } from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase/config';

const DEFAULT_MASTER_PIN = '1986';
const LEGACY_PIN_KEY = 'spotplay_master_pin';
const PIN_HASH_KEY = 'spotplay_master_pin_sha256';
const PIN_LEN_KEY = 'spotplay_master_pin_len';
const PIN_LOCKOUT_KEY = 'spotplay_master_pin_lock_v1';
const PIN_SALT = 'spotplay_vault_v2::';

const MIN_PIN_LEN = 4;
const MAX_PIN_LEN = 8;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutos

// SHA-256 estándar (FIPS 180-4) síncrono e independiente de entorno HTTP/HTTPS/APK
function sha256Hex(ascii) {
  const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words = [];
  const asciiBitLength = ascii.length * 8;

  let hash = sha256Hex._h || [];
  const k = sha256Hex._k || [];
  let primeCounter = k.length;

  const isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = candidate;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  sha256Hex._h = hash.slice(0, 8);
  sha256Hex._k = k;
  hash = sha256Hex._h.slice(0);

  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];

      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash = [(temp1 + temp2) | 0].concat(hash);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export function hashMasterPin(pin) {
  return sha256Hex(`${PIN_SALT}${String(pin).trim()}`);
}

const DEFAULT_PIN_HASH = hashMasterPin(DEFAULT_MASTER_PIN);

function migrateLegacyPlaintextIfPresent() {
  try {
    const legacy = localStorage.getItem(LEGACY_PIN_KEY);
    if (legacy && /^\d{4,8}$/.test(legacy)) {
      const computedHash = hashMasterPin(legacy);
      localStorage.setItem(PIN_HASH_KEY, computedHash);
      localStorage.setItem(PIN_LEN_KEY, String(legacy.length));
      localStorage.removeItem(LEGACY_PIN_KEY);
      return { pinHash: computedHash, pinLength: legacy.length };
    }
  } catch {}
  return null;
}

function getStoredPinRecord() {
  const migrated = migrateLegacyPlaintextIfPresent();
  if (migrated) return migrated;

  try {
    const savedHash = localStorage.getItem(PIN_HASH_KEY);
    const savedLen = Number(localStorage.getItem(PIN_LEN_KEY));
    if (savedHash && /^[a-f0-9]{64}$/i.test(savedHash) && savedLen >= MIN_PIN_LEN && savedLen <= MAX_PIN_LEN) {
      return { pinHash: savedHash.toLowerCase(), pinLength: savedLen };
    }
  } catch {}

  return { pinHash: DEFAULT_PIN_HASH, pinLength: DEFAULT_MASTER_PIN.length };
}

export function getMasterPinLength() {
  return getStoredPinRecord().pinLength;
}

// Mantiene compatibilidad para lecturas de longitud sin exponer jamás los dígitos reales
export function getMasterPin() {
  return '•'.repeat(getMasterPinLength());
}

export function verifyMasterPin(candidatePin) {
  if (!/^\d{4,8}$/.test(candidatePin || '')) return false;
  const { pinHash } = getStoredPinRecord();
  return hashMasterPin(candidatePin) === pinHash;
}

function decodeLegacyCloudPin(encoded) {
  try {
    const raw = atob(encoded || '');
    if (raw.startsWith('sp_master_')) {
      const candidate = raw.slice('sp_master_'.length);
      if (/^\d{4,8}$/.test(candidate)) return candidate;
    }
  } catch {}
  return null;
}

export async function syncMasterPinFromCloud() {
  migrateLegacyPlaintextIfPresent();
  if (!isFirebaseConfigured || !db) return getMasterPinLength();
  try {
    const ref = doc(db, 'system', 'admin_security');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      if (data?.pinHash && /^[a-f0-9]{64}$/i.test(data.pinHash)) {
        const len = Number(data.pinLength) >= MIN_PIN_LEN && Number(data.pinLength) <= MAX_PIN_LEN ? Number(data.pinLength) : 4;
        try {
          localStorage.setItem(PIN_HASH_KEY, data.pinHash.toLowerCase());
          localStorage.setItem(PIN_LEN_KEY, String(len));
          localStorage.removeItem(LEGACY_PIN_KEY);
        } catch {}
        return len;
      }
      // Migrar automáticamente si en la nube había formato anterior y borrarlo
      if (data?.encodedPin) {
        const legacyPin = decodeLegacyCloudPin(data.encodedPin);
        if (legacyPin) {
          const newHash = hashMasterPin(legacyPin);
          try {
            localStorage.setItem(PIN_HASH_KEY, newHash);
            localStorage.setItem(PIN_LEN_KEY, String(legacyPin.length));
            localStorage.removeItem(LEGACY_PIN_KEY);
          } catch {}
          setDoc(ref, {
            pinHash: newHash,
            pinLength: legacyPin.length,
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
          return legacyPin.length;
        }
      }
    }
  } catch {}
  return getMasterPinLength();
}

export function saveMasterPin(newPin) {
  if (!/^\d{4,8}$/.test(newPin)) return false;
  const newHash = hashMasterPin(newPin);
  try {
    localStorage.setItem(PIN_HASH_KEY, newHash);
    localStorage.setItem(PIN_LEN_KEY, String(newPin.length));
    localStorage.removeItem(LEGACY_PIN_KEY);
  } catch {
    return false;
  }
  if (isFirebaseConfigured && db) {
    setDoc(doc(db, 'system', 'admin_security'), {
      pinHash: newHash,
      pinLength: newPin.length,
      updatedAt: new Date().toISOString(),
    }).catch(() => {});
  }
  return true;
}

function loadLockoutState() {
  try {
    const raw = JSON.parse(localStorage.getItem(PIN_LOCKOUT_KEY) || '{}');
    const failedCount = Number(raw.failedCount) || 0;
    const lockUntil = Number(raw.lockUntil) || 0;
    if (lockUntil > 0 && Date.now() >= lockUntil) {
      localStorage.removeItem(PIN_LOCKOUT_KEY);
      return { failedCount: 0, lockUntil: 0 };
    }
    return { failedCount, lockUntil };
  } catch {
    return { failedCount: 0, lockUntil: 0 };
  }
}

function saveLockoutState(failedCount, lockUntil) {
  try {
    if (failedCount <= 0 && lockUntil <= 0) {
      localStorage.removeItem(PIN_LOCKOUT_KEY);
    } else {
      localStorage.setItem(PIN_LOCKOUT_KEY, JSON.stringify({ failedCount, lockUntil }));
    }
  } catch {}
}

function formatCountdown(msRemaining) {
  const totalSec = Math.max(0, Math.ceil(msRemaining / 1000));
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

// Sonido nativo de desbloqueo o error sin archivos externos
function playAccessSound(isSuccess = true) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (isSuccess) {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.frequency.setValueAtTime(140, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    }
  } catch {}
}

export default function MasterPinModal({
  isOpen,
  onClose,
  onSuccess,
  onPinUpdated,
  initialChangeMode = false,
}) {
  const [pin, setPin] = useState('');
  const [savedPinLen, setSavedPinLen] = useState(getMasterPinLength);
  const [isError, setIsError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isChangeMode, setIsChangeMode] = useState(Boolean(initialChangeMode));
  const [newPinStep, setNewPinStep] = useState(1); // 1: actual, 2: nuevo (4-8 dígitos), 3: confirmar
  const [tempNewPin, setTempNewPin] = useState('');
  const [changeSuccessMsg, setChangeSuccessMsg] = useState('');
  const [showDigits, setShowDigits] = useState(false);
  const [lockUntil, setLockUntil] = useState(() => loadLockoutState().lockUntil);
  const [nowTs, setNowTs] = useState(() => Date.now());

  const isLockedOut = lockUntil > nowTs;
  const remainingLockMs = Math.max(0, lockUntil - nowTs);

  // Temporizador en vivo mientras dure un bloqueo de seguridad
  useEffect(() => {
    if (!isOpen || lockUntil <= Date.now()) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNowTs(current);
      if (current >= lockUntil) {
        saveLockoutState(0, 0);
        setLockUntil(0);
        setErrorMessage('');
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, lockUntil]);

  // Reset y sincronización con la nube al abrir
  useEffect(() => {
    if (isOpen) {
      const lockState = loadLockoutState();
      setLockUntil(lockState.lockUntil);
      setNowTs(Date.now());
      setPin('');
      setIsError(false);
      setErrorMessage('');
      setIsChangeMode(Boolean(initialChangeMode));
      setNewPinStep(1);
      setTempNewPin('');
      setChangeSuccessMsg('');
      setShowDigits(false);
      setSavedPinLen(getMasterPinLength());
      syncMasterPinFromCloud().then((cloudLen) => {
        if (cloudLen) setSavedPinLen(cloudLen);
      });
    }
  }, [isOpen, initialChangeMode]);

  const getTargetLength = () => {
    if (!isChangeMode) return savedPinLen;
    if (newPinStep === 1) return savedPinLen;
    if (newPinStep === 2) return MAX_PIN_LEN;
    return tempNewPin.length || MAX_PIN_LEN;
  };

  const triggerError = (msg) => {
    playAccessSound(false);
    if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
    setIsError(true);
    setErrorMessage(msg);
    setTimeout(() => {
      setPin('');
      setIsError(false);
    }, 750);
  };

  const registerFailedAuthAttempt = (customPrefix = 'PIN incorrecto.') => {
    const prev = loadLockoutState();
    const nextCount = prev.failedCount + 1;
    if (nextCount >= MAX_FAILED_ATTEMPTS) {
      const until = Date.now() + LOCKOUT_DURATION_MS;
      saveLockoutState(nextCount, until);
      setLockUntil(until);
      setNowTs(Date.now());
      triggerError('Demasiados intentos fallidos. Bóveda bloqueada por 5 minutos.');
    } else {
      saveLockoutState(nextCount, 0);
      const left = MAX_FAILED_ATTEMPTS - nextCount;
      triggerError(`${customPrefix} Te ${left === 1 ? 'queda 1 intento' : `quedan ${left} intentos`}.`);
    }
  };

  const clearFailedAttempts = () => {
    saveLockoutState(0, 0);
    setLockUntil(0);
  };

  const processPinVerification = (enteredPin) => {
    if (lockUntil > Date.now()) return;

    // Modo Normal de Acceso
    if (!isChangeMode) {
      if (verifyMasterPin(enteredPin)) {
        clearFailedAttempts();
        playAccessSound(true);
        if (navigator.vibrate) navigator.vibrate([40, 50, 40]);
        if (onSuccess) onSuccess();
      } else {
        registerFailedAuthAttempt('PIN incorrecto.');
      }
      return;
    }

    // Modo Cambio de PIN
    if (newPinStep === 1) {
      if (verifyMasterPin(enteredPin)) {
        clearFailedAttempts();
        setPin('');
        setErrorMessage('');
        setNewPinStep(2);
      } else {
        registerFailedAuthAttempt('El PIN actual no coincide.');
      }
    } else if (newPinStep === 2) {
      if (enteredPin.length < MIN_PIN_LEN || enteredPin.length > MAX_PIN_LEN) {
        triggerError('El nuevo PIN debe tener entre 4 y 8 dígitos.');
        return;
      }
      setTempNewPin(enteredPin);
      setPin('');
      setErrorMessage('');
      setNewPinStep(3);
    } else if (newPinStep === 3) {
      if (enteredPin === tempNewPin) {
        saveMasterPin(enteredPin);
        clearFailedAttempts();
        setSavedPinLen(enteredPin.length);
        playAccessSound(true);
        if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
        setChangeSuccessMsg(`¡PIN cifrado SHA-256 de ${enteredPin.length} dígitos activado!`);
        if (onPinUpdated) onPinUpdated(enteredPin.length);
        setTimeout(() => {
          setIsChangeMode(false);
          setNewPinStep(1);
          setPin('');
          setChangeSuccessMsg('');
          if (initialChangeMode) {
            onClose();
          } else if (onSuccess) {
            onSuccess();
          }
        }, 1200);
      } else {
        triggerError('Los nuevos PIN no coinciden. Escríbelo de nuevo.');
        setPin('');
        setNewPinStep(2);
      }
    }
  };

  const handleDigitPress = (digit) => {
    if (isLockedOut) return;
    const maxAllowed = getTargetLength();
    if (pin.length >= maxAllowed) return;
    const nextPin = pin + digit;
    setPin(nextPin);
    setIsError(false);
    setErrorMessage('');

    const shouldAutoSubmit =
      (!isChangeMode && nextPin.length === savedPinLen) ||
      (isChangeMode && newPinStep === 1 && nextPin.length === savedPinLen) ||
      (isChangeMode && newPinStep === 3 && nextPin.length === tempNewPin.length);

    if (shouldAutoSubmit) {
      setTimeout(() => {
        processPinVerification(nextPin);
      }, 140);
    }
  };

  const handleDelete = () => {
    if (isLockedOut) return;
    setPin((prev) => prev.slice(0, -1));
    setIsError(false);
    setErrorMessage('');
  };

  // Manejo de teclado físico
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (isLockedOut) return;
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigitPress(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleDelete();
      } else if (e.key === 'Enter' && pin.length >= MIN_PIN_LEN) {
        e.preventDefault();
        processPinVerification(pin);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, pin, isChangeMode, newPinStep, tempNewPin, savedPinLen, isLockedOut]);

  if (!isOpen) return null;

  const slotCount = getTargetLength();
  const slots = Array.from({ length: slotCount }, (_, idx) => idx);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[220] bg-black/85 backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-200 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[340px] bg-[#14151b] border rounded-3xl p-5 sm:p-6 shadow-[0_0_55px_rgba(245,158,11,0.25)] flex flex-col items-center relative overflow-hidden transition-all duration-200 ${
          isLockedOut
            ? 'border-red-500/60'
            : isError
            ? 'animate-shake border-red-500/70'
            : 'border-amber-500/45'
        }`}
      >
        {/* Glow de fondo */}
        <div className="absolute -top-12 -left-12 w-32 h-32 bg-amber-500/15 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-12 -right-12 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

        {/* Botón mostrar/ocultar dígitos */}
        {!isLockedOut && (
          <button
            type="button"
            onClick={() => setShowDigits((prev) => !prev)}
            className="absolute top-4 left-4 text-zinc-400 hover:text-amber-300 p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
            title={showDigits ? 'Ocultar dígitos' : 'Ver dígitos escritos'}
          >
            {showDigits ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}

        {/* Botón cerrar */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
          title="Cerrar"
        >
          <X size={18} />
        </button>

        {/* Ícono Seguridad Maestro */}
        <div
          className={`w-13 h-13 rounded-2xl border flex items-center justify-center mb-2.5 shadow-lg ${
            isLockedOut
              ? 'bg-red-500/20 border-red-500/50 text-red-400'
              : 'bg-gradient-to-tr from-amber-500/20 to-amber-400/10 border-amber-400/40 text-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.2)]'
          }`}
        >
          {isLockedOut ? <ShieldAlert size={24} /> : isChangeMode ? <KeyRound size={24} /> : <Lock size={24} />}
        </div>

        {/* Título & Subtítulo */}
        <h3 className="text-base font-black text-white text-center tracking-tight">
          {isLockedOut
            ? 'Bóveda Temporalmente Bloqueada'
            : isChangeMode
            ? newPinStep === 1
              ? 'Verifica tu PIN Actual'
              : newPinStep === 2
              ? 'Nuevo PIN Maestro (4 a 8 dígitos)'
              : 'Confirma tu Nuevo PIN'
            : 'Acceso Maestro Spot Play'}
        </h3>

        <p className="text-[11px] text-zinc-400 text-center mt-1 mb-4 leading-snug">
          {isLockedOut
            ? 'Protección anti-intrusos activada tras 5 intentos fallidos.'
            : isChangeMode
            ? newPinStep === 1
              ? `Escribe tu clave actual (${savedPinLen} dígitos) para autorizar el cambio`
              : newPinStep === 2
              ? 'Elige de 4 a 8 números (cifrado irreversible SHA-256)'
              : `Repite exactamente los ${tempNewPin.length} dígitos para guardarlos`
            : `Área exclusiva del Dueño · Escudo SHA-256 (${savedPinLen} dígitos)`}
        </p>

        {isLockedOut ? (
          <div className="w-full p-4 rounded-2xl bg-red-950/40 border border-red-500/40 text-center space-y-1.5 mb-3">
            <p className="text-[11px] text-red-300 font-bold">Podrás volver a intentarlo en:</p>
            <p className="text-2xl font-black font-mono text-white tracking-widest">
              {formatCountdown(remainingLockMs)}
            </p>
          </div>
        ) : (
          <>
            {/* Indicadores Dinámicos de 4 a 8 Dígitos */}
            <div className="flex items-center justify-center gap-2 mb-4 min-h-[34px] flex-wrap">
              {slots.map((index) => {
                const isFilled = pin.length > index;
                const digitChar = pin[index] || '';
                const isOptionalSlot = isChangeMode && newPinStep === 2 && index >= MIN_PIN_LEN;

                if (showDigits) {
                  return (
                    <div
                      key={index}
                      className={`w-7 h-8 rounded-lg text-xs font-black flex items-center justify-center transition-all duration-150 ${
                        isFilled
                          ? 'bg-amber-400/20 border border-amber-400 text-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.35)]'
                          : isError
                          ? 'border border-red-500 bg-red-500/15 text-red-300'
                          : isOptionalSlot
                          ? 'border border-dashed border-zinc-700 bg-zinc-900/40 text-zinc-600'
                          : 'border border-zinc-600 bg-zinc-800/60 text-zinc-500'
                      }`}
                    >
                      {isFilled ? digitChar : '•'}
                    </div>
                  );
                }

                return (
                  <div
                    key={index}
                    className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                      isFilled
                        ? 'bg-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.8)] scale-110'
                        : isError
                        ? 'border-2 border-red-500 bg-red-500/20'
                        : isOptionalSlot
                        ? 'border border-dashed border-zinc-600 bg-zinc-900/40'
                        : 'border-2 border-zinc-600 bg-zinc-800/60'
                    }`}
                  />
                );
              })}
            </div>

            {/* Botón de Confirmación explícito en Paso 2 */}
            {isChangeMode && newPinStep === 2 && pin.length >= MIN_PIN_LEN && (
              <button
                type="button"
                onClick={() => processPinVerification(pin)}
                className="w-full max-w-[260px] mb-3 py-2 px-3 rounded-xl bg-gradient-to-r from-amber-400 to-[#ffa000] text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-[0_0_15px_rgba(255,184,0,0.4)] active:scale-95 transition-all cursor-pointer"
              >
                <Check size={14} className="stroke-[3]" />
                <span>Usar este PIN de {pin.length} dígitos</span>
              </button>
            )}

            {/* Mensaje de error o éxito */}
            {errorMessage && (
              <div className="flex items-center gap-1.5 text-red-400 text-[11px] font-semibold mb-3 text-center animate-in fade-in">
                <AlertCircle size={13} className="shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {changeSuccessMsg && (
              <div className="flex items-center gap-1.5 text-emerald-400 text-[11px] font-bold mb-3 text-center animate-in fade-in">
                <Check size={14} className="shrink-0" />
                <span>{changeSuccessMsg}</span>
              </div>
            )}

            {/* Teclado Numérico Táctil */}
            <div className="grid grid-cols-3 gap-2.5 w-full max-w-[260px] mb-3.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleDigitPress(digit)}
                  className="h-11 rounded-2xl bg-white/5 hover:bg-white/10 active:bg-amber-400/20 active:text-amber-400 active:scale-95 border border-white/5 text-lg font-bold text-white transition-all flex items-center justify-center shadow-sm cursor-pointer"
                >
                  {digit}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setPin('')}
                className="h-11 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-95 border border-white/5 text-[10.5px] font-bold text-zinc-400 hover:text-white transition-all flex items-center justify-center cursor-pointer uppercase"
              >
                Limpiar
              </button>

              <button
                type="button"
                onClick={() => handleDigitPress('0')}
                className="h-11 rounded-2xl bg-white/5 hover:bg-white/10 active:bg-amber-400/20 active:text-amber-400 active:scale-95 border border-white/5 text-lg font-bold text-white transition-all flex items-center justify-center shadow-sm cursor-pointer"
              >
                0
              </button>

              <button
                type="button"
                onClick={handleDelete}
                className="h-11 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-95 border border-white/5 text-zinc-400 hover:text-amber-400 transition-all flex items-center justify-center cursor-pointer"
                title="Borrar dígito"
              >
                <Delete size={19} />
              </button>
            </div>
          </>
        )}

        {/* Pie del Modal */}
        <div className="w-full pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px]">
          <button
            type="button"
            disabled={isLockedOut}
            onClick={() => {
              if (initialChangeMode) {
                onClose();
                return;
              }
              setIsChangeMode((prev) => !prev);
              setNewPinStep(1);
              setPin('');
              setErrorMessage('');
            }}
            className="text-zinc-400 hover:text-amber-400 disabled:opacity-40 transition-colors font-semibold cursor-pointer"
          >
            {isChangeMode
              ? initialChangeMode
                ? '✕ Cancelar cambio'
                : '← Volver a ingreso'
              : '🔑 Cambiar PIN Maestro'}
          </button>

          <span className="text-[10px] text-zinc-500 font-mono">
            {isChangeMode ? `Paso ${newPinStep} de 3` : 'SHA-256 · 5 máx'}
          </span>
        </div>
      </div>
    </div>
  );
}
