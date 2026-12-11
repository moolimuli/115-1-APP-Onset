# 伊始 Onset

本階段使用 HTML、CSS 與原生 JavaScript。Firebase 專案與 Web App 已建立，Google 登入已啟用，Firestore Standard 資料庫與 UID 隔離規則已部署。Firebase AI Logic 已啟用 Gemini Developer API；前端已接上 Gemini 草案產生器。未採用的草案只留在瀏覽器記憶體，採用後才寫入 Firestore。

## Firebase 設定

- Firebase 專案顯示名稱：`Onset Project`
- Project ID：`onset-115-1-app-2026`
- Web App 暱稱：`Onset Web App`
- 目前為 Spark 方案；Google Analytics 未啟用。Gemini Developer API 透過 Firebase AI Logic provisioned。
- `src/lib/firebaseConfig.js` 保存 Firebase Web SDK 的公開用戶端設定；這些值本身不是授權機制。
- `src/services/firebaseAuth.js` 處理 Google 登入、登出及登入狀態。
- `src/services/firestoreProjectRepository.js` 讀寫 `users/{uid}/projects/{projectId}`，每次只讀取目前登入者的專題。
- `firestore.rules` 限制資料路徑只能由相同 UID 存取，並驗證文件欄位及內嵌階段／任務格式。
- Firestore Standard `(default)` 資料庫已建立於 `asia-east1`（Taiwan）；Firebase Console 顯示 Spark 方案。
- `firestore.rules` 已部署；仍需補做 Emulator 跨 UID 與錯誤資料驗收。
- `localhost` 與 `moolimuli.github.io` 已列為 Authentication 授權網域；Google provider 使用支援信箱 `hany0302@gmail.com`。

## 執行

在此資料夾啟動靜態伺服器：

```sh
python3 -m http.server 8000
```

開啟 http://localhost:8000，以 Google 帳號登入；專題資料會存放在使用者自己的 Firestore 路徑。

## 線上示範

GitHub Pages：https://moolimuli.github.io/115-1-APP-Onset/

## 模組

- `src/app.js`：頁面呈現、導覽及互動流程
- `src/services/mockAuth.js`、`src/services/mockProjectRepository.js`：保留的舊示範服務，目前不由 `src/app.js` 載入
- `src/services/aiPlanner.js`：呼叫 Gemini 產生 JSON 計畫，轉換為草案並套用排程驗證
- `src/services/mockPlanner.js`：共用計畫與排程規則驗證
- `src/lib/utils.js`：日期、完成度、狀態及 HTML 安全處理
- `src/lib/firebaseConfig.js`、`src/lib/firebase.js`：Firebase Web App 設定與 SDK 初始化

Firebase AI Logic 已強制 App Check。reCAPTCHA Enterprise API 已啟用，Onset Web App 已註冊 Fraud Defense provider；網站金鑰僅允許 `moolimuli.github.io` 網域，公開 site key 設於 `src/lib/firebaseConfig.js`。Cloud Billing 尚未啟用，未加入付費試用或升級方案。reCAPTCHA Enterprise 每月前 10,000 次 assessment 免費（依 Google Cloud 組織合併計算）；超量可能產生費用，因此維持 Cloud Billing 關閉。Gemini Developer API 使用 Firebase AI Logic 免費層，僅受免費額度與速率限制，不啟用付費方案。

localhost 使用 App Check debug provider；每次本機測試產生的 debug token 都必須暫時登記於 Firebase Console，驗收後刪除，且不得提交到版本庫。本機 Gemini 草案產生與排程驗證已通過；正式 GitHub Pages 驗收已於 2026-12-11 通過：以虛構資料產生 4 個階段、16 個子任務，符合每週安全額度並於 2027-01-05 緩衝期限前完成。草案未採用，因此未寫入 Firestore。
