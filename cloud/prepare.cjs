const fs = require('node:fs');
const path = require('node:path');
const { routes } = require('../mobile/src/route');
const target = path.join(__dirname, 'generated');
fs.mkdirSync(target, { recursive: true });
const initial = routes.map(({ number, busId, stops }) => ({ number, busId, stops }));
fs.writeFileSync(path.join(target, 'routes.json'), JSON.stringify(initial));
fs.copyFileSync(require.resolve('../backend/routeRules'), path.join(target, 'routeRules.js'));
