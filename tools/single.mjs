// Gói toàn bộ game vào một file HTML, mở trực tiếp bằng trình duyệt.
import { build } from 'vite';
import fs from 'node:fs';
await build({ configFile: false, base: './', logLevel: 'error', build: { outDir: 'dist-single', assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, rollupOptions: { output: { inlineDynamicImports: true } } } });
let html = fs.readFileSync('dist-single/index.html', 'utf8');
const read = (p) => fs.readFileSync('dist-single/' + p.replace('./', ''), 'utf8');
let js = '';
html = html.replace(/<script type="module" crossorigin src="(.+?)"><\/script>/, (_, p) => { js = read(p).replace(/<\/script/g, '<\\/script'); return ''; });
html = html.replace(/<link rel="stylesheet" crossorigin href="(.+?)">/, (_, p) => `<style>${read(p)}</style>`);
html = html.replace('</body>', () => `<script type="module">${js}</script>\n</body>`);
fs.writeFileSync('nghe-an-taxi.html', html);
fs.rmSync('dist-single', { recursive: true });
console.log('nghe-an-taxi.html', (html.length / 1e6).toFixed(2), 'MB');
