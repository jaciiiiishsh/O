// scripts/inject-bridge.js — copia index.html a www/ e inserta el puente nativo.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const www = path.join(root, 'www');
fs.mkdirSync(www, { recursive: true });
const rootHtml = path.join(root, 'index.html');
const htmlPath = path.join(www, 'index.html');
if (fs.existsSync(rootHtml)) fs.copyFileSync(rootHtml, htmlPath);

const bridge = `/* Verde · puente nativo para iOS (Capacitor)
   WKWebView ignora <a download>, así que interceptamos esos clics y
   guardamos el archivo con Filesystem + hoja de compartir de iOS
   (ahí aparece "Guardar video" / "Guardar imagen" / "Guardar en Archivos"). */
(function () {
  var cap = window.Capacitor;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;
  var P = cap.Plugins || {};
  if (!P.Filesystem || !P.Share) return;

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onloadend = function () { resolve(String(r.result).split(',')[1] || ''); };
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  async function saveAndShare(href, name) {
    var blob = await (await fetch(href)).blob();
    var data = await blobToBase64(blob);
    var file = await P.Filesystem.writeFile({
      path: name,
      data: data,
      directory: 'CACHE'
    });
    await P.Share.share({ title: name, url: file.uri });
  }

  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var a = this;
    if (a.hasAttribute('download') && a.href) {
      var name = a.getAttribute('download') || 'verde-archivo';
      saveAndShare(a.href, name).catch(function (e) {
        if (e && /cancel/i.test(String(e.message || e))) return;
        alert('No se pudo guardar el archivo: ' + (e && e.message ? e.message : e));
      });
      return;
    }
    return origClick.apply(a, arguments);
  };
})();
`;
let html = fs.readFileSync(htmlPath, 'utf8');
const start = '<!-- verde-bridge:start -->';
const end = '<!-- verde-bridge:end -->';
const block = `${start}\n<script src="capacitor.js"></script>\n<script>\n${bridge}\n</script>\n${end}`;
const re = new RegExp(start + '[\\s\\S]*?' + end);
if (re.test(html)) html = html.replace(re, () => block);
else html = html.replace('</head>', () => block + '\n</head>');
fs.writeFileSync(htmlPath, html);
console.log('Listo: www/index.html con puente nativo');
