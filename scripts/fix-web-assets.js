// Cloudflare Pages does not upload folders named "node_modules", but the Expo
// web export keeps fonts under dist/assets/node_modules/... This moves them to
// dist/assets/vendor/... and updates the references in the built files.
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const from = path.join(dist, 'assets', 'node_modules');
const to = path.join(dist, 'assets', 'vendor');

if (fs.existsSync(from)) {
  fs.renameSync(from, to);
  const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      return e.isDirectory() ? walk(p) : [p];
    });
  for (const file of walk(dist).filter((f) => /\.(js|html|css|json)$/.test(f))) {
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('assets/node_modules/')) {
      fs.writeFileSync(file, text.split('assets/node_modules/').join('assets/vendor/'));
    }
  }
  console.log('Moved web assets out of node_modules for Cloudflare Pages.');
}
