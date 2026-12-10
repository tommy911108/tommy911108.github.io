# Antigravity AI 開發團隊｜進度儀表板 v2

架設於 GitHub Pages（`https://tommy911108.github.io/`）的純靜態多頁團隊戰情儀表板，採 **Apple × MUJI 低眩光暖霧紙灰**設計語言，零建置依賴（HTML5 + CSS3 + 原生 ES Modules）。

## 頁面與檔案結構

- `index.html`：根目錄低眩光自動跳轉頁（導向 `./dashboard/`）
- `dashboard/index.html`：進度總覽頁（主力專案分段里程碑軌、原生 `<dialog>` 專案詳情與歷史更新時間軸、`agy` 雙群組四配額桶倒數、5 位角色矩陣與近期動態流）
- `proposals/index.html`：公開提案庫分頁（正式提案、孵化中與備案／否決三區分流）
- `style.css`：跨頁共用 Apple × MUJI `:root` Design Tokens、響應式網格與無障礙樣式
- `js/app.js`：總覽頁資料載入（`new URL('../data/dashboard.json', import.meta.url)`）與降級控制
- `js/renderers.js`：安全 DOM 渲染模組（全 `textContent` 防 XSS、外部連結協定白名單）
- `js/projectDetailModal.js`：原生 `<dialog>` 專案詳情、技術棧與歷史版本更新時間軸控制器
- `js/quotaWidget.js`：`agy` 雙群組四配額桶（`5h`／`weekly`）、語意色階、多態降級與即時倒數模組
- `js/proposalsApp.js`：提案庫分頁資料載入與三區渲染控制器
- `data/dashboard.json`、`data/proposals.json`：由同步腳本產出之公開安全脫敏快照

## 本地預覽

在專案根目錄執行任一靜態伺服器即可檢視（ES Modules 需透過 HTTP 存取）：

```powershell
python -m http.server 8764
```

接著開啟 `http://127.0.0.1:8764/`（自動導向 `/dashboard/`），或直接開啟 `/proposals/`。

## 公開安全原則

- 僅納入經嚴格白名單過濾之公開進度、角色待辦、脫敏配額快照與 `visibility === "public"` 之公開提案。
- 嚴禁納入私密提案、團隊內部記憶檔、本機絕對路徑、個人憑證或金鑰。
