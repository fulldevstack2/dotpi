// Renders the social card and the apple touch icon from the same mark the site
// uses, so the brand cannot drift between the page and the previews.
import puppeteer from 'puppeteer-core';
import {readFileSync, writeFileSync} from 'node:fs';

const OUT = 'endless';
const MARK = `<svg viewBox="0 0 132 72" class="glyph"><circle cx="18" cy="51" r="13"/><path d="M44 8h82v11H44z M58 19h16l-10 45h-16z M96 19h16v45H96z"/></svg>`;

const card = `<!doctype html><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap">
<style>
  *{margin:0;box-sizing:border-box}
  body{
    width:1200px;height:630px;overflow:hidden;position:relative;
    background:#04050a;color:#eef1f8;
    font-family:'Space Grotesk',system-ui,sans-serif;
    display:flex;flex-direction:column;justify-content:space-between;
    padding:74px 78px;
  }
  /* The ring, edge-on, sweeping out of the right of the frame. */
  .ring{
    position:absolute;right:-330px;top:50%;width:1020px;height:1020px;
    transform:translateY(-50%) rotateX(74deg);transform-style:preserve-3d;
    border:1.5px solid #5ff0d42e;border-radius:50%;
  }
  .ring::after{
    content:'';position:absolute;inset:-2px;border-radius:50%;
    border:1.5px solid transparent;
    border-top-color:#5ff0d4;border-right-color:#5ff0d4a8;
  }
  .glow{
    position:absolute;inset:0;
    background:radial-gradient(760px 520px at 74% 46%,#0d2a3d99,#04050a00 70%);
  }
  .row{position:relative;display:flex;align-items:center;gap:16px}
  .glyph{height:38px;width:auto;overflow:visible}
  .glyph circle{fill:#5ff0d4}
  .glyph path{fill:#eef1f8}
  .word{font-size:40px;font-weight:600;letter-spacing:-.04em}
  h1{
    position:relative;font-size:112px;font-weight:500;line-height:.92;
    letter-spacing:-.05em;max-width:15ch;
  }
  h1 em{font-style:normal;font-weight:400;color:#5ff0d4}
  .foot{
    position:relative;display:flex;justify-content:space-between;align-items:baseline;
    font-family:'JetBrains Mono',monospace;font-size:19px;color:#5a6680;
  }
  .foot b{font-weight:500;color:#98a4bd}
</style>
<div class="glow"></div><div class="ring"></div>
<div class="row">${MARK}<span class="word">dotpi</span></div>
<h1>The fee <em>buys</em> the pool.</h1>
<div class="foot"><span>Protocol&#8209;owned liquidity</span><b>fulldevstack2.github.io/dotpi</b></div>`;

const icon = `<!doctype html><meta charset="utf-8"><style>
  *{margin:0}html,body{width:180px;height:180px;overflow:hidden;background:transparent}
  img{width:180px;height:180px;display:block}
</style><img src="data:image/svg+xml;base64,${Buffer.from(readFileSync(`${OUT}/favicon.svg`)).toString('base64')}">`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--hide-scrollbars', '--force-device-scale-factor=1'],
});

const page = await browser.newPage();

await page.setViewport({width: 1200, height: 630, deviceScaleFactor: 1});
await page.setContent(card, {waitUntil: 'networkidle0'});
await page.evaluate(() => document.fonts.ready);
await new Promise(r => setTimeout(r, 400));
await page.screenshot({path: `${OUT}/og.png`});
console.log('wrote og.png 1200x630');

await page.setViewport({width: 180, height: 180, deviceScaleFactor: 1});
await page.setContent(icon, {waitUntil: 'load'});
await new Promise(r => setTimeout(r, 250));
await page.screenshot({path: `${OUT}/apple-touch-icon.png`, omitBackground: false});
console.log('wrote apple-touch-icon.png 180x180');

await browser.close();
