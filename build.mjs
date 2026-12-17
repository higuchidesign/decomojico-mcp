// catalog.json と guide.md を、Worker が読み込める JS に変換する（node build.mjs）
import fs from 'node:fs';
const cat = fs.readFileSync(new URL('./src/catalog.json', import.meta.url), 'utf8');
fs.writeFileSync(new URL('./src/catalog.js', import.meta.url), 'export default ' + cat + ';\n');
const md = fs.readFileSync(new URL('./src/guide.md', import.meta.url), 'utf8');
fs.writeFileSync(new URL('./src/guide.js', import.meta.url), 'export default ' + JSON.stringify(md) + ';\n');
console.log('ok');
