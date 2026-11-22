// Inlines src/js/*.js (in filename order) into src/template.html -> index.html
// Usage: node build.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, 'src', 'js');
const js = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort()
  .map(f => `// ===== ${f} =====\n` + fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const html = fs.readFileSync(path.join(__dirname, 'src', 'template.html'), 'utf8').replace('/*__JS__*/', () => js);
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('built index.html', (html.length / 1024).toFixed(1) + ' KB');
