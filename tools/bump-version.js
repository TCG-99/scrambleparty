// usage: node tools/bump-version.js [x.y.z]   (no argument = bump the patch number)
// Updates version.json and version.js together. Open tabs that still run the old version will show a "reload" notice.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const cur = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).version;
const next = process.argv[2] || cur.replace(/(\d+)$/, (n) => String(+n + 1));
fs.writeFileSync(path.join(root, 'version.json'), JSON.stringify({ version: next }) + '\n');
fs.writeFileSync(path.join(root, 'version.js'), "/* This build's version. Keep in step with version.json (run `node tools/bump-version.js [x.y.z]` before publishing). */\nwindow.UCH = window.UCH || {}; window.UCH.VERSION = '" + next + "';\n");
console.log(cur + ' -> ' + next);
