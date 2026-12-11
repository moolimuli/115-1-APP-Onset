# 伊始 Onset 前端示範

本階段使用 HTML、CSS 與原生 JavaScript。Firebase 專案與 Web App 已建立，Google 登入已啟用，Firestore Standard 資料庫與 UID 隔離規則已部署。AI 計畫目前仍使用本機模擬服務。

## Firebase 設定

- Firebase 專案顯示名稱：`Onset Project`
- Project ID：`onset-115-1-app-2026`
- Web App 暱稱：`Onset Web App`
- 建立時使用 Spark 方案，Google Analytics 與 Gemini in Firebase Console 輔助功能未啟用。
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
- `src/services/mockPlanner.js`：以固定規則模擬 AI 拆解與排程，並驗證規格限制
- `src/lib/utils.js`：日期、完成度、狀態及 HTML 安全處理
- `src/lib/firebaseConfig.js`、`src/lib/firebase.js`：Firebase Web App 設定與 SDK 初始化

AI 計畫產生目前仍為本機模擬；Google 登入與 Firestore 專題保存已完成串接。
