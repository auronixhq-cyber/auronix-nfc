
export async function onRequest(context) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AURONIX NFC - Find Your Shop</title>
<style>
body{margin:0;background:#101010;color:#fff;font-family:Arial,sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh;padding:20px;box-sizing:border-box}
.panel{width:100%;max-width:390px;text-align:center;background:#1b1b1b;border:1px solid #b89548;border-radius:18px;padding:28px 22px;box-sizing:border-box}
h1{color:#d8b45c;letter-spacing:2px}
.tag{color:#c9a75b;letter-spacing:3px;font-size:12px}
input,button{width:100%;padding:15px;margin-top:15px;border-radius:9px;box-sizing:border-box;font-size:16px}
input{background:#292929;color:white;border:1px solid #777;text-align:center;text-transform:uppercase}
button{background:#d4ad55;color:#111;border:0;font-weight:bold}
#message{color:#ffcc77;margin-top:16px}
</style>
</head>
<body>
<div class="panel">
<h1>AURONIX NFC</h1>
<div class="tag">TAP. CONNECT. GROW.</div>
<h2>Find Your Shop</h2>
<p>Enter the unique code printed below the QR code on your card.</p>
<form id="shopForm">
<input id="shopCode" placeholder="ENTER SHOP CODE" required maxlength="30">
<button type="submit">OPEN SHOP</button>
</form>
<div id="message"></div>
</div>
<script>
document.getElementById('shopForm').addEventListener('submit',function(e){
 e.preventDefault();
 const code=document.getElementById('shopCode').value.trim().toUpperCase();
 if(!code){return;}
 window.location.href='/c/'+encodeURIComponent(code);
});
</script>
</body>
</html>`;
  return new Response(html, {
    headers: { "Content-Type": "text/html;charset=UTF-8" }
  });
}
