import { platform } from './platform.js';
import { drawStrip, loadThemeArt, themes } from './strips.js';
const $=s=>document.querySelector(s);const $$=s=>[...document.querySelectorAll(s)];
let user=null,view='landing',register=false,stream=null,photos=[null,null,null,null],selected=null,theme=themes[0],mirrored=true,busy=false,history=[],savedSignature='',filmUrl=null,filmAbort=false,authGeneration=0;
let historyRevision=0, pendingStrip=null, thumbnailObserver;
const canvas=$('#strip');let themeArt={},themeReady=false,themeLoad=0;
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toast.timeout);toast.timeout=setTimeout(()=>$('#toast').classList.remove('visible'),4500)}
async function api(path,options={}){const response=await platform.request(path,{...options,headers:{...(options.body instanceof FormData?{}:{'Content-Type':'application/json'}),...options.headers}});const data=await response.json().catch(()=>({error:'The server returned an unexpected response.'}));if(!response.ok){if(response.status===401&&user){await resetAccount();showAuth()}throw new Error(data.error||'Something went wrong. Please try again.')}return data}
function showAuth(){if(!$('#auth-dialog').open)$('#auth-dialog').showModal()}
function showView(next){if(!user&&next!=='landing'){showAuth();return}view=next;$('#landing').hidden=next!=='landing';$('#studio').hidden=next!=='booth';$('#history').hidden=next!=='history';$$('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===next));if(next!=='booth')stopCamera();if(next==='history')loadHistory();window.scrollTo({top:0,behavior:'smooth'})}
function accountUI(){$('#manage-account').hidden=!user;const account=$('#account');account.replaceChildren();if(user){const name=document.createElement('span');name.textContent='Hi, '+user.name.split(' ')[0];const out=document.createElement('button');out.className='pill';out.textContent='Log out';out.onclick=async()=>{try{await api('logout',{method:'POST'});await resetAccount();toast('You’re logged out. See you soon.')}catch(e){toast(e.message)}};account.append(name,out)}else{const login=document.createElement('button');login.className='pill';login.textContent='Log in';login.onclick=showAuth;account.append(login)}}
async function resetAccount(){authGeneration++;await platform.forgetSession();$('#account-dialog').close();$('#remove-dialog').close();pendingStrip=null;filmAbort=true;stopCamera();user=null;history=[];photos=[null,null,null,null];selected=null;savedSignature='';$('#caption').value='';thumbnailObserver?.disconnect();$('#history-grid').replaceChildren();$('#history-count').textContent='';if(filmUrl)URL.revokeObjectURL(filmUrl);filmUrl=null;$('#film-preview').removeAttribute('src');$('#film-download').hidden=true;accountUI();showView('landing');renderShots();renderStrip()}
$('#start').onclick=()=>user?showView('booth'):showAuth();$('#login-open').onclick=showAuth;$('#empty-start').onclick=()=>showView('booth');$$('[data-tab]').forEach(b=>b.onclick=()=>showView(b.dataset.tab));$$('.brand').forEach(a=>a.onclick=e=>{e.preventDefault();showView(user?'booth':'landing')});$$('dialog .close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('#auth-toggle').onclick=()=>{register=!register;$('#auth-title').textContent=register?'Make yourself at home.':'Welcome back.';$('#auth-subtitle').textContent=register?'Create an account. Start your memory box.':'Log in to keep making memories.';$('#name-label').hidden=!register;$('#name').required=register;$('#password').autocomplete=register?'new-password':'current-password';$('#auth-submit').textContent=register?'Create my account':'Log in';$('#auth-question').textContent=register?'Already part of the picture?':'New around here?';$('#auth-toggle').textContent=register?'Log in':'Create an account';$('#auth-error').textContent=''};
const deleteRequested = new URLSearchParams(location.search).get('account') === 'delete';
const accountDialog = $('#account-dialog');
function openAccount() {
  if (!user) { showAuth(); return; }
  $('#delete-account-form').reset();
  $('#delete-account-error').textContent = '';
  accountDialog.showModal();
}
$('#manage-account').onclick = openAccount;
$('#delete-account-form').onsubmit = async event => {
  event.preventDefault();
  const button = $('#delete-account-submit');
  button.disabled = true;
  $('#delete-account-error').textContent = '';
  try {
    await api('account', { method: 'DELETE', body: JSON.stringify({ password: $('#delete-account-password').value }) });
    accountDialog.close();
    await resetAccount();
    toast('Your account and saved strips were deleted.');
  } catch (error) {
    $('#delete-account-error').textContent = error.message;
  } finally {
    button.disabled = false;
  }
};
const nativeBack = () => {
  const dialog = document.querySelector('dialog[open]');
  if (dialog) dialog.close();
  else if (view === 'history') showView('booth');
  else if (view === 'booth') showView('landing');
  else platform.exit();
};
$('#auth-form').onsubmit=async e=>{e.preventDefault();$('#auth-error').textContent='';$('#auth-submit').disabled=true;try{const data=await api(register?'register':'login',{method:'POST',body:JSON.stringify({name:$('#name').value,email:$('#email').value,password:$('#password').value})});await platform.rememberSession(data.token);user=data.user;authGeneration++;$('#password').value='';$('#auth-dialog').close();accountUI();showView('booth');await loadHistory();if(deleteRequested)openAccount();toast(register?'Your memory box is ready. Let’s make something.':'Welcome back. Let’s make a memory.')}catch(error){$('#auth-error').textContent=error.message}finally{$('#auth-submit').disabled=false}};
function stopCamera(){if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;$('#camera').srcObject=null;$('#camera-placeholder').hidden=false;$('#camera-status').textContent='Camera off';updateControls()}
$('#enable-camera').onclick=async()=>{if(platform.native){await captureNativePhoto();return}if(!navigator.mediaDevices?.getUserMedia){toast('Camera access needs HTTPS or localhost and a supported browser.');return}$('#enable-camera').disabled=true;try{const generation=authGeneration;const requested=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1280},height:{ideal:960},facingMode:'user'},audio:false});if(generation!==authGeneration||view!=='booth'){requested.getTracks().forEach(track=>track.stop());return}stream=requested;$('#camera').srcObject=stream;await $('#camera').play();$('#camera-placeholder').hidden=true;$('#camera-status').textContent='Camera ready';stream.getVideoTracks()[0].onended=()=>{stopCamera();toast('Your camera was disconnected. Enable it again to continue.')};updateControls()}catch(e){stopCamera();toast(e.name==='NotAllowedError'?'Camera permission was denied. Allow camera access in your browser settings, then try again.':e.name==='NotFoundError'?'No camera found. Connect a camera, then try again.':'Could not start your camera. Close other camera apps and try again.')}finally{$('#enable-camera').disabled=false}};
$('#mirror').onclick=()=>{mirrored=!mirrored;$('#camera').style.transform=mirrored?'scaleX(-1)':'none';$('#mirror').textContent=mirrored?'Mirror on':'Mirror off';$('#mirror').setAttribute('aria-pressed',String(mirrored))};$('#filter').onchange=()=>{$('#camera').style.filter=$('#filter').value};
function renderShots(){$('#shots').replaceChildren();photos.forEach((photo,index)=>{const b=document.createElement('button');b.className='shot'+(selected===index?' selected':'');b.disabled=busy;b.setAttribute('aria-label',photo?'Retake photo '+(index+1):'Photo '+(index+1)+' not yet taken');if(photo){const img=new Image();img.src=photo.src;img.alt='Captured photo '+(index+1);const text=document.createElement('span');text.className='retake';text.textContent='↻ Retake '+(index+1);b.append(img,text);b.onclick=()=>{selected=selected===index?null:index;renderShots();updateControls()}}else b.textContent=String(index+1).padStart(2,'0');$('#shots').append(b)});updateControls()}
function updateControls(){const count=photos.filter(Boolean).length;document.querySelector('#new-strip').hidden=count!==4 || busy;$('#capture').disabled=(!platform.native&&!stream)||busy||(count===4&&selected===null);$('#capture').innerHTML='<span>●</span> '+(selected!==null?'Retake photo '+(selected+1):'Take photo');$('#shot-status').textContent=busy?'Hold that pose…':selected!==null?'Retaking frame '+(selected+1)+'. The rest stay yours.':count===4?'Looking good. Your strip is ready.':'Ready when you are. '+count+' / 4 photos.';$('#save').disabled=count!==4||busy||!themeReady;$$('[data-export]').forEach(b=>b.disabled=count!==4||busy||!themeReady)}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
$('#capture').onclick=async()=>{if(platform.native){await captureNativePhoto();return}if(busy||!stream)return;const generation=authGeneration;const index=selected??photos.findIndex(p=>!p);if(index<0)return;busy=true;renderShots();try{for(let n=Number($('#timer').value);n>0;n--){$('#countdown').textContent=n;await wait(1000);if(!stream||generation!==authGeneration)throw new Error('Capture cancelled.')}$('#countdown').textContent='';const video=$('#camera');if(!video.videoWidth||!stream)throw new Error('Camera is still loading. Try again in a moment.');const frame=document.createElement('canvas');frame.width=800;frame.height=600;const fc=frame.getContext('2d');const sw=video.videoWidth,sh=video.videoHeight;const cropW=Math.min(sw,sh*4/3),cropH=cropW*3/4;fc.filter=$('#filter').value;if(mirrored){fc.translate(800,0);fc.scale(-1,1)}fc.drawImage(video,(sw-cropW)/2,(sh-cropH)/2,cropW,cropH,0,0,800,600);const img=await loadImage(frame.toDataURL('image/jpeg',.9));if(generation!==authGeneration)return;photos[index]=img;selected=null;savedSignature='';$('#camera').classList.remove('flash');void video.offsetWidth;$('#camera').classList.add('flash');renderStrip()}catch(e){toast(e.message)}finally{busy=false;$('#countdown').textContent='';renderShots()}};
document.querySelector('#new-strip').onclick=()=>{
  photos=[null,null,null,null];
  selected=null;
  savedSignature='';
  document.querySelector('#caption').value='';
  renderShots();
  renderStrip();
};
async function captureNativePhoto() {
  if (busy) return;
  const index = selected ?? photos.findIndex(photo => !photo);
  if (index < 0) return;
  const generation = authGeneration;
  busy = true;
  $('#enable-camera').disabled = true;
  renderShots();
  try {
    const source = await loadImage(await platform.capture());
    if (generation !== authGeneration || view !== 'booth') return;
    const frame = document.createElement('canvas');
    frame.width = 800;
    frame.height = 600;
    const context = frame.getContext('2d');
    const cropWidth = Math.min(source.naturalWidth, source.naturalHeight * 4 / 3);
    const cropHeight = cropWidth * 3 / 4;
    context.filter = $('#filter').value;
    if (mirrored) {
      context.translate(frame.width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(source, (source.naturalWidth - cropWidth) / 2, (source.naturalHeight - cropHeight) / 2,
      cropWidth, cropHeight, 0, 0, frame.width, frame.height);
    const photo = await loadImage(frame.toDataURL('image/jpeg', .9));
    if (generation !== authGeneration || view !== 'booth') return;
    photos[index] = photo;
    selected = null;
    savedSignature = '';
    renderStrip();
  } catch (error) {
    if (!/cancel/i.test(error.message)) toast(error.message || 'Could not open the camera.');
  } finally {
    busy = false;
    $('#enable-camera').disabled = false;
    renderShots();
  }
}

async function savedPhotoURL(id) {
  const path = 'strips/' + id + '/image';
  if (!platform.native) return '/api/' + path;
  const response = await platform.request(path);
  if (!response.ok) throw new Error('Could not load this photo strip.');
  return URL.createObjectURL(await response.blob());
}

async function loadSavedPhoto(id) {
  const url = await savedPhotoURL(id);
  try { return await loadImage(url); }
  finally { if (platform.native) URL.revokeObjectURL(url); }
}

function showSavedThumbnail(img, id) {
  if (!platform.native) {
    img.src = '/api/strips/' + id + '/image';
    return;
  }
  thumbnailObserver ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const thumbnail = entry.target;
      thumbnailObserver.unobserve(thumbnail);
      void (async () => {
        try {
          const url = await savedPhotoURL(thumbnail.dataset.stripId);
          try { thumbnail.src = url; await thumbnail.decode(); }
          finally { URL.revokeObjectURL(url); }
        } catch { /* Keep the alt label if the image cannot load. */ }
      })();
    }
  }, { rootMargin: '140px' });
  img.dataset.stripId = id;
  thumbnailObserver.observe(img);
}

function loadImage(src){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('A saved image could not be loaded. Please try again.'));img.src=src})}
function renderThemes() {
  for (const option of themes) {
    const button = document.createElement('button');
    button.className = 'theme';
    button.dataset.theme = option.id;
    button.style.setProperty('--theme-paper', option.bg);
    button.style.setProperty('--theme-ink', option.ink);
    button.style.setProperty('--theme-accent', option.accent);

    const tile = document.createElement('span');
    tile.className = 'theme-art';
    tile.setAttribute('aria-hidden', 'true');
    button.append(tile);
    if (option.logo) {
      button.classList.add('theme--wordmark');
      button.setAttribute('aria-label', option.name);
      const wordmark = new Image();
      wordmark.src = option.logo;
      wordmark.alt = '';
      tile.append(wordmark);
    } else {
      tile.textContent = { classic: '\u2733', valentine: '\u2661', christmas: '\u2726', midnight: '\u263e' }[option.id];
      const name = document.createElement('span');
      name.className = 'theme-name';
      name.textContent = option.name;
      button.append(name);
    }
    button.onclick = () => chooseTheme(option);
    $('#themes').append(button);
  }
}

async function chooseTheme(option) {
  if (theme === option && themeReady) return;
  const load = ++themeLoad;
  theme = option;
  themeReady = false;
  themeArt = {};
  savedSignature = '';
  for (const button of $$('.theme')) {
    const active = button.dataset.theme === option.id;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  const credit = $('#theme-credit');
  credit.hidden = !option.credit;
  if (option.credit) {
    $('#theme-photo-source').href = option.credit.source;
    $('#theme-photo-source').textContent = option.credit.author;
    $('#theme-photo-license').href = option.credit.licenseUrl;
    $('#theme-photo-license').textContent = option.credit.license;
  }
  renderStrip();
  updateControls();
  try {
    const art = await loadThemeArt(option);
    if (load !== themeLoad) return;
    themeArt = art;
    themeReady = true;
    renderStrip();
    updateControls();
  } catch (error) {
    if (load === themeLoad) toast(error.message + ' Select the theme again to retry.');
  }
}

function renderStrip() {
  drawStrip(canvas, { photos, theme, art: themeArt, caption: $('#caption').value.trim() });
}
$('#caption').oninput=()=>{savedSignature='';renderStrip()};
async function download(blob,name){if(platform.native)return platform.share(blob,name);const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
function canvasBlob(c,type='image/png',quality=.94){return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('Your browser could not create this image.')),type,quality))}
function pdfBlob(c){const raw=atob(c.toDataURL('image/jpeg',.94).split(',')[1]);const jpeg=Uint8Array.from(raw,c=>c.charCodeAt(0));const encoder=new TextEncoder();let chunks=[],offset=0,positions=[0];const append=s=>{const b=typeof s==='string'?encoder.encode(s):s;chunks.push(b);offset+=b.length};append('%PDF-1.4\n');const object=(id,body)=>{positions[id]=offset;append(id+' 0 obj\n'+body+'\nendobj\n')};object(1,'<< /Type /Catalog /Pages 2 0 R >>');object(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');object(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 216 648] /Resources << /XObject << /Photo 4 0 R >> >> /Contents 5 0 R >>');positions[4]=offset;append('4 0 obj\n<< /Type /XObject /Subtype /Image /Width '+c.width+' /Height '+c.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n');append(jpeg);append('\nendstream\nendobj\n');const stream='q\n216 0 0 648 0 0 cm\n/Photo Do\nQ\n';object(5,'<< /Length '+encoder.encode(stream).length+' >>\nstream\n'+stream+'endstream');const xref=offset;append('xref\n0 6\n0000000000 65535 f \n');for(let i=1;i<=5;i++)append(String(positions[i]).padStart(10,'0')+' 00000 n \n');append('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF');return new Blob(chunks,{type:'application/pdf'})}
async function exportCanvas(c,format,name){try{await download(format==='pdf'?pdfBlob(c):await canvasBlob(c,format==='jpg'?'image/jpeg':'image/png'),name+'.'+format)}catch(e){toast(e.message)}}
$$('[data-export]').forEach(b=>b.onclick=()=>exportCanvas(canvas,b.dataset.export,'click-keep-'+Date.now()));
$('#save').onclick=async()=>{if(photos.some(p=>!p)||!user||!themeReady)return;const signature=canvas.toDataURL('image/png');if(signature===savedSignature){toast('This strip is already in your history.');return}$('#save').disabled=true;const oldText=$('#save').textContent;$('#save').textContent='Keeping your memory…';try{const form=new FormData();form.append('theme',theme.id);form.append('caption',$('#caption').value.trim()||theme.footer);form.append('image',await canvasBlob(canvas),'photo-strip.png');await api('strips',{method:'POST',body:form});savedSignature=signature;await loadHistory();toast('A good time, safely kept in your history.')}catch(e){toast(e.message)}finally{$('#save').textContent=oldText;updateControls()}};
async function loadHistory() {
  const generation = authGeneration;
  const revision = ++historyRevision;
  try {
    const data = await api('strips');
    if (generation !== authGeneration || revision !== historyRevision) return;
    history = data.strips;
    renderHistory();
  } catch (error) {
    if (generation === authGeneration && revision === historyRevision) toast(error.message);
  }
}

function renderHistory() {
  $('#history-count').textContent = history.length ? '(' + history.length + ')' : '';
  $('#collection-count').textContent = history.length + ' keepsake' + (history.length === 1 ? '' : 's');
  $('#history-empty').hidden = history.length > 0;
  $('#film').disabled = !history.length;
  const grid = $('#history-grid');
  thumbnailObserver?.disconnect();
  grid.replaceChildren();
  const ordered = [...history].sort((a, b) => $('#sort').value === 'newest'
    ? b.createdAt.localeCompare(a.createdAt)
    : a.createdAt.localeCompare(b.createdAt));

  for (const strip of ordered) {
    const card = document.createElement('article');
    card.className = 'memory';
    const img = new Image();
    showSavedThumbnail(img, strip.id);
    img.alt = strip.caption;
    img.loading = 'lazy';
    const title = document.createElement('h3');
    title.textContent = strip.caption;
    const date = document.createElement('p');
    date.textContent = new Date(strip.createdAt).toLocaleDateString(undefined, {
      month: 'short', day: 'numeric', year: 'numeric',
    });
    const controls = document.createElement('div');
    controls.className = 'export-row';
    for (const format of ['png', 'jpg', 'pdf']) {
      const button = document.createElement('button');
      button.textContent = format.toUpperCase();
      button.setAttribute('aria-label', 'Download ' + strip.caption + ' as ' + format.toUpperCase());
      button.onclick = async () => {
        button.disabled = true;
        try {
          const image = await loadSavedPhoto(strip.id);
          const copy = document.createElement('canvas');
          copy.width = image.width;
          copy.height = image.height;
          copy.getContext('2d').drawImage(image, 0, 0);
          await exportCanvas(copy, format, 'click-keep-' + strip.id);
        } catch (error) {
          toast(error.message);
        } finally {
          button.disabled = false;
        }
      };
      controls.append(button);
    }
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'text-button remove-strip';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove ' + strip.caption);
    remove.onclick = () => {
      pendingStrip = strip;
      $('#remove-caption').textContent = 'Remove "' + strip.caption + '" from your history?';
      $('#remove-error').textContent = '';
      $('#remove-dialog').showModal();
    };
    card.append(img, title, date, controls, remove);
    grid.append(card);
  }
}
$('#sort').onchange = renderHistory;

const removeDialog = $('#remove-dialog');
const confirmRemove = $('#confirm-remove');
const cancelRemove = $('#cancel-remove');
cancelRemove.onclick = () => removeDialog.close();
removeDialog.addEventListener('cancel', event => {
  if (confirmRemove.disabled) event.preventDefault();
});
confirmRemove.onclick = async () => {
  if (!pendingStrip || confirmRemove.disabled) return;
  const { id } = pendingStrip;
  const generation = authGeneration;
  confirmRemove.disabled = cancelRemove.disabled = true;
  $('#remove-error').textContent = '';
  try {
    await api('strips/' + id, { method: 'DELETE' });
    if (generation !== authGeneration) return;
    historyRevision++;
    history = history.filter(strip => strip.id !== id);
    pendingStrip = null;
    removeDialog.close();
    renderHistory();
    $('#collection-count').focus();
    toast('Photo strip removed.');
  } catch (error) {
    if (generation === authGeneration) $('#remove-error').textContent = error.message;
  } finally {
    confirmRemove.disabled = cancelRemove.disabled = false;
  }
};

$('#film-dialog').addEventListener('close',()=>{filmAbort=true;$('#film-preview').pause()});
$('#film').onclick=async()=>{if(!history.length)return;if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){toast('Film export is unavailable in this browser. Try current Chrome, Edge or Firefox.');return}filmAbort=false;$('#film-dialog').showModal();$('#film-download').hidden=true;$('#film-preview').removeAttribute('src');$('#film-status').textContent='Preparing '+history.length+' memories…';$('#film').disabled=true;let rec,recordStream;try{const types=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/mp4','video/webm'];const mime=types.find(t=>MediaRecorder.isTypeSupported(t));if(!mime)throw new Error('This browser cannot encode a video. Please use Chrome or Edge.');const c=document.createElement('canvas');c.width=720;c.height=1280;const fc=c.getContext('2d');recordStream=c.captureStream(30);rec=new MediaRecorder(recordStream,{mimeType:mime,videoBitsPerSecond:3500000});const parts=[];rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};const finish=new Promise((resolve,reject)=>{rec.onstop=()=>resolve(new Blob(parts,{type:mime}));rec.onerror=()=>reject(new Error('Video encoding failed. Please try again.'))});const ordered=[...history].sort((a,b)=>a.createdAt.localeCompare(b.createdAt));rec.start(250);for(let i=0;i<ordered.length;i++){if(filmAbort)break;const image=await loadSavedPhoto(ordered[i].id);$('#film-status').textContent='Making your film: '+(i+1)+' / '+ordered.length+'. Keep this tab open.';const start=performance.now();while(performance.now()-start<2600){if(filmAbort)break;const progress=Math.min((performance.now()-start)/2600,1);fc.fillStyle='#171c1b';fc.fillRect(0,0,720,1280);const glow=fc.createRadialGradient(360,550,20,360,550,700);glow.addColorStop(0,'#3b4d43');glow.addColorStop(1,'#171c1b');fc.fillStyle=glow;fc.fillRect(0,0,720,1280);fc.fillStyle='#eeeee3';fc.textAlign='center';fc.font='18px Space Mono, monospace';fc.fillText('C L I C K  &  K E E P',360,62);const h=1030+progress*35,w=h*image.width/image.height;fc.save();fc.translate(360,620);fc.rotate((progress-.5)*.035);fc.drawImage(image,-w/2,-h/2,w,h);fc.restore();fc.fillStyle='#eeeee3';fc.font='16px Space Mono, monospace';fc.fillText(new Date(ordered[i].createdAt).toLocaleDateString(),360,1200);fc.fillText((i+1)+' / '+ordered.length+'   •   A LITTLE MOMENT, FOREVER.',360,1240);await wait(33)}}rec.stop();const blob=await finish;if(filmAbort)return;if(filmUrl)URL.revokeObjectURL(filmUrl);filmUrl=URL.createObjectURL(blob);$('#film-preview').src=filmUrl;const link=$('#film-download');link.href=filmUrl;link.download='click-keep-memory-film.'+(mime.startsWith('video/mp4')?'mp4':'webm');link.hidden=false;if(platform.native){link.textContent='Save or share film';link.onclick=async event=>{event.preventDefault();try{await download(blob,link.download)}catch(error){toast(error.message)}}}$('#film-status').textContent='Your '+ordered.length+' memories, together in one film.'}catch(e){if(!filmAbort)$('#film-status').textContent=e.message}finally{if(rec?.state==='recording')rec.stop();recordStream?.getTracks().forEach(t=>t.stop());$('#film').disabled=!history.length}};
window.addEventListener('pagehide',()=>{filmAbort=true;stopCamera()});renderThemes();renderShots();chooseTheme(theme);platform.initialize(nativeBack).then(() => {
  if (platform.native) {
    $('#enable-camera').textContent = 'Open phone camera';
    $('#camera-status').textContent = 'Phone camera';
    $('#timer').closest('label').hidden = true;
  }
  return api('me');
}).then(async data => {
  user = data.user;
  if (!user) await platform.forgetSession();
  accountUI();
  if (user) {
    showView('booth');
    await loadHistory();
    if (deleteRequested) openAccount();
  } else if (deleteRequested) showAuth();
}).catch(error => toast(error.message || 'Check your internet connection and try again.'));
