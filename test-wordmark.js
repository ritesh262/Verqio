const fs = require('fs');
const html = `<!DOCTYPE html>
<html>
<head>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@600;700;800&display=swap" rel="stylesheet">
<style>
body { background: #08151f; color: #ffffff; font-family: 'Inter', sans-serif; padding: 40px; }
.brand { font-size: 24px; font-weight: 700; display: inline-flex; align-items: baseline; letter-spacing: -0.02em; }
.i-container { position: relative; display: inline-block; }
.i-dot {
  position: absolute;
  top: 0.08em;
  left: 50%;
  transform: translateX(-50%);
  width: 0.22em;
  height: 0.22em;
  border-radius: 50%;
  background-color: #10B981;
}
</style>
</head>
<body>
<div class="brand">
  <span>Verq</span><span class="i-container"><span>\u0131</span><span class="i-dot"></span></span><span>o</span>
</div>
</body>
</html>`;
fs.writeFileSync('test-wordmark.html', html);
console.log('Saved test-wordmark.html');
