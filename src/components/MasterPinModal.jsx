import React, { useState, useEffect } from 'react';
import { Lock, X, Delete, KeyRound, Check, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase/config';

const DEFAULT_MASTER_PIN = '1986';
const PIN_STORAGE_KEY = 'spotplay_master_pin';
const MIN_PIN_LEN = 4;
const MAX_PIN_LEN = 8;

function encodePinForCloud(pin) {
  try {
    return btoa(`sp_master_${pin}`);
  } catch {
    return '';
  }
}

function decodePinFromCloud(encoded) {
  try {
    const raw = atob(encoded || '');
    if (raw.startsWith('sp_master_')) {
      const candidate = raw.slice('sp_master_'.length);
      if (/^\d{4,8}$/.test(candidate)) return candidate;
    }
  } catch {}
  return null;
}

export function getMasterPin() {
  try {
    const saved = localStorage.getItem(PIN_STORAGE_KEY);
    if (saved && /^\d{4,8}$/.test(saved)) {
      return saved;
    }
    return DEFAULT_MASTER_PIN;
  } catch {
    return DEFAULT_MASTER_PIN;
  }
}

export async function syncMasterPinFromCloud() {
  if (!isFirebaseConfigured || !db) return getMasterPin();
  try {
    const snap = await getDoc(doc(db, 'system', 'admin_security'));
    if (snap.exists()) {
      const data = snap.data();
      const decoded = decodePinFromCloud(data?.encodedPin);
      if (decoded) {
        try {
          localStorage.setItem(PIN_STORAGE_KEY, decoded);
        } catch {}
        return decoded;
      }
    }
  } catch {}
  return getMasterPin();
}

export function saveMasterPin(newPin) {
  if (!/^\d{4,8}$/.test(newPin)) return false;
  try {
    localStorage.setItem(PIN_STORAGE_KEY, newPin);
  } catch {
    return false;
  }
  if (isFirebaseConfigured && db) {
    setDoc(
      doc(db, 'system', 'admin_security'),
      {
        encodedPin: encodePinForCloud(newPin),
        pinLength: newPin.length,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    ).catch(() => {});
  }
  return true;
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
  const [savedPin, setSavedPin] = useState(getMasterPin);
  const [isError, setIsError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isChangeMode, setIsChangeMode] = useState(Boolean(initialChangeMode));
  const [newPinStep, setNewPinStep] = useState(1); // 1: actual, 2: nuevo (4-8 dígitos), 3: confirmar
  const [tempNewPin, setTempNewPin] = useState('');
  const [changeSuccessMsg, setChangeSuccessMsg] = useState('');
  const [showDigits, setShowDigits] = useState(false);

  // Reset y sincronización con la nube al abrir
  useEffect(() => {
    if (isOpen) {
      setPin('');
      setIsError(false);
      setErrorMessage('');
      setIsChangeMode(Boolean(initialChangeMode));
      setNewPinStep(1);
      setTempNewPin('');
      setChangeSuccessMsg('');
      setShowDigits(false);
      setSavedPin(getMasterPin());
      syncMasterPinFromCloud().then((cloudPin) => {
        if (cloudPin) setSavedPin(cloudPin);
      });
    }
  }, [isOpen, initialChangeMode]);

  const getTargetLength = () => {
    if (!isChangeMode) return savedPin.length;
    if (newPinStep === 1) return savedPin.length;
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

  const processPinVerification = (enteredPin) => {
    const activeSavedPin = getMasterPin();

    // Modo Normal de Acceso
    if (!isChangeMode) {
      if (enteredPin === activeSavedPin) {
        playAccessSound(true);
        if (navigator.vibrate) navigator.vibrate([40, 50, 40]);
        if (onSuccess) onSuccess();
      } else {
        triggerError('PIN incorrecto. Acceso denegado.');
      }
      return;
    }

    // Modo Cambio de PIN
    if (newPinStep === 1) {
      if (enteredPin === activeSavedPin) {
        setPin('');
        setErrorMessage('');
        setNewPinStep(2);
      } else {
        triggerError('El PIN actual no coincide.');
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
        setSavedPin(enteredPin);
        playAccessSound(true);
        if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
        setChangeSuccessMsg(`¡PIN maestro de ${enteredPin.length} dígitos guardado!`);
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
    const maxAllowed = getTargetLength();
    if (pin.length >= maxAllowed) return;
    const nextPin = pin + digit;
    setPin(nextPin);
    setIsError(false);
    setErrorMessage('');

    // Auto-verificar cuando la longitud exacta ya se conoce (acceso normal, paso 1 o paso 3)
    const shouldAutoSubmit =
      (!isChangeMode && nextPin.length === savedPin.length) ||
      (isChangeMode && newPinStep === 1 && nextPin.length === savedPin.length) ||
      (isChangeMode && newPinStep === 3 && nextPin.length === tempNewPin.length);

    if (shouldAutoSubmit) {
      setTimeout(() => {
        processPinVerification(nextPin);
      }, 140);
    }
  };

  const handleDelete = () => {
    setPin((prev) => prev.slice(0, -1));
    setIsError(false);
    setErrorMessage('');
  };

  // Manejo de teclado físico
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigitPress(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleDelete();
      } else if (e.key === 'Enter') {
        if (isChangeMode && newPinStep === 2 && pin.length >= MIN_PIN_LEN) {
          e.preventDefault();
          processPinVerification(pin);
        } else if (pin.length >= MIN_PIN_LEN) {
          e.preventDefault();
          processPinVerification(pin);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, pin, isChangeMode, newPinStep, tempNewPin, savedPin]);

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
        className={`w-full max-w-[340px] bg-[#14151b] border border-amber-500/45 rounded-3xl p-5 sm:p-6 shadow-[0_0_55px_rgba(245,158,11,0.25)] flex flex-col items-center relative overflow-hidden transition-all duration-200 ${
          isError ? 'animate-shake border-red-500/70' : ''
        }`}
      >
        {/* Glow de fondo */}
        <div className="absolute -top-12 -left-12 w-32 h-32 bg-amber-500/15 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-12 -right-12 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

        {/* Botón mostrar/ocultar dígitos (muy útil para PIN de 8 dígitos) */}
        <button
          type="button"
          onClick={() => setShowDigits((prev) => !prev)}
          className="absolute top-4 left-4 text-zinc-400 hover:text-amber-300 p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
          title={showDigits ? 'Ocultar dígitos' : 'Ver dígitos escritos'}
        >
          {showDigits ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>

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
        <div className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-amber-400/10 border border-amber-400/40 flex items-center justify-center text-amber-400 mb-2.5 shadow-[0_0_20px_rgba(245,158,11,0.2)]">
          {isChangeMode ? <KeyRound size={24} /> : <Lock size={24} />}
        </div>

        {/* Título & Subtítulo */}
        <h3 className="text-base font-black text-white text-center tracking-tight">
          {isChangeMode
            ? newPinStep === 1
              ? 'Verifica tu PIN Actual'
              : newPinStep === 2
              ? 'Nuevo PIN Maestro (4 a 8 dígitos)'
              : 'Confirma tu Nuevo PIN'
            : 'Acceso Maestro Spot Play'}
        </h3>

        <p className="text-[11px] text-zinc-400 text-center mt-1 mb-4 leading-snug">
          {isChangeMode
            ? newPinStep === 1
              ? `Escribe tu clave actual (${savedPin.length} dígitos) para autorizar el cambio`
              : newPinStep === 2
              ? 'Elige de 4 a 8 números (ej. 8 dígitos para máxima seguridad)'
              : `Repite exactamente los ${tempNewPin.length} dígitos para guardarlos`
            : `Área exclusiva del Dueño (${savedPin.length} dígitos)`}
        </p>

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

        {/* Botón de Confirmación explícito en Paso 2 (para elegir libremente 4, 6 u 8 dígitos) */}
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

        {/* Pie del Modal: Cambiar PIN o Cancelar Cambio */}
        <div className="w-full pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px]">
          <button
            type="button"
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
            className="text-zinc-400 hover:text-amber-400 transition-colors font-semibold cursor-pointer"
          >
            {isChangeMode
              ? initialChangeMode
                ? '✕ Cancelar cambio'
                : '← Volver a ingreso'
              : '🔑 Cambiar PIN Maestro'}
          </button>

          <span className="text-[10px] text-zinc-500 font-mono">
            {isChangeMode ? `Paso ${newPinStep} de 3` : '4–8 dígitos'}
          </span>
        </div>
      </div>
    </div>
  );
}
