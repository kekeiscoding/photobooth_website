import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from './worker/api.js';
import { d1Adapter } from './local-db.mjs';
import { assetHeaders, loadAssets } from './assets.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const data = process.env.PHOTOBOOTH_DATA_DIR || path.join(root, '.data');
const photos = path.join(data, 'photos');
await fs.mkdir(photos, { recursive: true });
const sqlite = new DatabaseSync(path.join(data, 'photobooth.sqlite'));
sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;');
sqlite.exec(await fs.readFile(path.join(root, 'schema.sql'), 'utf8'));

const env = {
  DB: d1Adapter(sqlite),
  BUCKET: {
    async put(key, bytes) {
      const destination = path.join(photos, key);
      await fs.mkdir(path.dirname(destination), { recursive: true });
      await fs.writeFile(destination, bytes);
    },
    async get(key) {
      try {
        return { body: await fs.readFile(path.join(photos, key)) };
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
    async delete(key) {
      await fs.unlink(path.join(photos, key)).catch(() => {});
    },
  },
};

const port = Number(process.env.PORT || 4173);
const host = '127.0.0.1';
const assets = await loadAssets();

async function requestBody(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > 9_000_000) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function respond(req) {
  const url = new URL(req.url, 'http://' + req.headers.host);
  const readOnly = req.method === 'GET' || req.method === 'HEAD';
  if (url.pathname.startsWith('/api/')) {
    const body = readOnly ? undefined : await requestBody(req);
    if (body === null) return Response.json({ error: 'Request too large.' }, { status: 413 });
    return handleApi(new Request(url, { method: req.method, headers: req.headers, body }), env);
  }

  const asset = assets[url.pathname === '/' ? '/index.html' : url.pathname];
  if (!readOnly || !asset) return new Response('Not found', { status: 404 });
  const body = asset.binary ? Buffer.from(asset.body, 'base64') : asset.body;
  return new Response(req.method === 'HEAD' ? null : body, {
    headers: { ...assetHeaders, 'Content-Type': asset.type },
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const response = await respond(req);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Could not complete the request.' }));
  }
});
server.listen(port, host, () => console.log('Click & Keep ready at http://' + host + ':' + port));
process.on('SIGINT', () => server.close(() => { sqlite.close(); process.exit(0); }));
