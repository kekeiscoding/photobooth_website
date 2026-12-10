import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import fs from 'node:fs/promises';import {handleApi} from '../worker/api.js';import {d1Adapter} from '../local-db.mjs';
const db=new DatabaseSync(':memory:');db.exec(await fs.readFile(new URL('../schema.sql',import.meta.url),'utf8'));const images=new Map();const env={DB:d1Adapter(db),BUCKET:{put:async(k,v)=>images.set(k,v),get:async k=>images.has(k)?{body:images.get(k)}:null,delete:async k=>images.delete(k)}};
async function call(path,{method='GET',body,cookie,origin='https://test.example'}={}){const headers={'Content-Type':'application/json',Origin:origin};if(cookie)headers.Cookie=cookie;const r=await handleApi(new Request('https://test.example/api/'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),env);let data;if(r.headers.get('Content-Type')?.includes('application/json'))data=await r.json();return {r,data,cookie:r.headers.get('Set-Cookie')?.split(';')[0]}}
let alice,bob,id;
test('anonymous users cannot read history',async()=>{assert.equal((await call('strips')).r.status,401);assert.equal((await call('me')).data.user,null)});
test('registration persists a salted hash and secure cookie',async()=>{const a=await call('register',{method:'POST',body:{name:'Alice',email:'Alice@example.com',password:'correct horse battery'}});assert.equal(a.r.status,200);assert.match(a.r.headers.get('Set-Cookie'),/HttpOnly/);assert.match(a.r.headers.get('Set-Cookie'),/Secure/);alice=a.cookie;const row=db.prepare('SELECT * FROM users WHERE email=?').get('alice@example.com');assert.equal(row.name,'Alice');assert.notEqual(row.password_hash,'correct horse battery');assert.equal(row.password_hash.length,64);assert.equal((await call('me',{cookie:alice})).data.user.name,'Alice')});
test('duplicate emails and invalid credentials are rejected',async()=>{assert.equal((await call('register',{method:'POST',body:{name:'Other',email:'alice@example.com',password:'another password'}})).r.status,409);assert.equal((await call('login',{method:'POST',body:{email:'alice@example.com',password:'wrong password'}})).r.status,401);assert.equal((await call('register',{method:'POST',body:{name:'X',email:'bad',password:'short'}})).r.status,400)});
test('cross-origin writes are blocked',async()=>{assert.equal((await call('logout',{method:'POST',cookie:alice,origin:'https://evil.example'})).r.status,403)});
test('save a strip and return only owner history',async()=>{const b=await call('register',{method:'POST',body:{name:'Bob',email:'bob@example.com',password:'another secure password'}});bob=b.cookie;const bytes=Buffer.alloc(24);Buffer.from('89504e470d0a1a0a','hex').copy(bytes);bytes.writeUInt32BE(600,16);bytes.writeUInt32BE(1800,20);const saved=await call('strips',{method:'POST',cookie:alice,body:{image:'data:image/png;base64,'+bytes.toString('base64'),theme:'classic',caption:'A day worth keeping'}});assert.equal(saved.r.status,201);id=saved.data.strip.id;assert.equal((await call('strips',{cookie:alice})).data.strips.length,1);assert.equal((await call('strips',{cookie:bob})).data.strips.length,0);assert.equal((await call('strips/'+id+'/image',{cookie:alice})).r.status,200);assert.equal((await call('strips/'+id+'/image',{cookie:bob})).r.status,404)});
test('invalid uploads are rejected',async()=>{assert.equal((await call('strips',{method:'POST',cookie:alice,body:{image:'data:image/png;base64,AAAA',theme:'classic',caption:'x'}})).r.status,400)});
test('sessions survive log in and are invalidated on logout',async()=>{const login=await call('login',{method:'POST',body:{email:'alice@example.com',password:'correct horse battery'}});assert.equal(login.r.status,200);assert.equal((await call('strips',{cookie:login.cookie})).data.strips.length,1);assert.equal((await call('logout',{method:'POST',cookie:login.cookie})).r.status,200);assert.equal((await call('strips',{cookie:login.cookie})).r.status,401)});
test('failed sign-in attempts are rate limited',async()=>{for(let i=0;i<10;i++)await call('login',{method:'POST',body:{email:'unknown@example.com',password:'wrong password'}});assert.equal((await call('login',{method:'POST',body:{email:'unknown@example.com',password:'wrong password'}})).r.status,429)});

test('browser multipart uploads preserve the PNG and history date', async () => {
  const bytes = Buffer.alloc(24);
  Buffer.from('89504e470d0a1a0a', 'hex').copy(bytes);
  bytes.writeUInt32BE(600, 16);
  bytes.writeUInt32BE(1800, 20);

  const body = new FormData();
  body.set('image', new Blob([bytes], { type: 'image/png' }), 'strip.png');
  body.set('theme', 'midnight');
  body.set('caption', 'Browser upload');
  const request = new Request('https://test.example/api/photobooth?_photobooth_route=strips', {
    method: 'POST',
    headers: { Origin: 'https://test.example', Cookie: alice },
    body,
  });
  const response = await handleApi(request, env, '/api/strips');
  assert.equal(response.status, 201);
  const { strip } = await response.json();
  const list = await call('strips', { cookie: alice });
  assert.equal(list.data.strips.find(item => item.id === strip.id).createdAt, strip.createdAt);
  const original = await call('strips/' + strip.id + '/image', { cookie: alice });
  assert.deepEqual(Buffer.from(await original.r.arrayBuffer()), bytes);
});

test('Vercel initializes the Neon driver when a database URL is set', async t => {
  const previous = process.env.DATABASE_URL;
  t.after(() => {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  });
  process.env.DATABASE_URL = 'postgresql://placeholder:placeholder@example.neon.tech/main';
  const { default: vercel } = await import('../api/photobooth.mjs');
  // Anonymous session checks initialize the driver without making a network request.
  const response = await vercel.fetch(new Request('https://test.example/api/me'));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { user: null });
});

test('only the owner can remove a strip and its saved image', async () => {
  const before = db.prepare('SELECT storage_key FROM strips WHERE id=?').get(id);
  assert.ok(before);
  assert.ok(images.has(before.storage_key));

  assert.equal((await call('strips/'+id, {method:'DELETE'})).r.status, 401);
  assert.equal((await call('strips/'+id, {method:'DELETE',cookie:bob})).r.status, 404);
  assert.equal((await call('strips/'+id, {method:'DELETE',cookie:alice,origin:'https://other.example'})).r.status, 403);
  assert.equal((await call('strips/'+id+'/image', {cookie:alice})).r.status, 200);

  assert.equal((await call('strips/'+id, {method:'DELETE',cookie:alice})).r.status, 200);
  const { data } = await call('strips', {cookie:alice});
  assert.ok(data.strips.length > 0, 'other strips stay in history');
  assert.ok(data.strips.every(strip => strip.id !== id));
  assert.equal((await call('strips/'+id+'/image', {cookie:alice})).r.status, 404);
  assert.equal((await call('strips/'+id, {method:'DELETE',cookie:alice})).r.status, 404);
  assert.equal(images.has(before.storage_key), false);
});

test('native clients use an origin-scoped session and can delete only their account', async () => {
  const apiOrigin = 'https://test.example';
  const nativeOrigin = 'capacitor://mobile.click-and-keep.localhost';
  const otherOrigin = 'https://other.example';
  const send = (name, { method = 'GET', origin = nativeOrigin, token, body } = {}) => handleApi(
    new Request(apiOrigin + '/api/' + name, {
      method,
      headers: {
        Origin: origin,
        ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    }), env);
  const preflight = await send('register', { method: 'OPTIONS' });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), nativeOrigin);
  assert.equal((await send('register', { method: 'OPTIONS', origin: otherOrigin })).status, 403);
  const password = 'mobile-fixture-password';
  const registration = await send('register', { method: 'POST', body: { name: 'Mobile', email: 'mobile@example.com', password } });
  assert.equal(registration.status, 200);
  assert.equal(registration.headers.get('Set-Cookie'), null);
  const { token, user } = await registration.json();
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal((await (await send('me', { token })).json()).user.id, user.id);
  assert.equal((await (await send('me', { token, origin: otherOrigin })).json()).user, null);

  const bytes = Buffer.alloc(24);
  Buffer.from('89504e470d0a1a0a','hex').copy(bytes);
  bytes.writeUInt32BE(600,16);
  bytes.writeUInt32BE(1800,20);
  const body = new FormData();
  body.set('image', new Blob([bytes], { type: 'image/png' }), 'mobile.png');
  body.set('theme', 'classic');
  body.set('caption', 'Mobile photo');
  const saved = await send('strips', { method: 'POST', token, body });
  assert.equal(saved.status, 201);
  const { strip } = await saved.json();
  const image = await send('strips/' + strip.id + '/image', { token });
  assert.equal(image.headers.get('Access-Control-Allow-Origin'), nativeOrigin);
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), bytes);
  assert.equal((await send('account', { method: 'DELETE', token, body: { password: 'wrong' } })).status, 403);
  assert.equal((await send('account', { method: 'DELETE', token, origin: otherOrigin, body: { password } })).status, 403);
  assert.equal((await send('account', { method: 'DELETE', token, body: { password } })).status, 200);
  assert.equal((await send('strips', { token })).status, 401);
  assert.equal(db.prepare('SELECT id FROM users WHERE id=?').get(user.id), undefined);
  assert.equal(db.prepare('SELECT id FROM strips WHERE id=?').get(strip.id), undefined);
  assert.equal(images.has(user.id + '/' + strip.id + '.png'), false);
  assert.ok(db.prepare('SELECT id FROM users WHERE email=?').get('alice@example.com'));
});
