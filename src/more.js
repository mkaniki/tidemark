/* ---------- timeframes: favourites as buttons, every Binance interval in the ⋯ menu ---------- */
S.tfFav=store.get('tfFav',['1m','5m','15m','1h','4h','1d','1w']);
function renderTF(){const fav=S.tfFav.filter(k=>TF[k]),btn=fav.includes(S.tf)?fav:[...fav,S.tf];
  $('#tfs').innerHTML=Object.keys(TF).filter(k=>btn.includes(k)).map(k=>`<button class="tf ${k===S.tf?'on':''}" data-tf="${k}">${TFL[k]}</button>`).join('')+
    `<select id="tfMore" class="tb tfm" aria-label="All timeframes" title="All timeframes (★ = shown as a button)"><option value="">⋯</option>${Object.keys(TF).map(k=>`<option value="${k}">${S.tfFav.includes(k)?'★ ':''}${TFL[k]}</option>`).join('')}<option value="fav">☆ Add / remove ${TFL[S.tf]} as a button</option></select>`}
$('#tfs').addEventListener('change',e=>{if(e.target.id!=='tfMore')return;const v=e.target.value;e.target.value='';if(!v)return;
  if(v==='fav'){S.tfFav=S.tfFav.includes(S.tf)?S.tfFav.filter(k=>k!==S.tf):[...S.tfFav,S.tf];store.set('tfFav',S.tfFav);renderTF();return}
  if(v!==S.tf){S.tf=v;store.set('tf',v);renderTF();load()}});

/* ---------- price scale modes: auto-fit, percent, log, invert (bottom right of the chart) ---------- */
S.pct=store.get('pct',false);S.inv=store.get('inv',false);S.auto=store.get('auto',false);
const scb=document.createElement('div');scb.className='scb';scb.id='scb';wrap.append(scb);
function markScale(){scb.innerHTML=[['auto','Auto','Auto-fit: the price scale follows the candles (vertical dragging is off)',S.auto],['pct','%','Percent scale: from the first visible candle',S.pct],['log','Log','Logarithmic scale',S.log],['inv','Inv','Invert the price scale (upside-down chart)',S.inv]]
  .map(([k,t,ti,on])=>`<button data-s="${k}" class="${on?'on':''}" title="${ti}">${t}</button>`).join('');markLog()}
scb.addEventListener('pointerdown',e=>e.stopPropagation());
scb.addEventListener('click',e=>{const k=e.target.closest('[data-s]')?.dataset.s;if(!k)return;
  if(k==='auto'){S.auto=!S.auto;if(S.auto){S.ys=1;S.yo=0}store.set('auto',S.auto)}else if(k==='pct'){S.pct=!S.pct;store.set('pct',S.pct)}
  else if(k==='log'){S.log=!S.log;store.set('log',S.log)}else if(k==='inv'){S.inv=!S.inv;store.set('inv',S.inv)}markScale();draw()});
$('#logBtn').addEventListener('click',()=>setTimeout(markScale));
const invScale=M=>({...M,inv:true,y:p=>2*M.top+M.h-M.y(p),p:y=>M.p(2*M.top+M.h-y)});
let PCTB=null;const pctLab=p=>PCTB?((p/PCTB-1)*100>=0?'+':'')+((p/PCTB-1)*100).toFixed(Math.abs(p/PCTB-1)<.1?2:1)+'%':fp(p);

/* ---------- compare: other symbols as % lines on the main chart ---------- */
S.cmp=store.get('cmp',[]);const CMPD={},CCOL=['#ff9800','#9c27b0','#00bcd4','#e91e63','#795548'];
async function loadCmp(){const id=loadId,c=S.c;if(!c.length)return;for(const k in CMPD)delete CMPD[k];
  for(const sym of S.cmp){try{if(!S.live)throw new Error('offline');const bars=await getCandles(sym,S.tf,c[0].t,()=>id===loadId,`Loading ${sym}…`);if(!bars||id!==loadId)return;
      const m=new Map(bars.map(b=>[b.t,b.c]));CMPD[sym]={d:S.c.map(b=>m.get(b.t)??null)}}catch(e){CMPD[sym]={err:e.message==='nosym'?'not on Binance':'couldn’t load'}}}
  buildLegend();draw()}
async function liveCmp(){if(!S.live||!S.cmp.length||!S.c.length)return;for(const sym of S.cmp){const D=CMPD[sym];if(!D?.d)continue;
  try{const j=await getJSON(`/klines?symbol=${sym}&interval=${S.tf}&limit=2`);for(const r of j){const i=S.c.findIndex((b,k)=>k>=S.c.length-3&&b.t===r[0]);if(i>=0)D.d[i]=+r[4]}}catch(e){}}draw()}
setInterval(liveCmp,15000);
function cmpBase(D,i0,i1){for(let i=i0;i<=i1;i++)if(D[i]!=null&&S.c[i])return i;return-1}
function cmpRange(i0,i1,acc){for(const sym of S.cmp){const D=CMPD[sym]?.d;if(!D)continue;const b=cmpBase(D,i0,i1);if(b<0)continue;const k=S.c[b].c/D[b];for(let i=b;i<=i1;i++)if(D[i]!=null){const v=D[i]*k;if(v<acc[0])acc[0]=v;if(v>acc[1])acc[1]=v}}}
function drawCmp(g,i0,i1,M){S.cmp.forEach((sym,j)=>{const D=CMPD[sym]?.d;if(!D)return;const b=cmpBase(D,i0,i1);if(b<0)return;const k=S.c[b].c/D[b],arr=D.map(v=>v==null?null:v*k);line(g,arr,i0,i1,M.y,CCOL[j%CCOL.length],1.8)})}
function cmpVal(sym,i){const D=CMPD[sym];if(D?.err)return' ('+D.err+')';if(!D?.d||!L)return'';while(i>0&&D.d[i]==null)i--;const b=cmpBase(D.d,Math.max(0,Math.floor(L.start)),i);if(b<0||D.d[i]==null)return'';const ch=(D.d[i]/D.d[b]-1)*100;return `${ch>=0?'+':''}${ch.toFixed(2)}%`}
function cmpChips(){const i=hover();return S.cmp.map((sym,j)=>`<span class="cmpc" style="color:${CCOL[j%CCOL.length]}">${esc(sym)}<em data-cv="${esc(sym)}">${esc(cmpVal(sym,i))}</em><button data-cmpx="${esc(sym)}" title="Remove ${esc(sym)}" aria-label="Remove ${esc(sym)}">×</button></span>`).join('')}
$('#lg').addEventListener('click',e=>{const x=e.target.closest('[data-cmpx]');if(!x)return;S.cmp=S.cmp.filter(s=>s!==x.dataset.cmpx);store.set('cmp',S.cmp);delete CMPD[x.dataset.cmpx];buildLegend();draw()});
function openCompare(btn){closeMenus();const el=menu(btn,`<div class="mhd">Compare with another symbol</div><form id="cmpF" class="add" style="padding:6px 8px"><input id="cmpI" placeholder="e.g. ETHUSDT" spellcheck="false" aria-label="Symbol to compare"><button class="btn">Add</button></form>
  <div class="mnote">Shown as % change from the first candle on screen, on top of ${esc(S.sym)}.</div>${['ETHUSDT','SOLUSDT','BNBUSDT','XRPUSDT'].filter(s=>s!==S.sym&&!S.cmp.includes(s)).map(s=>`<button data-q="${s}">${s}</button>`).join('')}`);
  const add=v=>{v=clean(v);if(!v||v===S.sym||S.cmp.includes(v))return;S.cmp.push(v);store.set('cmp',S.cmp);closeMenus();loadCmp()};
  el.querySelector('#cmpF').addEventListener('submit',e=>{e.preventDefault();add($('#cmpI').value)});el.addEventListener('click',e=>{const q=e.target.closest('[data-q]');if(q)add(q.dataset.q)});setTimeout(()=>$('#cmpI')?.focus(),30)}

/* ---------- little popup menus under header buttons ---------- */
function menu(btn,html){const r=btn.getBoundingClientRect(),el=document.createElement('div');el.className='menu';el.innerHTML=html;document.body.append(el);
  el.style.top=(r.bottom+4)+'px';el.style.left=Math.max(6,Math.min(innerWidth-el.offsetWidth-6,r.left))+'px';return el}
function closeMenus(){$$('.menu').forEach(m=>m.remove())}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.menu,[data-menu]'))closeMenus()},true);

/* ---------- snapshot: the chart as a PNG (download, copy, or share on a phone) ---------- */
async function snapshot(btn){const C=pal(),dpr=devicePixelRatio||1,head=34*dpr,out=document.createElement('canvas');out.width=cv.width;out.height=cv.height+head;
  const g=out.getContext('2d');g.fillStyle=C.bg;g.fillRect(0,0,out.width,out.height);g.drawImage(cv,0,head);g.scale(dpr,dpr);
  const b=S.c[S.c.length-1];g.font='600 14px Inter,system-ui';g.fillStyle=C.ink;g.textAlign='left';g.fillText(`${S.sym} · ${TFL[S.tf]} · ${S.live?HOST.name:'Demo data'}`,10,22);
  g.font='12px Inter,system-ui';g.fillStyle=C.mute;g.fillText(`${b?`O ${fp(b.o)}  H ${fp(b.h)}  L ${fp(b.l)}  C ${fp(b.c)}  ·  `:''}${new Date().toUTCString().replace(' GMT',' UTC')}  ·  Tidemark`,250,22);
  const blob=await new Promise(r=>out.toBlob(r,'image/png')),name=`${S.sym}-${TFL[S.tf]}-${new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')}.png`,url=URL.createObjectURL(blob);
  closeMenus();const el=menu(btn,`<div class="mhd">Snapshot</div><img src="${url}" alt="Chart snapshot" style="width:280px;display:block;margin:4px 8px;border:1px solid var(--line);border-radius:6px"><button data-a="dl">⬇ Download PNG</button><button data-a="copy">⧉ Copy image</button>${navigator.canShare?.({files:[new File([blob],name,{type:'image/png'})]})?'<button data-a="share">↗ Share…</button>':''}`);
  el.addEventListener('click',async e=>{const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return;
    if(a==='dl'){const l=document.createElement('a');l.href=url;l.download=name;l.click()}
    else if(a==='copy'){try{await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);toast('Chart image copied')}catch(x){toast('This browser can’t copy images. Use Download instead.')}}
    else if(a==='share'){try{await navigator.share({files:[new File([blob],name,{type:'image/png'})],title:`${S.sym} ${TFL[S.tf]}`})}catch(x){}}
    closeMenus()})}

/* ---------- multi-chart layouts: extra charts are copies of this app (same data cache, own symbol/timeframe/indicators) ---------- */
const LAYOUTS={'1':'1 chart','2h':'2 side by side','2v':'2 stacked','3':'3 (1 big + 2)','4':'4 (2 × 2)'},LNUM={'1':1,'2h':2,'2v':2,'3':3,'4':4},LTF=['', '','4h','1d','15m'];
S.layout=EMB?'1':store.get('layout','1');S.link=store.get('linkSym',true);
const FID=EMB||'main',bc=('BroadcastChannel' in window)?new BroadcastChannel('tidemark-sync'):null;
function applyLayout(){const mc=$('#mc');if(!mc)return;mc.className='mc l'+S.layout;const want=LNUM[S.layout]||1;
  const fr=[...mc.querySelectorAll('iframe')];fr.slice(want-1).forEach(f=>f.remove());
  for(let k=fr.length+2;k<=want;k++){const f=document.createElement('iframe');f.src=`index.html?embed=${k}&tf=${LTF[k]||'1h'}`;f.title='Chart '+k;f.loading='eager';mc.append(f)}
  setTimeout(draw,50)}
function openLayout(btn){closeMenus();const el=menu(btn,`<div class="mhd">Chart layout</div>${Object.entries(LAYOUTS).map(([k,n])=>`<button data-l="${k}" class="${S.layout===k?'on':''}"><span class="lico l${k}"><i></i><i></i><i></i><i></i></span>${n}</button>`).join('')}
  <label class="mck"><input type="checkbox" id="lnk" ${S.link?'checked':''}> Same symbol in every chart</label><div class="mnote">Each extra chart keeps its own timeframe and indicators. The crosshair and drawings are shared. On a phone the charts stack.</div>`);
  el.addEventListener('click',e=>{const l=e.target.closest('[data-l]')?.dataset.l;if(l){S.layout=l;store.set('layout',l);applyLayout();closeMenus()}});
  el.querySelector('#lnk').addEventListener('change',e=>{S.link=e.target.checked;store.set('linkSym',S.link);if(S.link)bc?.postMessage({sym:S.sym,from:FID})})}
// crosshair + symbol sync between charts, and drawings saved in one chart show up in the others
S.xt=null;let xtLast=0;
cv.addEventListener('pointermove',()=>{if(!bc||LNUM[store.get('layout','1')]<2||!L||!S.mouse)return;const now=performance.now();if(now-xtLast<40)return;xtLast=now;bc.postMessage({xt:timeOf(Math.round(L.start+S.mouse.x/S.bw-.5)),from:FID})});
cv.addEventListener('pointerleave',()=>bc?.postMessage({xt:null,from:FID}));
if(bc)bc.onmessage=e=>{const m=e.data||{};if(m.from===FID)return;if('xt' in m){S.xt=m.xt;draw()}
  if(m.sym&&store.get('linkSym',true)&&m.sym!==S.sym){const prev=S.sym;S.sym=m.sym;store.set('sym',m.sym);$('#sym').value=m.sym;S.hist=[];load(prev)}};
addEventListener('storage',e=>{if(e.key==='tm-draw'){S.draw=store.get('draw',{});S.sel=null;draw()}else if(e.key==='tm-layout'&&!EMB){S.layout=store.get('layout','1');applyLayout()}});
function drawXT(g,C){if(S.xt==null||S.mouse||!S.c.length)return;const x=Math.round(X(idxOf(S.xt)))+.5;if(x<0||x>L.pw)return;g.strokeStyle=C.cross;g.setLineDash([4,4]);g.beginPath();g.moveTo(x,0);g.lineTo(x,L.H-TAX);g.stroke();g.setLineDash([])}

/* ---------- cloud sync between your devices: a private (secret) GitHub gist, using a token you paste once ---------- */
const SYNCK=['draw','wl','alerts','scripts','studies','tfFav','gsel','cmp','layout','linkSym','setups','sym','tf','depth','type','log','pct','inv','auto','magnet','hideDraw'];
const sy={tok:()=>store.get('syncTok','')||'',gist:()=>store.get('syncGist','')||'',at:()=>store.get('syncAt',0)};
async function gapi(path,opts={}){const r=await fetch('https://api.github.com'+path,{...opts,headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+sy.tok(),...(opts.body?{'Content-Type':'application/json'}:{})}});
  if(!r.ok){const t=await r.text();throw new Error(r.status===401?'token not accepted':r.status===403||r.status===404?'the token needs Gists: read and write permission':'GitHub '+r.status+' '+t.slice(0,80))}return r.json()}
function snapState(){const o={};for(const k of SYNCK){const v=localStorage.getItem('tm-'+k);if(v!=null)o[k]=JSON.parse(v)}return o}
async function syncPush(quiet){if(!sy.tok())return;const body={description:'Tidemark settings sync (private)',files:{'tidemark.json':{content:JSON.stringify({v:1,at:Date.now(),state:snapState()})}}};
  try{if(sy.gist())await gapi('/gists/'+sy.gist(),{method:'PATCH',body:JSON.stringify(body)});else{const g=await gapi('/gists',{method:'POST',body:JSON.stringify({...body,public:false})});store.set('syncGist',g.id)}
    store.set('syncAt',Date.now());if(!quiet)toast('Saved to your cloud sync');syncUI()}catch(e){toast('Sync upload failed: '+e.message)}}
async function syncFind(){if(sy.gist())return sy.gist();const list=await gapi('/gists?per_page=100');const g=list.find(x=>x.files&&x.files['tidemark.json']);if(g){store.set('syncGist',g.id);return g.id}return''}
async function syncPull(force){if(!sy.tok())return false;try{const id=await syncFind();if(!id){if(force)toast('Nothing in the cloud yet. Press Upload on the device that has your setup.');return false}
    const g=await gapi('/gists/'+id),f=g.files['tidemark.json'],j=JSON.parse(f.truncated?await (await fetch(f.raw_url)).text():f.content);
    if(!force&&j.at<=sy.at())return false;for(const[k,v]of Object.entries(j.state||{}))localStorage.setItem('tm-'+k,JSON.stringify(v));store.set('syncAt',j.at);
    toast('Loaded your setup from the cloud. Reloading…');setTimeout(()=>location.reload(),900);return true}catch(e){toast('Sync download failed: '+e.message);return false}}
let syncT=0;const syncDirty=()=>{if(!sy.tok()||!store.get('syncAuto',true)||EMB)return;clearTimeout(syncT);syncT=setTimeout(()=>syncPush(true),8000)};
{const s0=store.set;store.set=(k,v)=>{s0(k,v);if(SYNCK.includes(k))syncDirty()}}
function syncUI(){const el=$('#syncSt');if(el)el.innerHTML=sy.tok()?`Connected${sy.gist()?'':' (no cloud copy yet)'} · last sync ${sy.at()?new Date(sy.at()).toLocaleString():'never'}`:'Not connected'}
function openSync(){let m=$('#syncM');if(!m){m=document.createElement('div');m.className='modal';m.id='syncM';
  m.innerHTML=`<div class="dlg" role="dialog" aria-label="Sync and saved layouts" style="max-width:560px"><div class="dlgh"><h3>Sync and saved layouts</h3><button data-close aria-label="Close">×</button></div>
  <div style="padding:6px 16px 4px;font-size:13px;line-height:1.5">
   <h4 style="margin:6px 0">Saved layouts</h4><div id="setL" class="setl"></div>
   <form id="setF" class="add" style="padding:6px 0"><input id="setI" placeholder="Name this layout, e.g. BTC swing" aria-label="Layout name"><button class="btn">Save current</button></form>
   <h4 style="margin:14px 0 6px">Sync between your devices</h4>
   <p style="margin:0 0 8px;color:var(--mute)">Keeps drawings, watchlist, alerts, scripts, indicators and layouts the same on your phone and computer, through a private GitHub gist in your account. Make a token at <a href="https://github.com/settings/personal-access-tokens/new?name=Tidemark+sync&description=Tidemark+settings+sync" target="_blank" rel="noopener">github.com → Fine-grained token</a>: Account permissions → <b>Gists: Read and write</b>. Paste it below on each device. It stays on the device.</p>
   <input class="fld" id="syncTok" type="password" placeholder="GitHub token (github_pat_…)" autocomplete="off" spellcheck="false" style="width:100%">
   <label class="mck" style="padding:8px 0"><input type="checkbox" id="syncAuto"> Upload changes automatically</label>
   <div id="syncSt" style="color:var(--mute)"></div>
   <h4 style="margin:14px 0 6px">No token? Move your setup with a file</h4>
   <button class="btn ghost" id="expB" type="button">Export to a file</button> <label class="btn ghost" style="display:inline-block;cursor:pointer">Import a file<input type="file" id="impF" accept="application/json" hidden></label>
  </div>
  <div class="dlgf"><button class="btn ghost" id="syncDown">Download from cloud</button><button class="btn ghost" id="syncUp">Upload to cloud</button><span style="flex:1"></span><button class="btn" data-close>Done</button></div></div>`;
  document.body.append(m);
  m.addEventListener('click',async e=>{if(e.target===m||e.target.closest('[data-close]')){m.classList.remove('open');return}const id=e.target.id;
    if(id==='syncUp')syncPush();else if(id==='syncDown')syncPull(true);
    else if(id==='expB'){const blob=new Blob([JSON.stringify({v:1,at:Date.now(),state:snapState()},null,1)],{type:'application/json'}),l=document.createElement('a');l.href=URL.createObjectURL(blob);l.download='tidemark-setup.json';l.click()}
    const r=e.target.closest('[data-set]');if(r){const L2=store.get('setups',[]),it=L2[+r.dataset.set];if(e.target.closest('[data-del]')){L2.splice(+r.dataset.set,1);store.set('setups',L2);renderSetups()}else if(it){for(const[k,v]of Object.entries(it.state))store.set(k,v);toast('Loading layout “'+it.name+'”…');setTimeout(()=>location.reload(),500)}}});
  m.querySelector('#syncTok').addEventListener('change',e=>{store.set('syncTok',e.target.value.trim());store.set('syncGist','');syncUI();if(e.target.value.trim())syncPull(false).then(ok=>{if(!ok)syncPush()})});
  m.querySelector('#syncAuto').addEventListener('change',e=>store.set('syncAuto',e.target.checked));
  m.querySelector('#impF').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{const j=JSON.parse(await f.text());for(const[k,v]of Object.entries(j.state||{}))if(SYNCK.includes(k))localStorage.setItem('tm-'+k,JSON.stringify(v));toast('Imported. Reloading…');setTimeout(()=>location.reload(),600)}catch(x){toast('That file isn’t a Tidemark export')}});
  m.querySelector('#setF').addEventListener('submit',e=>{e.preventDefault();const name=$('#setI').value.trim()||`${S.sym} ${TFL[S.tf]}`;const st={};for(const k of['sym','tf','depth','type','log','pct','inv','studies','cmp','layout'])st[k]=store.get(k,null);
    const L2=store.get('setups',[]).filter(x=>x.name!==name);L2.unshift({name,at:Date.now(),state:st});store.set('setups',L2.slice(0,30));$('#setI').value='';renderSetups()})}
  m.querySelector('#syncTok').value=sy.tok();m.querySelector('#syncAuto').checked=store.get('syncAuto',true);syncUI();renderSetups();m.classList.add('open')}
function renderSetups(){const L2=store.get('setups',[]);$('#setL').innerHTML=L2.length?L2.map((x,i)=>`<div class="objr" data-set="${i}"><span class="objn">${esc(x.name)}<small>${esc(x.state.sym||'')} · ${TFL[x.state.tf]||''} · ${(x.state.studies||[]).length} indicators · saved ${new Date(x.at).toLocaleDateString()}</small></span><button data-del title="Delete">✕</button></div>`).join(''):'<div class="empty" style="padding:4px 0">Nothing saved yet. Set up a chart, name it below, and come back to it any time.</div>'}

/* ---------- market: screener and heatmap of every Binance USDT pair ---------- */
const MK={rows:[],at:0,sort:'qv',dir:-1,q:'',minv:1e6,view:'table'};
const STABLE=/^(RLUSD|U|USD0|USDS|PYUSD|USDC|FDUSD|TUSD|BUSD|DAI|USDP|EUR|AEUR|EURI|USD1|XUSD|BFUSD|USDE|PAXG|WBTC|WBETH)USDT$/;
async function loadMarket(){try{const all=await getJSON('/ticker/24hr');MK.rows=all.filter(t=>/USDT$/.test(t.symbol)&&!/(UP|DOWN|BULL|BEAR)USDT$/.test(t.symbol)&&!STABLE.test(t.symbol)&&+t.count>0)
    .map(t=>({s:t.symbol,p:+t.lastPrice,ch:+t.priceChangePercent,qv:+t.quoteVolume,h:+t.highPrice,l:+t.lowPrice,n:+t.count,pos:+t.highPrice>+t.lowPrice?(+t.lastPrice-+t.lowPrice)/(+t.highPrice-+t.lowPrice)*100:50}));MK.at=Date.now()}
  catch(e){MK.err='Couldn’t load market data'}renderMarket()}
function renderMarket(){const el=$('#mkt');if(!el)return;if(!MK.at&&!MK.err){el.innerHTML='<div class="empty">Loading every USDT pair…</div>';loadMarket();return}
  const q=MK.q.toUpperCase();let r=MK.rows.filter(x=>x.qv>=MK.minv&&(!q||x.s.includes(q)));r.sort((a,b)=>MK.dir*((a[MK.sort]>b[MK.sort])-(a[MK.sort]<b[MK.sort])));
  const head=`<div class="mkh"><div class="seg"><button data-v="table" class="${MK.view==='table'?'on':''}">Screener</button><button data-v="heat" class="${MK.view==='heat'?'on':''}">Heatmap</button></div>
   <input id="mkQ" placeholder="Search" value="${esc(MK.q)}" aria-label="Search symbols"><select id="mkV" aria-label="Minimum 24h volume">${[[0,'Any volume'],[1e6,'Vol > 1M'],[1e7,'Vol > 10M'],[1e8,'Vol > 100M']].map(([v,t])=>`<option value="${v}" ${MK.minv==v?'selected':''}>${t}</option>`).join('')}</select>
   <div class="seg">${[['ch',-1,'Top gainers'],['ch',1,'Top losers'],['qv',-1,'Most volume']].map(([k,d,t])=>`<button data-q="${k}|${d}" class="${MK.sort===k&&MK.dir===d?'on':''}">${t}</button>`).join('')}</div>
   <span class="mnote">${r.length} pairs · Binance spot · updated ${MK.at?new Date(MK.at).toLocaleTimeString():'–'}</span></div>`;
  if(MK.view==='heat'){el.innerHTML=head+'<canvas id="heat" class="heat"></canvas>';drawHeat(r.slice().sort((a,b)=>b.qv-a.qv).slice(0,60));return}
  const col=(k,t)=>`<th data-k="${k}" class="${MK.sort===k?(MK.dir<0?'dn':'up'):''}">${t}</th>`;
  el.innerHTML=head+`<div class="mkw"><table class="mkt"><thead><tr>${col('s','Symbol')}${col('p','Price')}${col('ch','24h %')}${col('qv','24h volume (USDT)')}${col('pos','In 24h range')}${col('n','Trades')}<th></th></tr></thead><tbody>${r.slice(0,300).map(x=>`<tr data-go="${x.s}"><td><b>${x.s.replace(/USDT$/,'')}</b><span class="mute">USDT</span></td><td>${fp(x.p)}</td><td class="${x.ch>=0?'up':'dn'}">${x.ch>=0?'+':''}${x.ch.toFixed(2)}%</td><td>${fv(x.qv)}</td><td><span class="rng"><i style="left:${Math.max(0,Math.min(100,x.pos)).toFixed(0)}%"></i></span></td><td>${fv(x.n).replace('.00','')}</td><td><button data-wl="${x.s}" title="Add to watchlist">${S.wl.includes(x.s)?'★':'☆'}</button></td></tr>`).join('')}</tbody></table></div>`}
function drawHeat(list){const c=$('#heat');if(!c)return;const W=c.clientWidth,H=Math.max(200,c.clientHeight),dpr=devicePixelRatio||1;c.width=W*dpr;c.height=H*dpr;const g=c.getContext('2d');g.scale(dpr,dpr);const C=pal();c._cells=[];
  const tot=list.reduce((a,x)=>a+Math.sqrt(x.qv),0);
  (function lay(items,x,y,w,h){if(!items.length)return;if(items.length===1){cell(items[0],x,y,w,h);return}const sum=items.reduce((a,x)=>a+Math.sqrt(x.qv),0);let acc=0,k=0;
    while(k<items.length-1&&(acc+Math.sqrt(items[k].qv))<=sum/2){acc+=Math.sqrt(items[k].qv);k++}if(k===0){acc=Math.sqrt(items[0].qv);k=1}const f=acc/sum;
    if(w>=h){lay(items.slice(0,k),x,y,w*f,h);lay(items.slice(k),x+w*f,y,w*(1-f),h)}else{lay(items.slice(0,k),x,y,w,h*f);lay(items.slice(k),x,y+h*f,w,h*(1-f))}})(list,0,0,W,H);
  function cell(it,x,y,w,h){const v=Math.max(-10,Math.min(10,it.ch))/10,col=v>=0?`rgba(8,153,129,${.25+.7*v})`:`rgba(242,54,69,${.25+.7*-v})`;g.fillStyle=col;g.fillRect(x+1,y+1,w-2,h-2);c._cells.push({x,y,w,h,s:it.s});
    if(w>34&&h>22){g.fillStyle='#fff';g.textAlign='center';const fs=Math.max(10,Math.min(20,Math.sqrt(w*h)/6));g.font=`600 ${fs}px Inter,system-ui`;g.fillText(it.s.replace(/USDT$/,''),x+w/2,y+h/2);g.font=`${fs*.75}px Inter,system-ui`;g.fillText(`${it.ch>=0?'+':''}${it.ch.toFixed(2)}%`,x+w/2,y+h/2+fs*.9)}}}
$('#mkt')?.addEventListener('click',e=>{const t=e.target;
  if(t.closest('[data-v]')){MK.view=t.closest('[data-v]').dataset.v;renderMarket()}
  else if(t.closest('[data-q]')){const[k,d]=t.closest('[data-q]').dataset.q.split('|');MK.sort=k;MK.dir=+d;renderMarket()}
  else if(t.closest('th[data-k]')){const k=t.closest('th').dataset.k;if(MK.sort===k)MK.dir=-MK.dir;else{MK.sort=k;MK.dir=k==='s'?1:-1}renderMarket()}
  else if(t.closest('[data-wl]')){const s=t.closest('[data-wl]').dataset.wl;S.wl=S.wl.includes(s)?S.wl.filter(x=>x!==s):[...S.wl,s];store.set('wl',S.wl);pollTickers();renderMarket()}
  else if(t.closest('[data-go]'))go(t.closest('[data-go]').dataset.go);
  else if(t.id==='heat'){const r=t.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,cl=(t._cells||[]).find(c=>x>=c.x&&x<c.x+c.w&&y>=c.y&&y<c.y+c.h);if(cl)go(cl.s)}});
$('#mkt')?.addEventListener('input',e=>{if(e.target.id==='mkQ'){MK.q=e.target.value;clearTimeout(MK.t);MK.t=setTimeout(()=>{renderMarket();const i=$('#mkQ');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)}});
$('#mkt')?.addEventListener('change',e=>{if(e.target.id==='mkV'){MK.minv=+e.target.value;renderMarket()}});
setInterval(()=>{if(S.panel.open&&S.panel.tab==='market'&&Date.now()-MK.at>30000&&!EMB)loadMarket()},10000);

/* ---------- header buttons ---------- */
$('#cmpBtn')?.addEventListener('click',e=>openCompare(e.currentTarget));
$('#layBtn')?.addEventListener('click',e=>openLayout(e.currentTarget));
$('#snapBtn')?.addEventListener('click',e=>snapshot(e.currentTarget));
$('#syncBtn')?.addEventListener('click',openSync);
if(EMB){document.body.classList.add('embed');S.alerts=[];}
