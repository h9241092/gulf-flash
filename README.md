# 海灣爆報

繁體中文的葉門、沙烏地阿拉伯與荷姆茲海峽事件地圖。使用 Vinext、React 與 Cloudflare Workers。

- `app/map-data.ts`：逐筆附來源與位置精度的固定事件摘要，更新至 2026-09-23。
- `app/api/news/route.ts`：從三個 Google News RSS 查詢取得最近 14 日報導，限定可信新聞來源、去除重複標題並保留最多 40 筆。英文標題以 MyMemory 公開 API 自動翻成繁體中文；翻譯失敗時保留英文原文。
- `app/page.tsx`：頁面開啟、每 5 分鐘及回到分頁時檢查新聞；以原文與譯文中的地名進行保守配對。紫色新聞標記只表示報導提及地名。
- `app/conflict-map.tsx`：可拖曳、縮放及用鍵盤選擇的 SVG 地圖，涵蓋紅海、葉門與荷姆茲海峽。
- `app/oil-ticker.tsx`：在頁首嵌入 TradingView 的 WTI 與布蘭特原油即時參考報價，以 USD／桶顯示。
- `public/region.json`：擷取自 Natural Earth 1:110m 國界，public domain。來源：https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson

執行：`npm run dev`。建置：`npm run build`。目前不需要 API 金鑰或資料庫。

公開網站：https://red-sea-watch-tw-0914.mmrichdog.chatgpt.site/

固定事件摘要需由編輯更新來源與日期。自動新聞與機器翻譯可能有延遲或誤差；網站保留原始標題及連結供讀者查證。城市、省區、國家與海峽標記都是概略參考位置。
