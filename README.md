# 海灣爆報

繁體中文的葉門、沙烏地阿拉伯與荷姆茲海峽事件地圖。使用 Vinext、React 與 Cloudflare Workers。

- `app/map-data.ts`：逐筆附來源、日期與地理範圍的編輯查核事件。
- `app/api/news/route.ts`：讀取出版社與新聞索引的 RSS，去重後提供最多 40 則近 48 小時報導。英文標題分批翻譯，翻譯服務出錯時保留原文。來源讀取失敗或查詢暫無結果時，符合期限的上次快取會標示為舊資料。
- `app/page.tsx`：開啟頁面與按下更新按鈕時取得新聞，頁面開啟時每 5 分鐘再檢查。紫色標記只表示報導提及地名。
- `app/conflict-map.tsx`：可拖曳、縮放及用鍵盤選擇的 SVG 地圖，涵蓋紅海、葉門與荷姆茲海峽。
- `app/oil-ticker.tsx`：在頁首嵌入 TradingView 的 WTI 與布蘭特原油即時參考報價，以 USD／桶顯示。
- `public/region.json`：擷取自 Natural Earth 1:110m 國界，public domain。來源：https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson

執行：`npm run dev`。建置：`npm run build`。目前不需要 API 金鑰或資料庫。

公開網站：https://red-sea-watch-tw-0914.mmrichdog.chatgpt.site/

固定事件摘要需由編輯更新來源與日期。自動新聞與機器翻譯可能有延遲或誤差；網站保留原始標題及連結供讀者查證。城市、省區、國家與海峽標記都是概略參考位置。
