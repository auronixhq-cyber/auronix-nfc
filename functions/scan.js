

export async function onRequestGet() {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Find Your Shop | AURONIX NFC</title>
  <style>
    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      min-height: 100vh;
      padding: 25px 18px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #080808;
      color: white;
      font-family: Arial, sans-serif;
    }

    .container {
      width: 100%;
      max-width: 400px;
      text-align: center;
    }

    .brand {
      color: #d6ad55;
      font-size: 28px;
      font-weight: bold;
      letter-spacing: 3px;
    }

    .tagline {
      margin-top: 9px;
      color: #c9a45a;
      font-size: 11px;
      letter-spacing: 3px;
    }

    h1 {
      margin-top: 65px;
      font-size: 25px;
    }

    p {
      color: #aaa;
      line-height: 1.6;
    }

    input {
      width: 100%;
      padding: 17px;
      margin-top: 20px;
      border: 1px solid #b9944d;
      border-radius: 10px;
      background: #151515;
      color: white;
      font-size: 18px;
      text-align: center;
      outline: none;
      text-transform: uppercase;
    }

    button {
      width: 100%;
      padding: 17px;
      margin-top: 16px;
      border: 0;
      border-radius: 10px;
      background: #c9a45a;
      color: #080808;
      font-size: 16px;
      font-weight: bold;
      cursor: pointer;
    }

    #message {
      display: none;
      margin-top: 20px;
      color: #ff7777;
      font-weight: bold;
    }

    footer {
      margin-top: 65px;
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

    <h1>Find Your Shop</h1>
    <p>Enter the unique code printed below the QR code on your card.</p>

    <form id="shopForm">
      <input
        id="shopCode"
        type="text"
        placeholder="Example: AUR00003"
        maxlength="20"
        required
        autocomplete="off"
      >
      <button type="submit">OPEN SHOP</button>
    </form>

    <div id="message" role="alert">
      Invalid Shop Code. Please check your code.
    </div>

    <footer>POWERED BY AURONIX NFC</footer>
  </main>

  <script>
    const form = document.getElementById("shopForm");
    const input = document.getElementById("shopCode");
    const message = document.getElementById("message");

    form.addEventListener("submit", async function(event) {
      event.preventDefault();

      const code = input.value.trim().toUpperCase();

      if (!/^AUR\\d{5,}$/.test(code)) {
        message.style.display = "block";
        return;
      }

      try {
        const response = await fetch("/c/" + encodeURIComponent(code), {
          method: "HEAD"
        });

        if (response.ok) {
          window.location.href = "/c/" + encodeURIComponent(code);
        } else {
          message.style.display = "block";
        }
      } catch (error) {
        message.style.display = "block";
      }
    });

    input.addEventListener("input", function() {
      message.style.display = "none";
    });
  </script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=UTF-8"
    }
  });
}
