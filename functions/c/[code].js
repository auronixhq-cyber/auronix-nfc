
export async function onRequestGet({ params, env }) {
  const code = String(params.code || "").trim().toUpperCase();

  const headers = {
    "Content-Type": "text/html; charset=UTF-8"
  };

  // Check card code format
  if (!/^AUR\d{5,}$/.test(code)) {
    return new Response("Invalid Shop Code. Please check your code.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=UTF-8" }
    });
  }

  try {
    const result = await env.DB.prepare(`
      SELECT
        cards.card_code,
        cards.shop_id,
        shops.shop_name,
        shops.whatsapp,
        shops.instagram,
        shops.google_review,
        shops.location_url
      FROM cards
      LEFT JOIN shops ON cards.shop_id = shops.id
      WHERE cards.card_code = ?
      LIMIT 1
    `).bind(code).first();

    // Invalid or unassigned card: same message
    if (!result || !result.shop_id || !result.shop_name) {
      return new Response("Invalid Shop Code. Please check your code.", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=UTF-8" }
      });
    }

    function escapeHTML(value = "") {
      return String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      })[char]);
    }

    function safeURL(value) {
      try {
        const url = new URL(value);
        if (url.protocol === "https:" || url.protocol === "http:") {
          return url.href;
        }
      } catch {}
      return "";
    }

    function whatsappURL(value) {
      const raw = String(value || "").trim();

      if (/^https?:\/\//i.test(raw)) {
        return safeURL(raw);
      }

      const number = raw.replace(/\D/g, "");
      return number ? `https://wa.me/${number}` : "";
    }

    function instagramURL(value) {
      const raw = String(value || "").trim();

      if (/^https?:\/\//i.test(raw)) {
        return safeURL(raw);
      }

      const username = raw.replace(/^@/, "").replace(/[^a-zA-Z0-9._]/g, "");
      return username ? `https://www.instagram.com/${username}/` : "";
    }

    function button(label, url, symbol) {
      if (!url) return "";

      return `
        <a class="link-button" href="${escapeHTML(url)}"
           target="_blank" rel="noopener noreferrer">
          <span class="symbol">${symbol}</span>
          <span>${label}</span>
        </a>
      `;
    }

    const shopName = escapeHTML(result.shop_name);

    const whatsapp = whatsappURL(result.whatsapp);
    const instagram = instagramURL(result.instagram);
    const googleReview = safeURL(result.google_review);
    const location = safeURL(result.location_url);

    const page = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${shopName} | AURONIX NFC</title>
  <style>
    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      min-height: 100vh;
      padding: 30px 18px;
      display: flex;
      justify-content: center;
      align-items: center;
      background: #080808;
      color: #ffffff;
      font-family: Arial, sans-serif;
    }

    .container {
      width: 100%;
      max-width: 420px;
      text-align: center;
    }

    .brand {
      color: #d6ad55;
      font-size: 27px;
      font-weight: 800;
      letter-spacing: 3px;
    }

    .tagline {
      color: #c9a45a;
      font-size: 11px;
      letter-spacing: 3px;
      margin-top: 8px;
    }

    .shop-name {
      margin: 55px 0 12px;
      font-size: 27px;
      overflow-wrap: anywhere;
    }

    .subtitle {
      color: #aaaaaa;
      margin-bottom: 30px;
    }

    .link-button {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 13px;
      width: 100%;
      padding: 17px;
      margin: 13px 0;
      border: 1px solid #b9944d;
      border-radius: 12px;
      background: #151515;
      color: #f4d58b;
      text-decoration: none;
      font-size: 16px;
      font-weight: bold;
    }

    .link-button:active {
      background: #292216;
    }

    .symbol {
      font-size: 20px;
    }

    footer {
      margin-top: 55px;
      color: #9a7b42;
      font-size: 11px;
      letter-spacing: 2px;
    }
  </style>
</head>
<body>
  <main class="container">
    <div class="brand">AURONIX NFC</div>
    <div class="tagline">TAP. CONNECT. GROW.</div>

    <h1 class="shop-name">${shopName}</h1>
    <p class="subtitle">Connect with us</p>

    ${button("WhatsApp", whatsapp, "✆")}
    ${button("Instagram", instagram, "◎")}
    ${button("Google Review", googleReview, "★")}
    ${button("Location", location, "⌖")}

    <footer>POWERED BY AURONIX NFC</footer>
  </main>
</body>
</html>`;

    return new Response(page, {
      status: 200,
      headers
    });

  } catch (error) {
    return new Response("Something went wrong. Please try again later.", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=UTF-8" }
    });
  }
}
