import { initializeApp, getApps } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCGzo8T2YwTrdfOGWEYk38cIva1nHazynE",
  authDomain: "gg-educore.firebaseapp.com",
  projectId: "gg-educore",
  storageBucket: "gg-educore.firebasestorage.app",
  messagingSenderId: "1030437142764",
  appId: "1:1030437142764:web:4034207db3d6ae843a65c9",
  measurementId: "G-556798KDYJ"
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
// Project gg-educore uses named Firestore database "default" (not "(default)")
export const db = getFirestore(app, "default");
