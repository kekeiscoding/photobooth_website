import { cp, mkdir, stat } from 'node:fs/promises';

await Promise.all(['index.html', 'app.js', 'strips.js', 'themes', 'style.css', 'camera-logo.jpg', 'favicon.png', 'fonts'].map(name => stat('public/' + name)));
await mkdir('dist/site', { recursive: true });
await cp('public', 'dist/site', { recursive: true });
console.log('Built static photobooth and bundled site assets.');
