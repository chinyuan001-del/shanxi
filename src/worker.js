const COOKIE = "shanxi_admin";
const SESSION_SECONDS = 8 * 60 * 60;
const MAX_IMAGE_DATA_CHARS = 1_650_000;

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
});
const fail = (message, status = 400) => json({ error: message }, status);
const encoder = new TextEncoder();

function toBase64Url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
}
function fromBase64Url(s) {
  const normalized = s.replaceAll("-", "+").replaceAll("_", "/");
  const raw = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(data)));
}
async function signSession(secret, expires) {
  const payload = toBase64Url(encoder.encode(JSON.stringify({ exp: expires, role: "admin" })));
  return `${payload}.${toBase64Url(await hmac(secret, payload))}`;
}
async function validSession(token, secret) {
  if (!token || !secret) return false;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return false;
  let actual;
  try { actual = fromBase64Url(signature); } catch { return false; }
  const expected = await hmac(secret, payload);
  if (actual.length !== expected.length) return false;
  let difference = 0;
  for (let i = 0; i < actual.length; i++) difference |= actual[i] ^ expected[i];
  if (difference !== 0) return false;
  try {
    const data = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    return data.role === "admin" && Number.isInteger(data.exp) && data.exp > Math.floor(Date.now() / 1000);
  } catch { return false; }
}
function cookieValue(request, name) {
  const cookies = request.headers.get("Cookie") || "";
  for (const part of cookies.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}
function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try { return new URL(origin).host === new URL(request.url).host; }
  catch { return false; }
}
async function isAdmin(request, env) {
  return validSession(cookieValue(request, COOKIE), env.SESSION_SECRET);
}
function itemFromRow(row) {
  return {
    id: row.id,
    title: row.title,
    date: row.event_date,
    caption: row.caption || "",
    image: row.image_data || row.image_url || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
function validateItem(body, requireImage) {
  if (!body || typeof body !== "object") return "資料格式不正確。";
  if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 120) return "請輸入 1–120 字的活動標題。";
  if (typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) return "請提供有效活動日期（YYYY-MM-DD）。";
  const dateMs = Date.parse(`${body.date}T00:00:00Z`);
  if (!Number.isFinite(dateMs) || new Date(dateMs).toISOString().slice(0, 10) !== body.date) return "請提供有效活動日期（YYYY-MM-DD）。";
  if (body.caption !== undefined && (typeof body.caption !== "string" || body.caption.length > 500)) return "活動說明不可超過 500 字。";
  if (requireImage || body.image !== undefined) {
    if (typeof body.image !== "string" || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(body.image)) return "照片必須是已壓縮的 JPEG 圖片。";
    if (body.image.length > MAX_IMAGE_DATA_CHARS) return "照片檔案過大，請選擇較小的照片。";
  }
  return null;
}
async function api(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  if (!env.DB) return fail("D1 資料庫尚未設定。", 503);

  if (path === "/api/gallery" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT id,title,event_date,caption,image_data,image_url,created_at,updated_at FROM gallery_items ORDER BY event_date DESC, created_at DESC").all();
    return json({ items: (results || []).map(itemFromRow) }, 200, { "cache-control": "public, max-age=30" });
  }

  if (path === "/api/admin/session" && method === "GET") {
    return json({ authenticated: await isAdmin(request, env) });
  }

  if (path === "/api/admin/login" && method === "POST") {
    if (!sameOrigin(request)) return fail("不允許的來源。", 403);
    if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return fail("後台密碼或工作階段金鑰尚未設定。", 503);
    let body;
    try { body = await request.json(); } catch { return fail("請提供有效的登入資料。", 400); }
    const supplied = typeof body.password === "string" ? body.password : "";
    const expected = encoder.encode(env.ADMIN_PASSWORD);
    const actual = encoder.encode(supplied);
    let diff = expected.length ^ actual.length;
    for (let i = 0; i < Math.max(expected.length, actual.length); i++) diff |= (expected[i] || 0) ^ (actual[i] || 0);
    if (diff !== 0) return fail("密碼不正確。", 401);
    const token = await signSession(env.SESSION_SECRET, Math.floor(Date.now() / 1000) + SESSION_SECONDS);
    return json({ authenticated: true }, 200, { "set-cookie": `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_SECONDS}` });
  }

  if (path === "/api/admin/logout" && method === "POST") {
    if (!sameOrigin(request)) return fail("不允許的來源。", 403);
    return json({ authenticated: false }, 200, { "set-cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` });
  }

  if (path.startsWith("/api/admin/")) {
    if (!sameOrigin(request)) return fail("不允許的來源。", 403);
    if (!(await isAdmin(request, env))) return fail("請先登入管理後台。", 401);

    if (path === "/api/admin/gallery" && method === "GET") {
      const { results } = await env.DB.prepare("SELECT id,title,event_date,caption,image_data,image_url,created_at,updated_at FROM gallery_items ORDER BY event_date DESC, created_at DESC").all();
      return json({ items: (results || []).map(itemFromRow) });
    }
    if (path === "/api/admin/gallery" && method === "POST") {
      let body;
      try { body = await request.json(); } catch { return fail("請提供有效的活動資料。", 400); }
      const invalid = validateItem(body, true);
      if (invalid) return fail(invalid);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      await env.DB.prepare("INSERT INTO gallery_items (id,title,event_date,caption,image_data,image_url,created_at,updated_at) VALUES (?,?,?,?,?,NULL,?,?)")
        .bind(id, body.title.trim(), body.date, (body.caption || "").trim(), body.image, now, now).run();
      return json({ item: { id, title: body.title.trim(), date: body.date, caption: body.caption || "", image: body.image, createdAt: now, updatedAt: now } }, 201);
    }
    const match = path.match(/^\/api\/admin\/gallery\/([0-9a-f-]{36})$/i);
    if (match && method === "PUT") {
      let body;
      try { body = await request.json(); } catch { return fail("請提供有效的活動資料。", 400); }
      const invalid = validateItem(body, false);
      if (invalid) return fail(invalid);
      const now = new Date().toISOString();
      const updateImage = typeof body.image === "string";
      const result = updateImage
        ? await env.DB.prepare("UPDATE gallery_items SET title=?,event_date=?,caption=?,image_data=?,image_url=NULL,updated_at=? WHERE id=?").bind(body.title.trim(), body.date, (body.caption || "").trim(), body.image, now, match[1]).run()
        : await env.DB.prepare("UPDATE gallery_items SET title=?,event_date=?,caption=?,updated_at=? WHERE id=?").bind(body.title.trim(), body.date, (body.caption || "").trim(), now, match[1]).run();
      if (!result.meta?.changes) return fail("找不到這筆活動照片。", 404);
      return json({ ok: true });
    }
    if (match && method === "DELETE") {
      const result = await env.DB.prepare("DELETE FROM gallery_items WHERE id=?").bind(match[1]).run();
      if (!result.meta?.changes) return fail("找不到這筆活動照片。", 404);
      return json({ ok: true });
    }
  }
  return fail("找不到 API 路徑。", 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try { return await api(request, env); }
      catch (error) {
        console.error("API error", error);
        return fail("伺服器處理失敗，請稍後再試。", 500);
      }
    }
    if (url.pathname === "/admin") {
      return Response.redirect(new URL("/admin/", request.url), 308);
    }
    return env.ASSETS.fetch(request);
  },
};
