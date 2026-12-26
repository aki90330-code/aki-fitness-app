# Aki 健身

記錄重訓、跑步和體重的手機網頁。不需要帳號，紀錄只存在自己手機的瀏覽器裡（想要的話可以另外登入雲端帳號）。

## 功能

- **重訓**：選動作，記錄重量和次數，可選公斤或磅，每個動作各自記住；可設目標次數，對照實際完成幾下，並可記下做完還能再做幾下；中途降重可接在同一組，記錯可點開修改；可新增自訂動作並拖到分類裡；自動帶出上次的組數，槓鈴動作會顯示每邊要掛哪些槓片；記錄後自動開始組間休息倒數
- **跑步**：匯入 Garmin Connect 的 CSV（多筆）、TCX、GPX，重複的不會多記一筆；點開可看每圈配速、心率、步頻、功率和 Garmin 的其他數據；沒有檔案時，可把 Garmin 截圖或活動連結交給自己的 AI 讀，再貼回覆填入；也可以手動新增
- **個人資訊**：每週日量體重、體脂和 InBody 數值，列出和上次的差距；可附 InBody 照片（只存在手機，不進備份檔）；從重訓紀錄推算 1RM（Epley 公式）與訓練重量
- **器械教學**：拍下器械，對照圖示選出是哪一台，看動作動畫、步驟和注意事項；認不出來可把照片分享給 AI。照片不會儲存，教學離線也能看
- **日曆**：重訓、跑步、體重的日期欄位都會標出有紀錄的日子，點日期看當天內容
- **歷史**：依日期查看重訓、跑步和體重
- **問你的 AI**：把選好的近期紀錄和問題整理成文字，由自己分享或貼到 AI；app 本身不會連線送出資料
- **備份**：匯出和還原 JSON 檔
- 開過一次後，沒有網路也能使用

## 執行

app 本身是純靜態網頁，沒有建置步驟，也沒有相依套件。`package.json` 裡的套件只給選用的雲端版使用。

```sh
npm start   # http://localhost:8080
npm test    # 核心邏輯測試
```

要在手機上使用，把整個資料夾放到任何支援 HTTPS 的靜態網站空間即可。
iPhone 請先「加入主畫面」，再從主畫面打開開始記錄，因為 Safari 和主畫面的資料是分開存的。

## 雲端版（選用）

不登入也能用整個 app。架好雲端後，每個人可以用自己的帳號同步紀錄，並讓自己的 AI 透過 MCP 讀取（只能讀）。
想架自己的雲端，請 fork 這個 repo，並把 `wrangler.jsonc` 的 `APP_ORIGIN` 改成自己的 app 網址。

1. Cloudflare → Workers & Pages → Create application → Import a repository，選這個 repo，直接部署
2. 開啟這個 Worker 的 Settings → Variables and Secrets，新增 Secret：名稱 `INVITE_CODE`，值是至少 8 個字的邀請碼
3. 把 `https://….workers.dev` 填進 `js/config.js`
4. **自己先建立帳號**：第一個註冊的人是管理的人，可以重設密碼、移除朋友。之後再把邀請碼給朋友

- 每個人的紀錄存在各自獨立的資料庫；密碼只存 PBKDF2 結果，輸錯太多次會暫時鎖住
- 照片不會上傳。體重、體脂會同步，但要在同意頁另外勾選，AI 才看得到
- 改密碼或重設密碼後，其他手機和 AI 都要重新登入
- 更換 `INVITE_CODE` 只影響之後的註冊。邀請碼只放在 Cloudflare 的 Secret，不可寫進這個 repo
- 允許連接的 AI 網域列在 `wrangler.jsonc` 的 `AI_HOSTS`

本機執行：`npm install`，在 `.dev.vars` 寫 `INVITE_CODE=…`，再執行 `npm run dev`。

## 結構

| 檔案 | 內容 |
|---|---|
| `js/lib.js` | 日期與配速、Garmin 檔案解析、去重、備份驗證 |
| `js/store.js` | 讀寫手機上的資料 |
| `js/app.js` | 畫面與操作 |
| `js/rest.js` | 組間休息計時 |
| `js/machines.js` | 固定式器械的說明文字與動畫 |
| `js/machine-guide.js` | 拍照、選器械、看教學的視窗 |
| `js/body.js` | 個人資訊頁：身體數值、InBody 照片、推算 1RM |
| `js/run-ai.js` | 跑步頁：截圖或連結交給 AI 讀，再填回 |
| `js/calendar.js` | 日曆：標出有紀錄的日子，重訓、跑步、個人資訊共用 |
| `js/photo.js` | 照片縮小與存放（IndexedDB） |
| `js/organize.js` | 把自訂動作拖到分類 |
| `js/exercises.js` | 內建動作清單 |
| `js/cloud.js` | 帳號、雲端同步與外接 AI 的畫面 |
| `js/config.js` | 雲端網址 |
| `js/sync.js` | 同步的資料格式，手機和伺服器共用 |
| `server/` | 雲端：帳號、同步、給 AI 的工具（Cloudflare Workers） |
| `sw.js` | 離線使用 |
