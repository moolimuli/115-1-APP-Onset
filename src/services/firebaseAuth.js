import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import { firebaseApp } from "../lib/firebase.js";

export const auth = getAuth(firebaseApp);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export function watchAuthState(onChange, onError) {
  return onAuthStateChanged(auth, onChange, onError);
}

export async function signInWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export function signOutUser() {
  return signOut(auth);
}

export function authErrorMessage(error) {
  switch (error?.code) {
    case "auth/popup-closed-by-user":
      return "你已關閉 Google 登入視窗。需要登入時可再試一次。";
    case "auth/popup-blocked":
      return "瀏覽器封鎖了登入視窗，請允許此網站開啟彈出視窗後重試。";
    case "auth/unauthorized-domain":
      return "目前網站網域尚未加入 Firebase Authentication 授權網域。";
    case "auth/operation-not-allowed":
      return "Firebase 專案尚未啟用 Google 登入。";
    case "auth/network-request-failed":
      return "網路連線失敗，請檢查連線後重試。";
    default:
      return "Google 登入暫時無法完成，請稍後重試。";
  }
}
