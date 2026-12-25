const fs = require('node:fs');
const path = require('node:path');

// The deployment excludes node_modules, including Expo's static font directory.
const root = path.join(__dirname, 'public');
const source = path.join(root, 'assets', 'node_modules');
const fonts = fs.readdirSync(source, { recursive: true }).filter(name => name.endsWith('.ttf'));
if (!fonts.length) throw new Error('Export the Expo web app before preparing fonts.');
for (const name of fonts) {
  const destination = path.join(root, 'fonts', name);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(path.join(source, name), destination);
}
console.log('Prepared', fonts.length, 'fonts for Vercel.');
