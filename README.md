# 伊始 Onset

伊始 Onset 是給大學生用的課程專題規劃網站。輸入專題的最終 deadline、要交的成品、評分標準與每週可投入時數，AI 會把專題拆成階段與子任務並排好每個階段的 deadline；使用者檢查、修改後採用，之後在網站上追蹤進度。

線上示範：https://moolimuli.github.io/115-1-APP-Onset/

## 主要功能

- **AI 拆解專題**：Gemini 依輸入產生 3–6 個階段、每階段 2–5 個子任務的計畫草案，並套用排程規則（任務落在階段內、預留緩衝、每週時數上限、成品權重合計 100%）。
- **檢查與修改後採用**：草案可修改任務、階段與成品權重；違反排程規則時會說明原因並停用「採用此計畫」。未採用的草案只留在瀏覽器記憶體，採用後才寫入 Firestore。
- **首頁「今天先做這件」**：顯示最該先做的一項任務，可直接勾選完成；另列本週待辦、可以重新排一下的任務與即將到來的階段 deadline。
- **進度追蹤**：依估時加權計算完成度，專題卡以分階段進度格顯示；勾選完成時提示目前階段還差幾項；全部完成後自動移到「已完成」。
- **一鍵重新排程**：把超過原定日期的任務平均排進接下來 7 天，必要時延長所屬階段期限，儲存前列出排程警告讓使用者確認。
- **儲存前檢查**：與 `firestore.rules` 相同的日期條件（任務在階段範圍內、階段不晚於最終 deadline）在送出前檢查，不符合時說明是哪一項與允許範圍。
- **AI 備援**：主模型失敗（429／額度、忙碌、格式錯誤）時自動改用備用模型；等待超過 45 秒先顯示備案，但原請求在背景繼續，成功時可使用該草案；也可改用輕量模型重試或內建範本產生草案。

## 執行

在此資料夾啟動靜態伺服器：

```sh
python3 -m http.server 8000
```

開啟 http://localhost:8000，以 Google 帳號登入；專題資料會存放在使用者自己的 Firestore 路徑。本機使用 AI 功能前，需先登記 App Check debug token（見下方「App Check 與用量」）。

## Firebase 設定

- Firebase 專案顯示名稱：`Onset Project`
- Project ID：`onset-115-1-app-2026`
- Web App 暱稱：`Onset Web App`
- 目前為 Spark 方案；Google Analytics 未啟用。Gemini Developer API 透過 Firebase AI Logic provisioned。
- `src/lib/firebaseConfig.js` 保存 Firebase Web SDK 的公開用戶端設定；這些值本身不是授權機制。
- Firestore Standard `(default)` 資料庫建立於 `asia-east1`（Taiwan）。
- 資料以子集合保存：`users/{uid}/projects/{projectId}`（專題資訊）、`…/stages/{stageId}`（階段）、`…/stages/{stageId}/tasks/{taskId}`（子任務）。
- `firestore.rules` 限制只有相同 UID 能讀寫，並驗證欄位格式、成品權重合計 100%、階段日期順序與最終 deadline、任務日期落在所屬階段內。規則已部署，Emulator 同 UID／跨 UID 與異常欄位測試已通過（見 `testing/AI技術檢核表.csv` T003）；修改規則或資料結構後需重跑 Emulator 測試並重新部署。
- `localhost` 與 `moolimuli.github.io` 已列為 Authentication 授權網域；Google provider 已設定專案支援信箱（不寫在公開文件中）。

## 模組

- `src/app.js`：頁面呈現、導覽、互動流程、儲存前日期檢查與 AI 備案流程
- `src/services/firebaseAuth.js`：Google 登入、登出及登入狀態
- `src/services/firestoreProjectRepository.js`：讀寫目前登入者的專題、階段與子任務，並監聽變更以同步多個分頁
- `src/services/aiPlanner.js`：呼叫 Gemini 產生 JSON 計畫並轉換為草案；主模型 `gemini-3.8-flash` 失敗時改用 `gemini-3.5-flash-lite`
- `src/services/mockPlanner.js`：排程規則驗證（`validatePlan`），以及 AI 無法使用時的內建範本草案
- `src/services/mockAuth.js`、`src/services/mockProjectRepository.js`：保留的示範服務，目前不由 `src/app.js` 載入
- `src/lib/utils.js`：日期、完成度、狀態及 HTML 安全處理
- `src/lib/withTimeout.js`：AI 請求的等待時間控制
- `src/lib/firebaseConfig.js`、`src/lib/firebase.js`：Firebase Web App 設定與 SDK 初始化

## App Check 與用量

Firebase AI Logic 已強制 App Check。reCAPTCHA Enterprise API 已啟用，Onset Web App 已註冊 Fraud Defense provider；網站金鑰僅允許 `moolimuli.github.io` 網域，公開 site key 設於 `src/lib/firebaseConfig.js`。Cloud Billing 尚未啟用，未加入付費試用或升級方案。reCAPTCHA Enterprise 每月前 10,000 次 assessment 免費（依 Google Cloud 組織合併計算）；超量可能產生費用，因此維持 Cloud Billing 關閉。Gemini Developer API 使用 Firebase AI Logic 免費層，僅受免費額度與速率限制，不啟用付費方案。

localhost 使用 App Check debug provider；每次本機測試產生的 debug token 都必須暫時登記於 Firebase Console，驗收後刪除，且不得提交到版本庫。

## 測試與驗收

`testing/` 資料夾保存三份測試文件：

- `學生操作測試檢核表.csv`：學生依步驟操作的 27 項測試案例與結果
- `AI技術檢核表.csv`：19 項技術檢核（規格對照、權限、AI、資料持久化、部署等）
- `acceptance-report.md`：系統測試與驗收報告，含兩輪驗收結果、發現的問題、修正與重測紀錄及展示判定

最新驗收狀態以 `testing/acceptance-report.md` 為準。
