// Chụp mỗi cảnh một ảnh ngang và một ảnh dọc. Dùng: node tools/shot.mjs [--tech=on|off] [--scene=0..3] [--land]
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import fs from 'node:fs';

const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const chrome = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
const gpu = process.platform === 'darwin' ? ['--use-angle=metal'] : process.platform === 'win32' ? ['--use-angle=d3d11'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, protocolTimeout: 900000, args: [...gpu, '--ignore-gpu-blocklist', '--no-sandbox'] });
fs.mkdirSync('shots', { recursive: true });
const tech = arg.tech || 'on';
const sizes = [['ngang', 1280, 720], ['doc', 390, 844]].filter(([n]) => !('land' in arg) || n === 'ngang');
const scenes = arg.scene !== undefined ? arg.scene.split(',').map(Number) : [0, 1, 2, 3];
let errors = 0;
for (const [name, width, height] of sizes) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, isMobile: name === 'doc', hasTouch: name === 'doc' });
  page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type()) && !m.text().includes('GL Driver Message')) { errors++; console.log('[console]', m.text().slice(0, 1500)); } });
  page.on('pageerror', (e) => { errors++; console.log('[pageerror]', e.message); });
  await page.goto(`http://localhost:5199/?shot&tech=${tech}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game, { timeout: 600000 });
  for (const s of scenes) {
    await page.evaluate(([s, n]) => { window.__game.setScene(s); window.__game.step(n, 1 / 30, 8); }, [s, Number(arg.frames || 75)]);
    await page.screenshot({ path: `shots/canh${s + 1}-${name}-${tech}${arg.frames ? '-f' + arg.frames : ''}.png` });
    // fps: thời gian vẽ 4 khung liên tiếp
    const [fps, calls] = await page.evaluate(() => { const t = performance.now(); window.__game.step(4, 1 / 30, 4); return [4000 / (performance.now() - t), window.__game.calls]; });
    console.log(`cảnh ${s + 1} ${name}: ${fps.toFixed(1)} fps, ${calls} draw call/khung`);
  }
  await page.close();
}
console.log('lỗi/cảnh báo console:', errors);
await browser.close();
await server.close();
