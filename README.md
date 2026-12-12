# 山西佈教所活動相簿（Cloudflare Workers + D1）

此專案沿用原有繁體中文網站，在首頁「活動回顧專區・道場法喜」讀取 D1 相簿資料；`/admin` 是管理後台。管理者登入後可新增、編輯標題／日期／說明、替換照片、刪除照片。照片會在瀏覽器端縮至最長邊 1600 px 並轉為 JPEG，目標壓縮到約 1.15 MB 以下，再以 Base64 放入 D1；Worker 僅接受 JPEG data URI，避免超出 D1 單列上限。原有四張相簿會在首次 migration 時保留作為起始項目，可在管理後台替換為新上傳照片。

## 部署至 Cloudflare

需求：Node.js 20+、pnpm 11、Cloudflare 帳號，以及 Wrangler 登入權限。部署前進入專案根目錄：

```bash
pnpm install
pnpm exec wrangler login
pnpm run db:create
```

建立成功後，將 Wrangler 回傳的 `database_id` 填入 `wrangler.toml` 的 D1 `database_id`，不可保留範例 ID。設定兩個 Worker secrets，管理者密碼請使用長且唯一的密碼；`SESSION_SECRET` 請使用至少 32 個隨機字元：

```bash
pnpm exec wrangler secret put ADMIN_PASSWORD
pnpm exec wrangler secret put SESSION_SECRET
pnpm run db:remote
pnpm run deploy
```

部署完成後，用 Cloudflare 提供的 `workers.dev` 網址開啟網站；管理頁為該網域的 `/admin`。本專案不會把管理密碼存進 D1、HTML、Git 或 Wrangler 明文設定。登入 Cookie 為 HttpOnly、Secure、SameSite=Strict，8 小時後到期；所有相簿修改 API 均須有效管理者 session，且拒絕跨來源的寫入請求。

若要使用自訂網域，請在 Cloudflare Workers 的 Routes／Custom Domains 綁定至此 Worker。網站、API 與圖片在同一 Worker 網域下，管理 Cookie 不需要跨網域設定。

## 本機開發

```bash
pnpm install
cp .dev.vars.example .dev.vars
# 編輯 .dev.vars，填入僅限本機使用的 ADMIN_PASSWORD 與 SESSION_SECRET
pnpm run db:local
pnpm run dev
```

預設本機網址為 `http://localhost:3000`；本機資料庫與 Cloudflare 正式 D1 分開。`.dev.vars` 已列入 `.gitignore`，不可提交正式秘密。`pnpm test` 會以隔離的記憶體 D1 測試 API 權限及相簿 CRUD。

## D1 照片容量與備份注意事項

每張上傳照片於瀏覽器壓縮後限制約 1.15 MB，API 亦限制 Base64 長度；請勿任意提高 Worker 的大小上限，否則可能觸及 D1 單列上限。相片內容存於 D1，因此 D1 匯出／備份會包含照片資料。若日後需管理大量或高解析度照片，建議將圖片本文移至 Cloudflare R2，只在 D1 保留標題、日期與物件 key。
