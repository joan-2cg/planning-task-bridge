import { initializeApp, getApps } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBBsk7i6OBsOV_X4SDEU11IHV5FNBQ6hxI",
  authDomain: "gjd-monitor-v2-0.firebaseapp.com",
  projectId: "gjd-monitor-v2-0",
  storageBucket: "gjd-monitor-v2-0.firebasestorage.app",
  messagingSenderId: "1086874723398",
  appId: "1:1086874723398:web:e1f9c9664b86e2eb10d647",
  measurementId: "G-T18DC7BJC1",
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

export const db = getFirestore(app);
export default app;
