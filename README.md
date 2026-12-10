# Antigravity AI 開發團隊｜進度儀表板

架設於 GitHub Pages（`https://tommy911108.github.io/`）的純靜態團隊進度儀表板，採 **Apple × MUJI 低眩光暖霧紙灰**設計語言，零建置依賴（HTML5 + CSS3 + 原生 ES Modules）。

## 檔案結構

- `index.html`：儀表板語意化頁面骨架（`<html lang="zh-Hant">`）
- `style.css`：Apple × MUJI `:root` Design Tokens、響應式網格與無障礙樣式
- `js/app.js`：公開快照載入（`fetch('./data/dashboard.json', { cache: 'no-store' })`）與錯誤／空資料降級控制
- `js/renderers.js`：安全 DOM 渲染模組（全 `textContent` 防 XSS、外部連結協定白名單）
- `js/quotaWidget.js`：`agy` 雙群組四配額桶（`5h`／`weekly`）、語意色階、多態降級與即時重置倒數模組
- `data/dashboard.json`：由同步腳本產出的公開安全脫敏快照

## 本地預覽

在專案根目錄執行任一靜態伺服器即可檢視（ES Modules 需透過 HTTP 存取）：

```powershell
python -m http.server 8764
```

接著開啟 `http://127.0.0.1:8764/`。

## 公開安全原則

- 僅納入經白名單過濾之公開進度、角色待辦與脫敏配額快照。
- 嚴禁納入團隊內部記憶檔、本機絕對路徑、個人憑證或金鑰。
