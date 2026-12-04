# 伊始 Onset 前端示範

本階段使用 HTML、CSS 與原生 JavaScript。未串接 Firebase、Google OAuth 或外部 AI；登入、專題資料與 AI 計畫均由本機模擬服務提供。

## 執行

在此資料夾啟動靜態伺服器：

```sh
python3 -m http.server 8000
```

開啟 http://localhost:8000 。按「使用 Google 帳號登入」會以示範使用者進入系統。專題保存在瀏覽器 localStorage；登入狀態保存在 sessionStorage。

## 線上示範

GitHub Pages：https://moolimuli.github.io/115-1-APP-Onset/

## 模組

- `src/app.js`：頁面呈現、導覽及互動流程
- `src/services/mockAuth.js`：模擬登入服務
- `src/services/mockProjectRepository.js`：以 localStorage 模擬專題資料庫
- `src/services/mockPlanner.js`：以固定規則模擬 AI 拆解與排程，並驗證規格限制
- `src/lib/utils.js`：日期、完成度、狀態及 HTML 安全處理

正式串接時可替換服務模組，保留畫面與業務邏輯介面。
