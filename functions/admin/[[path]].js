
function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[char]);
}

function page(title, content) {
  return `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title} | AURONIX NFC</title>
    <style>
      body { margin:0; padding:20px; background:#101827;
        color:white; font-family:Arial,sans-serif; }
      main { max-width:650px; margin:30px auto; }
      .panel { background:#1c293b; padding:22px;
        border-radius:16px; margin-bottom:20px; }
      h1,h2 { color:#f5c451; }
      input { box-sizing:border-box; width:100%; padding:13px;
        margin:8px 0 15px; border:0; border-radius:8px; }
      button { padding:13px 20px; background:#f5c451;
        border:0; border-radius:8px; font-weight:bold; }
      a { color:#f5c451; }
      .item { padding:12px 0; border-bottom:1px solid #405067; }
      small { color:#aab4c4; }
    </style>
  </head>
  <body><main>
    <h1>AURONIX NFC</h1>
    ${content}
    <p><small>POWERED BY AURONIX NFC</small></p>
  </main></body></html>`;
}

function response(html, status = 200, headers = {}) {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=UTF-8",
      "Cache-Control": "no-store",
      ...headers
    }
  });
}

function redirect(path, headers = {}) {
  return new Response(null, {
    status: 303,
    headers: { Location: path, ...headers }
  });
}

async function signature(secret, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const result = await crypto.subtle.sign(
    "HMAC", key, new TextEncoder().encode(value)
  );

  return btoa(String.fromCharCode(...new Uint8Array(result)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function makeSession(secret) {
  const expiry = Math.floor(Date.now() / 1000) + 28800;
  const value = String(expiry);
  return value + "." + await signature(secret, value);
}

async function validSession(request, secret) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)auronix_admin=([^;]+)/);
  if (!match) return false;

  const parts = match[1].split(".");
  if (parts.length !== 2) return false;

  const expiry = Number(parts[0]);
  if (!Number.isFinite(expiry) || expiry < Date.now() / 1000) {
    return false;
  }

  return parts[1] === await signature(secret, parts[0]);
}

function cookie(value, maxAge = 28800) {
  return `auronix_admin=${value}; HttpOnly; Secure; SameSite=Strict; Path=/admin; Max-Age=${maxAge}`;
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/admin";
  const secret = env.ADMIN_PASSWORD;

  if (!secret) {
    return response("Admin password secret is not configured.", 500);
  }

  if (request.method === "POST" &&
      request.headers.get("Origin") !== url.origin) {
    return response("Invalid request origin.", 403);
  }

  if (path === "/admin/login" && request.method === "POST") {
    const form = await request.formData();
    const password = String(form.get("password") || "");

    if (password !== secret) {
      return response(page("Login", `
        <section class="panel">
          <h2>Login Failed</h2>
          <p>Incorrect password.</p>
          <a href="/admin">Try again</a>
        </section>
      `), 401);
    }

    const token = await makeSession(secret);
    return redirect("/admin", {
      "Set-Cookie": cookie(token)
    });
  }

  if (path === "/admin/logout" && request.method === "POST") {
    return redirect("/admin", {
      "Set-Cookie": cookie("", 0)
    });
  }

  if (!await validSession(request, secret)) {
    return response(page("Admin Login", `
      <section class="panel">
        <h2>Admin Login</h2>
        <form method="POST" action="/admin/login">
          <label>Admin Password</label>
          <input type="password" name="password"
            required autocomplete="current-password">
          <button type="submit">Login</button>
        </form>
      </section>
    `));
  }

  if (path === "/admin/create-shop" && request.method === "POST") {
    const form = await request.formData();

    const shopName = String(form.get("shop_name") || "").trim();
    const whatsapp = String(form.get("whatsapp") || "").trim();
    const instagram = String(form.get("instagram") || "").trim();
    const review = String(form.get("google_review") || "").trim();
    const location = String(form.get("location_url") || "").trim();
    const cardCode = String(form.get("card_code") || "").trim();

    if (!shopName || !/^AUR\d{5,}$/.test(cardCode)) {
      return response("Invalid shop name or card code.", 400);
    }

    const card = await env.DB.prepare(
      "SELECT id FROM cards WHERE card_code = ? AND status = 'available' AND shop_id IS NULL"
    ).bind(cardCode).first();

    if (!card) {
      return response("Card is not available. Check its code and status.", 400);
    }

    const shop = await env.DB.prepare(`
      INSERT INTO shops
      (shop_name, whatsapp, instagram, google_review, location_url)
      VALUES (?, ?, ?, ?, ?)
      RETURNING id
    `).bind(shopName, whatsapp, instagram, review, location).first();

    if (!shop) {
      return response("Could not create shop.", 500);
    }

    const assigned = await env.DB.prepare(`
      UPDATE cards
      SET shop_id = ?, status = 'activated',
          activated_at = CURRENT_TIMESTAMP
      WHERE card_code = ? AND status = 'available' AND shop_id IS NULL
    `).bind(shop.id, cardCode).run();

    if (!assigned.meta || assigned.meta.changes !== 1) {
      return response("Shop created, but card assignment needs checking.", 500);
    }

    return redirect("/admin?created=1");
  }

  if (request.method !== "GET") {
    return response("Method not allowed.", 405);
  }

  const available = await env.DB.prepare(`
    SELECT card_code FROM cards
    WHERE status = 'available' AND shop_id IS NULL
    ORDER BY id LIMIT 100
  `).all();

  const shops = await env.DB.prepare(`
    SELECT shops.id, shops.shop_name, cards.card_code
    FROM shops
    LEFT JOIN cards ON cards.shop_id = shops.id
    ORDER BY shops.id DESC LIMIT 50
  `).all();

  const options = (available.results || []).map(card =>
    `<option value="${escapeHTML(card.card_code)}">${escapeHTML(card.card_code)}</option>`
  ).join("");

  const shopList = (shops.results || []).map(shop =>
    `<div class="item">
      <b>${escapeHTML(shop.shop_name)}</b><br>
      <small>Shop ID: ${shop.id} | Card: ${escapeHTML(shop.card_code || "Not assigned")}</small>
    </div>`
  ).join("");

  return response(page("Admin Dashboard", `
    <section class="panel">
      <h2>Admin Dashboard</h2>
      ${url.searchParams.has("created")
        ? "<p>Shop created and card assigned successfully!</p>" : ""}
      <form method="POST" action="/admin/logout">
        <button type="submit">Logout</button>
      </form>
    </section>

    <section class="panel">
      <h2>Create New Shop</h2>
      <form method="POST" action="/admin/create-shop">
        <label>Shop Name</label>
        <input name="shop_name" required maxlength="150">

        <label>WhatsApp Number or Link</label>
        <input name="whatsapp">

        <label>Instagram Username or Link</label>
        <input name="instagram">

        <label>Google Review Link</label>
        <input name="google_review">

        <label>Google Maps Location Link</label>
        <input name="location_url">

        <label>Available NFC Card</label>
        <select name="card_code" required>
          <option value="">Select Card</option>
          ${options}
        </select>

        <button type="submit">Create Shop & Activate Card</button>
      </form>
    </section>

    <section class="panel">
      <h2>Recent Shops</h2>
      ${shopList || "No shops found."}
    </section>
  `));
}
