import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app-check.js";
import { appCheckSiteKey, firebaseConfig } from "./firebaseConfig.js";

export const firebaseApp = initializeApp(firebaseConfig);
const isLocalhost = ["localhost", "127.0.0.1"].includes(globalThis.location?.hostname);

if (isLocalhost && typeof self !== "undefined") {
  // App Check replaces this with a generated debug token in the browser console.
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

export const firebaseAppCheckInitialized = isLocalhost || Boolean(appCheckSiteKey);
export const firebaseAppCheck = firebaseAppCheckInitialized
  ? initializeAppCheck(firebaseApp, {
      provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey || "localhost-debug"),
      isTokenAutoRefreshEnabled: true,
    })
  : null;
