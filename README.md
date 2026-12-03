# 早早療 v0.7.1

React + Vite。機構資料皆為 mock（測試用），不代表真實院所。地圖使用 Google Maps JavaScript API。

## 本機執行
    npm install
    cp .env.example .env.local      # 填入 VITE_GOOGLE_MAPS_API_KEY=你的金鑰
    npm run dev
修改 .env.local 後需重新啟動 `npm run dev`。沒有金鑰時地圖會顯示「尚未設定金鑰」，其他功能仍可使用。

## Vercel
1. 推上 GitHub → Vercel 匯入（Framework: Vite，Build: `npm run build`，Output: `dist`）。
2. Project Settings → Environment Variables 新增 `VITE_GOOGLE_MAPS_API_KEY`（Production / Preview 皆設）。
3. 新增或修改環境變數後必須 **重新部署（Redeploy）** 才會生效（Vite 在建置時寫入）。

## Google Cloud 必做
- 金鑰設定「網站 HTTP referrer」限制（含 Vercel 網域與 localhost）。
- 「API 限制」只勾選 Maps JavaScript API，不要啟用 Places / Geocoding / Directions。
- 設定配額、用量監控與預算通知。
- 瀏覽器端金鑰一定會出現在前端請求中，安全性靠上述限制，而不是環境變數。
