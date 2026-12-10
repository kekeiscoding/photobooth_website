const encoder=new TextEncoder();const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));const sha=async value=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(value)));async function passwordHash(password,salt){const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:100000,hash:'SHA-256'},key,256))}function equal(a,b){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}const safeUser=u=>({id:u.id,name:u.name,email:u.email});const cookie=(token,maxAge,secure)=>'ck_session='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+maxAge+(secure?'; Secure':'');
const mobileOrigins = new Set([
  'capacitor://mobile.click-and-keep.localhost',
  'https://mobile.click-and-keep.localhost',
]);

function sessionToken(request, mobile) {
  if (mobile) return request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  return request.headers.get('Cookie')?.match(/(?:^|;\s*)ck_session=([a-f0-9]{64})/)?.[1];
}

async function currentUser(request,db,mobile){const token=sessionToken(request,mobile);if(!token)return null;return db.prepare('SELECT users.* FROM users JOIN sessions ON sessions.user_id=users.id WHERE sessions.token_hash=? AND sessions.expires_at>?').bind(await sha(token),Date.now()).first()}
export async function handleApi(request, env, path = new URL(request.url).pathname) {
  const origin = request.headers.get('Origin');
  const mobile = mobileOrigins.has(origin);
  if (request.method === 'OPTIONS') {
    if (!mobile) return json({ error: 'Invalid request origin.' }, 403);
    return new Response(null, { status: 204, headers: {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    } });
  }
  const response = await routeApi(request, env, path, mobile);
  if (!mobile) return response;
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', origin);
  headers.append('Vary', 'Origin');
  return new Response(response.body, { status: response.status, headers });
}

async function routeApi(request,env,path,mobile){const url=new URL(request.url);const db=env.DB;if(!db||!env.BUCKET)return json({error:'Storage is not configured. Please contact the site owner.'},503);try{if(!['GET','HEAD'].includes(request.method)){const origin=request.headers.get('Origin');if(origin!==url.origin&&!mobile)return json({error:'Invalid request origin.'},403);const contentType=request.headers.get('Content-Type')||'';const upload=path==='/api/strips'&&request.method==='POST'&&contentType.startsWith('multipart/form-data');if(!upload&&!contentType.startsWith('application/json'))return json({error:'Unsupported request format.'},415)}
const user=await currentUser(request,db,mobile);if(path==='/api/me'&&request.method==='GET')return json({user:user?safeUser(user):null});
if((path==='/api/register'||path==='/api/login')&&request.method==='POST'){const raw=await request.text();if(raw.length>10000)return json({error:'Request too large.'},413);const body=JSON.parse(raw);const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';const password=typeof body.password==='string'?body.password:'';if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||password.length<10||password.length>128)return json({error:'Enter a valid email and a password between 10 and 128 characters.'},400);const rateKey=await sha((request.headers.get('cf-connecting-ip')||request.headers.get('x-vercel-forwarded-for')||'unknown')+':'+email);const rate=await db.prepare('SELECT * FROM login_attempts WHERE key=?').bind(rateKey).first();if(rate&&rate.expires_at>Date.now()&&rate.attempts>=10)return json({error:'Too many attempts. Try again in 15 minutes.'},429);await db.prepare('INSERT INTO login_attempts (key,attempts,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN login_attempts.expires_at<? THEN 1 ELSE login_attempts.attempts+1 END,expires_at=CASE WHEN login_attempts.expires_at<? THEN excluded.expires_at ELSE login_attempts.expires_at END').bind(rateKey,Date.now()+900000,Date.now(),Date.now()).run();let account;if(path.endsWith('register')){const name=typeof body.name==='string'?body.name.trim():'';if(name.length<1||name.length>60)return json({error:'Please enter a name up to 60 characters.'},400);const existing=await db.prepare('SELECT id FROM users WHERE email=?').bind(email).first();if(existing)return json({error:'This email is already registered. Please log in.'},409);const salt=random(),hash=await passwordHash(password,salt);account={id:crypto.randomUUID(),name,email};try{await db.prepare('INSERT INTO users (id,name,email,password_hash,salt,created_at) VALUES (?,?,?,?,?,?)').bind(account.id,name,email,hash,salt,new Date().toISOString()).run()}catch(e){if(e?.code==='23505'||String(e).includes('UNIQUE'))return json({error:'This email is already registered.'},409);throw e}}else{account=await db.prepare('SELECT * FROM users WHERE email=?').bind(email).first();const salt=account?.salt||'0000000000000000000000000000000000000000000000000000000000000000';const hash=await passwordHash(password,salt);if(!account||!equal(hash,account.password_hash))return json({error:'Email or password is incorrect.'},401)}const token=random();await db.batch([db.prepare('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)').bind(await sha(token),account.id,Date.now()+604800000),db.prepare('DELETE FROM sessions WHERE expires_at<?').bind(Date.now()),db.prepare('DELETE FROM login_attempts WHERE key=? OR expires_at<?').bind(rateKey,Date.now())]);return mobile?json({user:safeUser(account),token}):json({user:safeUser(account)},200,{'Set-Cookie':cookie(token,604800,url.protocol==='https:')})}
if(!user)return json({error:'Please log in to access your memories.'},401);
if(path==='/api/logout'&&request.method==='POST'){const token=sessionToken(request,mobile);if(token)await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha(token)).run();return json({ok:true},200,mobile?{}:{'Set-Cookie':cookie('',0,url.protocol==='https:')})}
if (path === '/api/account' && request.method === 'DELETE') {
  const body = await request.text();
  if (body.length > 1000) return json({ error: 'Request too large.' }, 413);
  const { password } = JSON.parse(body);
  if (typeof password !== 'string' || password.length > 128 || !equal(await passwordHash(password, user.salt), user.password_hash)) {
    return json({ error: 'Your current password is incorrect.' }, 403);
  }
  const files = env.BUCKET.delete
    ? (await db.prepare('SELECT storage_key FROM strips WHERE user_id=?').bind(user.id).all()).results
    : [];
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id),
    db.prepare('DELETE FROM strips WHERE user_id=?').bind(user.id),
    db.prepare('DELETE FROM users WHERE id=?').bind(user.id),
  ]);
  await Promise.all(files.map(file => env.BUCKET.delete(file.storage_key)));
  return json({ ok: true }, 200, mobile ? {} : { 'Set-Cookie': cookie('', 0, url.protocol === 'https:') });
}
if(path==='/api/strips'&&request.method==='GET'){const result=await db.prepare('SELECT id,theme,caption,created_at AS "createdAt" FROM strips WHERE user_id=? ORDER BY created_at DESC').bind(user.id).all();return json({strips:result.results})}
if (path === '/api/strips' && request.method === 'POST') {
  const maxImageBytes = 4_400_000;
  const multipart = request.headers.get('Content-Type')?.startsWith('multipart/form-data');
  const limit = multipart ? maxImageBytes + 5_000 : 6_000_000;
  if (Number(request.headers.get('Content-Length')) > limit) {
    return json({ error: 'This strip is too large to save.' }, 413);
  }

  let theme, caption, bytes;
  if (multipart) {
    let form;
    try { form = await request.formData(); } catch { return json({ error: 'Invalid photo strip.' }, 400); }
    theme = form.get('theme');
    caption = form.get('caption');
    const file = form.get('image');
    if (!(file instanceof Blob) || file.type !== 'image/png') {
      return json({ error: 'Expected a PNG photo strip.' }, 400);
    }
    if (file.size > maxImageBytes) return json({ error: 'This strip is too large to save.' }, 413);
    bytes = new Uint8Array(await file.arrayBuffer());
  } else {
    const raw = await request.text();
    if (raw.length > limit) return json({ error: 'This strip is too large to save.' }, 413);
    const body = JSON.parse(raw);
    ({ theme, caption } = body);
    if (typeof body.image !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(body.image)) {
      return json({ error: 'Expected a PNG photo strip.' }, 400);
    }
    try {
      bytes = Uint8Array.from(atob(body.image.split(',')[1]), character => character.charCodeAt(0));
    } catch {
      return json({ error: 'Invalid PNG image.' }, 400);
    }
  }
  if (!['classic', 'avengers', 'potter', 'valentine', 'christmas', 'midnight'].includes(theme)
      || typeof caption !== 'string' || caption.length > 60) {
    return json({ error: 'Invalid photo strip.' }, 400);
  }
  if (bytes.length > maxImageBytes) return json({ error: 'This strip is too large to save.' }, 413);
  if (bytes.length < 24 || hex(bytes.subarray(0, 8)) !== '89504e470d0a1a0a') {
    return json({ error: 'Invalid PNG image.' }, 400);
  }
  const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (size.getUint32(16) !== 600 || size.getUint32(20) !== 1800) {
    return json({ error: 'Expected a four-photo strip image.' }, 400);
  }

  const id = crypto.randomUUID();
  const key = user.id + '/' + id + '.png';
  const createdAt = new Date().toISOString();
  const insert = db.prepare('INSERT INTO strips (id,user_id,theme,caption,created_at,storage_key) VALUES (?,?,?,?,?,?)')
    .bind(id, user.id, theme, caption, createdAt, key);
  if (env.storeStrip) {
    await env.storeStrip(insert, key, bytes);
  } else {
    await env.BUCKET.put(key, bytes, { httpMetadata: { contentType: 'image/png' } });
    try { await insert.run(); } catch (error) { await env.BUCKET.delete(key); throw error; }
  }
  return json({ strip: { id, theme, caption, createdAt } }, 201);
}
const removeMatch = path.match(/^\/api\/strips\/([a-f0-9-]+)$/);
if (removeMatch && request.method === 'DELETE') {
  const removed = await db.prepare('DELETE FROM strips WHERE id=? AND user_id=? RETURNING storage_key')
    .bind(removeMatch[1], user.id).first();
  if (!removed) return json({ error: 'Photo strip not found.' }, 404);
  // Postgres removes the image in the same transaction through its foreign key.
  // Local storage and R2 keep the image in a separate bucket.
  await env.BUCKET.delete?.(removed.storage_key);
  return json({ ok: true });
}
const match=path.match(/^\/api\/strips\/([a-f0-9-]+)\/image$/);if(match&&request.method==='GET'){const strip=await db.prepare('SELECT storage_key FROM strips WHERE id=? AND user_id=?').bind(match[1],user.id).first();if(!strip)return json({error:'Photo strip not found.'},404);const image=await env.BUCKET.get(strip.storage_key);if(!image)return json({error:'Photo strip not found.'},404);return new Response(image.body,{headers:{'Content-Type':'image/png','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})}return json({error:'Not found.'},404)}catch(error){console.error('Photobooth API error',error);return json({error:error instanceof SyntaxError?'Invalid request data.':'The server could not complete your request. Please try again.'},error instanceof SyntaxError?400:500)}}
