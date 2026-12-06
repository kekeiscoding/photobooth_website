import { cp, mkdir, stat } from 'node:fs/promises';

await Promise.all(['index.html', 'app.js', 'style.css', 'fonts'].map(name => stat('public/' + name)));
await mkdir('dist/site', { recursive: true });
await cp('public', 'dist/site', { recursive: true });
console.log('Built static photobooth and bundled font files.');
