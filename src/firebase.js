import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, getFirestore, serverTimestamp, setDoc } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId,
);

let firebaseApp;
let auth;
let db;

function getFirebaseServices() {
  if (!isFirebaseConfigured) {
    return null;
  }

  if (!firebaseApp) {
    firebaseApp = initializeApp(firebaseConfig);
    auth = getAuth(firebaseApp);
    db = getFirestore(firebaseApp);
  }

  return { auth, db };
}

export function subscribeToAuthState(callback) {
  const services = getFirebaseServices();

  if (!services) {
    callback(null);
    return () => {};
  }

  return onAuthStateChanged(services.auth, callback);
}

export async function registerUser({ email, name, password }) {
  const services = getFirebaseServices();

  if (!services) {
    return null;
  }

  const credential = await createUserWithEmailAndPassword(services.auth, email, password);

  if (name.trim()) {
    await updateProfile(credential.user, { displayName: name.trim() });
  }

  return credential.user;
}

export async function loginUser({ email, password }) {
  const services = getFirebaseServices();

  if (!services) {
    return null;
  }

  const credential = await signInWithEmailAndPassword(services.auth, email, password);

  return credential.user;
}

export async function logoutUser() {
  const services = getFirebaseServices();

  if (!services) {
    return;
  }

  await signOut(services.auth);
}

export async function loadCloudState(user) {
  const services = getFirebaseServices();

  if (!services || !user) {
    return null;
  }

  const stateSnapshot = await getDoc(doc(services.db, 'users', user.uid, 'appData', 'meinWald'));

  return stateSnapshot.exists() ? stateSnapshot.data().state || null : null;
}

export async function saveCloudState(state, user) {
  const services = getFirebaseServices();

  if (!services || !user) {
    return;
  }

  await setDoc(
    doc(services.db, 'users', user.uid, 'appData', 'meinWald'),
    {
      state,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}
