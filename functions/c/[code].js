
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
  if (!value) return "";
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function whatsappURL(value) {
  if (!value) return "";
  const raw = String(value).trim();
  if (/^https?:\/\//i.test(raw)) return safeURL(raw);
  const number = raw.replace(/\D/g, "");
  return number ? `https://wa.me/${number}` : "";
}

function instagramURL(value) {
  if (!value) return "";
  const raw = String(value).trim();
  if (/^https?:\/\//i.test(raw)) return safeURL(raw);
  return `https://www.instagram.com/${raw.replace(/^@/, "")}/`;
}

function button(label, url) {
  if (!url) return "";
  return `<a class="btn" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
}

export async function onRequest({ request, env, params }) {
  const code = String(params.code || "").trim();

  if (!/^AUR\d{5,}$/.test(code)) {
    return new Response("Invalid card URL", { status: 404 });
  }

  const result = await env.DB.prepare(`
    SELECT shops.shop_name, shops.whatsapp, shops.instagram,
           shops.google_review, shops.location_url
    FROM cards
    JOIN shops ON cards.shop_id = shops.id
    WHERE cards.card_code = ?
    LIMIT 1
  `).bind(code).first();

  if (!result) {
    return new Response("This card is not activated yet.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=UTF-8" }
    });
  }

  const html = `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHTML(result.shop_name)} | AURONIX NFC</title>
    <style>
      body {
        margin: 0; min-height: 100vh; display: grid;
        place-items: center; background: #101827;
        color: white; font-family: Arial, sans-serif;
      }
      .card {
        width: min(85%, 380px); padding: 30px 22px;
        text-align: center; background: #1c293b;
        border-radius: 22px;
      }
      h1 { color: #f5c451; }
      .btn {
        display: block; margin: 13px 0; padding: 15px;
        background: #f5c451; color: #172033;
        border-radius: 12px; text-decoration: none;
        font-weight: bold;
      }
      footer { margin-top: 25px; color: #aab4c4; font-size: 12px; }
    </style>
  </head>
  <body>
    <main class="card">
      <h1>${escapeHTML(result.shop_name)}</h1>
      <p>Connect with us</p>
      ${button("WhatsApp", whatsappURL(result.whatsapp))}
      ${button("Instagram", instagramURL(result.instagram))}
      ${button("Google Review", safeURL(result.google_review))}
      ${button("Location", safeURL(result.location_url))}
      <footer>POWERED BY AURONIX NFC</footer>
    </main>
  </body>
  </html>`;

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=UTF-8",
      "Cache-Control": "no-store"
    }
  });
}
