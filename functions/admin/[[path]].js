
const CARD_BASE_URL = "https://auronix-nfc.pages.dev";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function response(body, status = 200, headers = {}) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=UTF-8",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      ...headers
    }
  });
}

function redirect(path, cookie = null) {
  const headers = { Location: path };
  if (cookie) headers["Set-Cookie"] = cookie;
  return new Response(null, { status: 303, headers });
}

function page(title, content) {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
*{box-sizing:border-box}
body{margin:0;padding:18px;background:#101010;color:#fff;font-family:Arial,sans-serif}
.container{max-width:650px;margin:20px auto}
h1{color:#d7b56d;font-size:25px}
h2{font-size:19px}
.panel{background:#1d1d1d;border:1px solid #393939;border-radius:12px;padding:18px;margin:18px 0}
label{display:block;margin-top:14px;margin-bottom:6px;color:#ddd}
input,select{width:100%;padding:13px;border-radius:7px;border:1px solid #555;background:#111;color:white;font-size:16px}
button{padding:13px 17px;border:0;border-radius:7px;background:#d7b56d;color:#111;font-weight:bold;font-size:15px;margin-top:16px;cursor:pointer}
.secondary{background:#444;color:white}
.shop{padding:12px 0;border-bottom:1px solid #444}
.muted{color:#aaa;font-size:13px}
.success{padding:14px;background:#173d28;border:1px solid #398858;border-radius:8px;overflow-wrap:anywhere}
.error{padding:12px;background:#4a2020;border-radius:8px}
.linkrow{display:flex;gap:8px;align-items:center}
.linkrow input{min-width:0}
.linkrow button{flex-shrink:0;margin-top:0}
a{color:#e3c47e}
.edit-link{display:inline-block;margin-top:10px;padding:9px 13px;background:#444;border-radius:6px;text-decoration:none;color:white}
</style>
</head>
<body>
<div class="container">
${content}
</div>
</body>
</html>`;
}

function base64url(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sign(value, password) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(value)
  );

  return base64url(signature);
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

async function createSession(password) {
  const expiry = String(Date.now() + 8 * 60 * 60 * 1000);
  const signature = await sign(expiry, password);
  return `${expiry}.${signature}`;
}

async function validSession(request, password) {
  try {
    const cookieHeader = request.headers.get("Cookie") || "";
    const cookie = cookieHeader.split(";")
      .map(item => item.trim())
      .find(item => item.startsWith("auronix_admin="));

    if (!cookie) return false;

    const token = decodeURIComponent(cookie.substring("auronix_admin=".length));
    const parts = token.split(".");
    if (parts.length !== 2) return false;

    const [expiry, signature] = parts;

    if (!/^\d+$/.test(expiry) || Number(expiry) < Date.now()) {
      return false;
    }

    const expected = await sign(expiry, password);
    return constantTimeEqual(signature, expected);
  } catch {
    return false;
  }
}

function cookieFor(token) {
  return `auronix_admin=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Strict; Path=/admin; Max-Age=28800`;
}

function clearCookie() {
  return "auronix_admin=; HttpOnly; Secure; SameSite=Strict; Path=/admin; Max-Age=0";
}

function checkOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;

  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function loginPage(error = "") {
  return page("AURONIX NFC Admin Login", `
    <h1>AURONIX NFC</h1>
    <p class="muted">ADMIN LOGIN</p>
    <section class="panel">
      <h2>Login to Dashboard</h2>
      ${error ? `<p class="error">${escapeHtml(error)}</p>` : ""}
      <form method="POST" action="/admin/login">
        <label>Admin Password</label>
        <input type="password" name="password" required autocomplete="current-password">
        <button type="submit">Login</button>
      </form>
    </section>
  `);
}

async function dashboard(env, url) {
  const available = await env.DB.prepare(`
    SELECT card_code
    FROM cards
    WHERE status = 'available' AND shop_id IS NULL
    ORDER BY card_code
    LIMIT 200
  `).all();

  const shops = await env.DB.prepare(`
    SELECT s.id, s.shop_name, c.card_code
    FROM shops s
    LEFT JOIN cards c ON c.shop_id = s.id
    ORDER BY s.id DESC
    LIMIT 50
  `).all();

  const options = (available.results || []).map(card =>
    `<option value="${escapeHtml(card.card_code)}">${escapeHtml(card.card_code)}</option>`
  ).join("");

  const shopList = (shops.results || []).map(shop => `
    <div class="shop">
      <strong>${escapeHtml(shop.shop_name)}</strong>
      <div class="muted">
        Shop ID: ${escapeHtml(shop.id)}
        | Card: ${escapeHtml(shop.card_code || "Not assigned")}
      </div>
      ${shop.card_code ? `<div><a href="${CARD_BASE_URL}/c/${encodeURIComponent(shop.card_code)}" target="_blank">Open Card Page</a></div>` : ""}
      <a class="edit-link" href="/admin?edit=${encodeURIComponent(shop.id)}">Edit Shop</a>
    </div>
  `).join("");

  const card = url.searchParams.get("card") || "";
  const validCard = /^AUR\d{5}$/.test(card);
  const cardUrl = validCard ? `${CARD_BASE_URL}/c/${card}` : "";

  const editId = url.searchParams.get("edit") || "";
  let editPanel = "";

  if (editId && /^\d+$/.test(editId)) {
    const shop = await env.DB.prepare(`
      SELECT id, shop_name, whatsapp, instagram, google_review, location_url
      FROM shops
      WHERE id = ?
      LIMIT 1
    `).bind(Number(editId)).first();

    if (shop) {
      editPanel = `
        <section class="panel">
          <h2>Edit Shop</h2>
          <p class="muted">Shop ID: ${escapeHtml(shop.id)}</p>
          <form method="POST" action="/admin/update-shop">
            <input type="hidden" name="shop_id" value="${escapeHtml(shop.id)}">

            <label>Shop Name</label>
            <input name="shop_name" value="${escapeHtml(shop.shop_name)}" required maxlength="150">

            <label>WhatsApp Number or Link</label>
            <input name="whatsapp" value="${escapeHtml(shop.whatsapp)}" maxlength="500">

            <label>Instagram Username or Link</label>
            <input name="instagram" value="${escapeHtml(shop.instagram)}" maxlength="500">

            <label>Google Review Link</label>
            <input name="google_review" value="${escapeHtml(shop.google_review)}" maxlength="1000">

            <label>Google Maps Location Link</label>
            <input name="location_url" value="${escapeHtml(shop.location_url)}" maxlength="1000">

            <button type="submit">Save Shop Changes</button>
            <a class="edit-link" href="/admin">Cancel</a>
          </form>
        </section>
      `;
    } else {
      editPanel = `<section class="panel"><p class="error">Shop not found.</p></section>`;
    }
  }

  return page("AURONIX NFC Admin Dashboard", `
    <h1>AURONIX NFC</h1>
    <p class="muted">ADMIN DASHBOARD</p>

    <form method="POST" action="/admin/logout">
      <button class="secondary" type="submit">Logout</button>
    </form>

    ${validCard ? `
      <section class="panel">
        <div class="success">
          <h2>Shop Created Successfully!</h2>
          <p>Your NFC Card Link:</p>
          <div class="linkrow">
            <input id="cardLink" value="${escapeHtml(cardUrl)}" readonly>
            <button type="button" id="copyButton">Copy Link</button>
          </div>
          <p class="muted">ही लिंक NFC Tools मध्ये URL म्हणून लिहा.</p>
          <p><a href="${escapeHtml(cardUrl)}" target="_blank">Open Card Page</a></p>
        </div>
      </section>
      <script>
        document.getElementById("copyButton").addEventListener("click", async function() {
          const input = document.getElementById("cardLink");
          try {
            await navigator.clipboard.writeText(input.value);
            this.textContent = "Copied!";
          } catch (error) {
            input.focus();
            input.select();
            document.execCommand("copy");
            this.textContent = "Copied!";
          }
        });
      </script>
    ` : ""}

    ${editPanel}

    <section class="panel">
      <h2>Create New Shop</h2>
      <form method="POST" action="/admin/create-shop">
        <label>Shop Name</label>
        <input name="shop_name" required maxlength="150">

        <label>WhatsApp Number or Link</label>
        <input name="whatsapp" maxlength="500">

        <label>Instagram Username or Link</label>
        <input name="instagram" maxlength="500">

        <label>Google Review Link</label>
        <input name="google_review" maxlength="1000">

        <label>Google Maps Location Link</label>
        <input name="location_url" maxlength="1000">

        <label>Available NFC Card</label>
        <select name="card_code" required>
          <option value="">Select Card</option>
          ${options}
        </select>

        <button type="submit">Create Shop & Activate Card</button>
      </form>
      ${options ? "" : '<p class="muted">No available NFC cards found.</p>'}
    </section>

    <section class="panel">
      <h2>Recent Shops</h2>
      ${shopList || "No shops found."}
    </section>
  `);
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (!env.DB) {
    return response("Database binding DB is missing.", 500);
  }

  if (!env.ADMIN_PASSWORD) {
    return response("ADMIN_PASSWORD secret is missing.", 500);
  }

  if (request.method === "POST" && !checkOrigin(request)) {
    return response("Invalid request origin.", 403);
  }

  if (path === "/admin/login" && request.method === "POST") {
    const form = await request.formData();
    const password = String(form.get("password") || "");

    if (password !== env.ADMIN_PASSWORD) {
      return response(loginPage("Incorrect password."), 401);
    }

    const token = await createSession(env.ADMIN_PASSWORD);
    return redirect("/admin", cookieFor(token));
  }

  if (path === "/admin/logout" && request.method === "POST") {
    return redirect("/admin", clearCookie());
  }

  if (path === "/admin" && request.method === "GET") {
    const loggedIn = await validSession(request, env.ADMIN_PASSWORD);

    if (!loggedIn) {
      return response(loginPage());
    }

    try {
      return response(await dashboard(env, url));
    } catch (error) {
      return response("Dashboard error: " + escapeHtml(error.message), 500);
    }
  }

  if (path === "/admin/create-shop" && request.method === "POST") {
    const loggedIn = await validSession(request, env.ADMIN_PASSWORD);

    if (!loggedIn) {
      return redirect("/admin");
    }

    const form = await request.formData();

    const shopName = String(form.get("shop_name") || "").trim();
    const whatsapp = String(form.get("whatsapp") || "").trim();
    const instagram = String(form.get("instagram") || "").trim();
    const googleReview = String(form.get("google_review") || "").trim();
    const locationUrl = String(form.get("location_url") || "").trim();
    const cardCode = String(form.get("card_code") || "").trim();

    if (!shopName || shopName.length > 150 ||
        !/^AUR\d{5}$/.test(cardCode) ||
        whatsapp.length > 500 ||
        instagram.length > 500 ||
        googleReview.length > 1000 ||
        locationUrl.length > 1000) {
      return response("Invalid form details.", 400);
    }

    try {
      const inserted = await env.DB.prepare(`
        INSERT INTO shops
        (shop_name, whatsapp, instagram, google_review, location_url)
        VALUES (?, ?, ?, ?, ?)
      `).bind(
        shopName,
        whatsapp,
        instagram,
        googleReview,
        locationUrl
      ).run();

      const shopId = inserted.meta.last_row_id;

      if (!shopId) {
        throw new Error("Shop creation failed.");
      }

      const assigned = await env.DB.prepare(`
        UPDATE cards
        SET shop_id = ?,
            status = 'activated',
            activated_at = CURRENT_TIMESTAMP
        WHERE card_code = ?
          AND status = 'available'
          AND shop_id IS NULL
      `).bind(shopId, cardCode).run();

      if (!assigned.meta.changes) {
        await env.DB.prepare(
          "DELETE FROM shops WHERE id = ?"
        ).bind(shopId).run();

        return response("This NFC card is not available. Please select another card.", 409);
      }

      return redirect("/admin?card=" + encodeURIComponent(cardCode));

    } catch (error) {
      return response("Could not create shop: " + escapeHtml(error.message), 500);
    }
  }

  if (path === "/admin/update-shop" && request.method === "POST") {
    const loggedIn = await validSession(request, env.ADMIN_PASSWORD);

    if (!loggedIn) {
      return redirect("/admin");
    }

    const form = await request.formData();

    const shopId = String(form.get("shop_id") || "").trim();
    const shopName = String(form.get("shop_name") || "").trim();
    const whatsapp = String(form.get("whatsapp") || "").trim();
    const instagram = String(form.get("instagram") || "").trim();
    const googleReview = String(form.get("google_review") || "").trim();
    const locationUrl = String(form.get("location_url") || "").trim();

    if (!/^\d+$/.test(shopId) ||
        !shopName ||
        shopName.length > 150 ||
        whatsapp.length > 500 ||
        instagram.length > 500 ||
        googleReview.length > 1000 ||
        locationUrl.length > 1000) {
      return response("Invalid shop details.", 400);
    }

    try {
      const existing = await env.DB.prepare(`
        SELECT id FROM shops WHERE id = ? LIMIT 1
      `).bind(Number(shopId)).first();

      if (!existing) {
        return response("Shop not found.", 404);
      }

      await env.DB.prepare(`
        UPDATE shops
        SET shop_name = ?,
            whatsapp = ?,
            instagram = ?,
            google_review = ?,
            location_url = ?
        WHERE id = ?
      `).bind(
        shopName,
        whatsapp,
        instagram,
        googleReview,
        locationUrl,
        Number(shopId)
      ).run();

      return redirect("/admin?updated=1");

    } catch (error) {
      return response("Could not update shop: " + escapeHtml(error.message), 500);
    }
  }

  return response("Page not found.", 404);
}
