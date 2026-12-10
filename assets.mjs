import fs from 'node:fs/promises';

export const assetTypes = {
  '/index.html': 'text/html; charset=utf-8',
  '/style.css': 'text/css; charset=utf-8',
  '/app.js': 'text/javascript; charset=utf-8',
  '/platform.js': 'text/javascript; charset=utf-8',
  '/privacy.html': 'text/html; charset=utf-8',
  '/strips.js': 'text/javascript; charset=utf-8',
  '/themes/doomsday.jpg': 'image/jpeg',
  '/themes/hogwarts.webp': 'image/webp',
  '/themes/hogwarts-crest.webp': 'image/webp',
  '/themes/avengers-mark.svg': 'image/svg+xml',
  '/themes/potter-mark.svg': 'image/svg+xml',
  '/fonts/bangers.woff2': 'font/woff2',
  '/fonts/bodonimoda.woff2': 'font/woff2',
  '/fonts/cinzeldecorative.woff2': 'font/woff2',
  '/brand-logo.png': 'image/png',
  '/click-keep-icon.png': 'image/png',
  '/fonts/bricolage-grotesque.woff2': 'font/woff2',
  '/fonts/space-grotesk.woff2': 'font/woff2',
  '/fonts/space-mono.woff2': 'font/woff2',
};

export const assetHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'camera=(self), microphone=()',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com",
};

export async function loadAssets() {
  const entries = await Promise.all(Object.entries(assetTypes).map(async ([url, type]) => {
    const bytes = await fs.readFile(new URL('./public' + url, import.meta.url));
    const binary = type.startsWith('font/') || type.startsWith('image/');
    return [url, { type, binary, body: bytes.toString(binary ? 'base64' : 'utf8') }];
  }));
  return Object.fromEntries(entries);
}
