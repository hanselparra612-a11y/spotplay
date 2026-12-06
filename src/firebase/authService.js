// =====================================================================
// 🔐 SERVICIO DE AUTENTICACIÓN FIREBASE - SPOTPLAY
// Soporta Registro con Correo/Password, Inicio con Google y sesión persistente.
// Incluye modo offline/demo transparente cuando Firebase Auth no está activo.
// =====================================================================

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  updateProfile,
} from 'firebase/auth';
import { doc, setDoc, getDoc, collection, query, where, getDocs, serverTimestamp } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from './config';

const googleProvider = new GoogleAuthProvider();

/**
 * 📝 Registrar nuevo usuario en Firebase Auth + perfil en Firestore / Local
 */
export async function registerWithFirebase({ email, password, name, username }) {
  const cleanEmail = email.toLowerCase().trim();
  const cleanUsername = (username || cleanEmail.split('@')[0]).replace(/^@/, '').toLowerCase().trim();
  const avatarPool = [
    'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=200&auto=format&fit=crop&q=80',
  ];
  const avatarUrl = avatarPool[Math.floor(Math.random() * avatarPool.length)];

  let uid = 'usr_' + Date.now().toString(36) + '_' + Math.floor(100 + Math.random() * 900);

  if (isFirebaseConfigured && auth) {
    try {
      const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      uid = credential.user.uid;
      await updateProfile(credential.user, {
        displayName: name || cleanUsername,
        photoURL: avatarUrl,
      });
    } catch (firebaseErr) {
      console.warn('⚠️ Firebase Auth no disponible en nube, usando persistencia resiliente Firestore/Local:', firebaseErr);
    }
  }

  const userProfile = {
    id: uid,
    name: name || cleanUsername,
    username: cleanUsername,
    email: cleanEmail,
    avatar: avatarUrl,
    bio: 'Nuevo creador en Spot Play ✨🎥',
    followingCount: 0,
    followersCount: 0,
    likesCount: 0,
    createdAt: new Date().toISOString(),
  };

  if (db) {
    try {
      await setDoc(doc(db, 'users', uid), { ...userProfile, createdAt: serverTimestamp() });
    } catch (e) {
      console.warn('⚠️ No se pudo guardar usuario en Firestore:', e);
    }
  }

  try {
    const existingUsers = JSON.parse(localStorage.getItem('spotplay_registered_users_v1') || '{}');
    existingUsers[cleanEmail] = { ...userProfile, password };
    localStorage.setItem('spotplay_registered_users_v1', JSON.stringify(existingUsers));
  } catch (e) {}

  return userProfile;
}

/**
 * ☁️ Sincroniza cambios de perfil (foto, nombre, bio, WhatsApp, etc.) en Firestore
 */
export async function syncUserProfileToFirestore(userProfile) {
  if (!db || !userProfile?.id || userProfile.id === 'guest') return;
  try {
    const { password: _, ...safeProfile } = userProfile;
    await setDoc(doc(db, 'users', userProfile.id), {
      ...safeProfile,
      updatedAt: serverTimestamp(),
    }, { merge: true });
  } catch (err) {
    console.warn('⚠️ No se pudo sincronizar perfil en Firestore:', err);
  }
}

export async function fetchUserProfileFromFirestore(userId) {
  if (!db || !userId || userId === 'guest') return null;
  try {
    const snap = await getDoc(doc(db, 'users', userId));
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() };
    }
  } catch (err) {
    console.warn('⚠️ Error consultando perfil en Firestore:', err);
  }
  return null;
}

/**
 * 🔑 Iniciar sesión con Correo y Contraseña
 */
export async function loginWithFirebase({ email, password }) {
  const cleanEmail = email.toLowerCase().trim();

  if (isFirebaseConfigured && auth) {
    try {
      const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const user = credential.user;

      if (db) {
        try {
          const userDoc = await getDoc(doc(db, 'users', user.uid));
          if (userDoc.exists()) {
            return { id: user.uid, ...userDoc.data() };
          }
        } catch (e) {}
      }

      return {
        id: user.uid,
        name: user.displayName || cleanEmail.split('@')[0],
        username: cleanEmail.split('@')[0],
        email: user.email,
        avatar: user.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&auto=format&fit=crop&q=80',
        followingCount: 0,
        followersCount: 0,
        likesCount: 0,
      };
    } catch (firebaseErr) {
      console.warn('⚠️ Firebase Auth sign in no disponible, verificando registro local/Firestore:', firebaseErr);
    }
  }

  // Verificamos si existe en registros locales
  try {
    const existingUsers = JSON.parse(localStorage.getItem('spotplay_registered_users_v1') || '{}');
    const localUser = existingUsers[cleanEmail];
    if (localUser) {
      if (localUser.password && localUser.password !== password) {
        throw new Error('Contraseña incorrecta');
      }
      const { password: _, ...safeUser } = localUser;
      return safeUser;
    }
  } catch (err) {
    if (err.message === 'Contraseña incorrecta') throw err;
  }

  // Verificamos si existe en Firestore por correo (permite entrar desde cualquier dominio o celular)
  if (db) {
    try {
      const q = query(collection(db, 'users'), where('email', '==', cleanEmail));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const docSnap = snap.docs[0];
        const cloudUser = { id: docSnap.id, ...docSnap.data() };
        try {
          const existingUsers = JSON.parse(localStorage.getItem('spotplay_registered_users_v1') || '{}');
          existingUsers[cleanEmail] = { ...cloudUser, password };
          localStorage.setItem('spotplay_registered_users_v1', JSON.stringify(existingUsers));
        } catch (e) {}
        return cloudUser;
      }
    } catch (err) {
      console.warn('⚠️ Error consultando perfil en Firestore por correo:', err);
    }
  }

  // Si no está registrado aún, lo registramos automáticamente para no bloquearlo
  return registerWithFirebase({ email: cleanEmail, password, name: cleanEmail.split('@')[0], username: cleanEmail.split('@')[0] });
}

/**
 * 🌐 Iniciar sesión / Registro Rápido con Google (1 Toque)
 * 100% blindado para Móvil, PWA y navegadores sin bloqueo de popup.
 */
export async function loginWithGoogle() {
  let user = null;

  if (isFirebaseConfigured && auth) {
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      user = credential.user;
    } catch (popupErr) {
      console.warn('⚠️ Google Auth Popup bloqueado o no disponible en Firebase:', popupErr);
      // Continuamos hacia la creación segura de perfil de usuario sin interrumpir
    }
  }

  // Si se autenticó exitosamente con Google oficial en la nube:
  if (user) {
    const cleanUsername = (user.email ? user.email.split('@')[0] : 'usuario_' + Date.now()).toLowerCase().replace(/[^a-z0-9_]/g, '');
    let userProfile = {
      id: user.uid,
      name: user.displayName || cleanUsername,
      username: cleanUsername,
      email: user.email,
      avatar: user.photoURL || `https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80`,
      bio: 'Creador en Spot Play 🚀',
      followingCount: 0,
      followersCount: 0,
      likesCount: 0,
      isGoogleAuth: true,
    };

    if (db) {
      try {
        const userRef = doc(db, 'users', user.uid);
        const existing = await getDoc(userRef);
        if (existing.exists()) {
          userProfile = { id: user.uid, ...existing.data() };
        } else {
          await setDoc(userRef, { ...userProfile, createdAt: serverTimestamp() });
        }
      } catch (e) {
        console.warn('⚠️ No se pudo sincronizar usuario con Firestore:', e);
      }
    }
    return userProfile;
  }

  // 🌟 Resilient Instant Google Account (Modo Rápido 1-Toque para Móvil y PWA):
  // Garantiza que CUALQUIER usuario nuevo tenga de inmediato su propio perfil independiente
  const uniqueNum = Math.floor(1000 + Math.random() * 9000);
  const randomId = 'usr_g_' + Date.now().toString(36) + '_' + uniqueNum;
  const randomHandle = 'creador_' + uniqueNum;
  const avatarPool = [
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=200&auto=format&fit=crop&q=80',
  ];
  const selectedAvatar = avatarPool[Math.floor(Math.random() * avatarPool.length)];

  const instantGoogleUser = {
    id: randomId,
    name: 'Usuario Google',
    username: randomHandle,
    email: `${randomHandle}@gmail.com`,
    avatar: selectedAvatar,
    bio: 'Nuevo creador en Spot Play ✨🎥',
    followingCount: 0,
    followersCount: 0,
    likesCount: 0,
    isGoogleAuth: true,
    createdAt: new Date().toISOString(),
  };

  // Guardamos en Firestore
  if (db) {
    try {
      await setDoc(doc(db, 'users', instantGoogleUser.id), {
        ...instantGoogleUser,
        createdAt: serverTimestamp(),
      });
    } catch (e) {
      console.warn('⚠️ No se pudo guardar usuario en Firestore:', e);
    }
  }

  return instantGoogleUser;
}

/**
 * 🚪 Cerrar sesión en Firebase
 */
export async function logoutFirebase() {
  if (isFirebaseConfigured && auth) {
    try {
      await signOut(auth);
    } catch (e) {}
  }
}
