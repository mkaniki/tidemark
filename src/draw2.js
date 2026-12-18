/* ---------- drawing tools 2: Fib extension, Elliott labels, pitchfork, horizontal ray, price/date range, Fib time zones,
   callout, fixed-range volume profile; tool groups; lock/hide; object list; drawing toolbar; alerts on drawings ---------- */
const NPTS={fibext:3,pitch:3,ew5:6,ewabc:4,callout:2};
const FIBX=[0,.236,.382,.5,.618,.786,1,1.272,1.618,2,2.618,3.618,4.236],FIBXC=['#787b86','#f23645','#ff9800','#4caf50','#089981','#00bcd4','#787b86','#9c27b0','#2962ff','#e91e63','#f23645','#7e57c2','#ff9800'];
const FIBT=[0,1,2,3,5,8,13,21,34,55,89,144];
const TNAME={trend:'Trend line',ray:'Ray',hray:'Horizontal ray',arrow:'Arrow',hline:'Horizontal line',vline:'Vertical line',channel:'Parallel channel',pitch:'Pitchfork',
  fib:'Fib retracement',fibext:'Trend-based Fib extension',fibtime:'Fib time zones',ew5:'Elliott impulse (1-2-3-4-5)',ewabc:'Elliott correction (A-B-C)',
  rect:'Rectangle',text:'Text note',callout:'Callout',measure:'Measure',prange:'Price range',drange:'Date range',long:'Long position',short:'Short position',vprof:'Fixed range volume profile'};
const ALERTABLE=new Set(['trend','ray','hray','arrow','hline','channel','fib','fibext','pitch']);
const ICONS={
  trend:'<path d="M3 15L15 3"/><circle cx="3" cy="15" r="1.6"/><circle cx="15" cy="3" r="1.6"/>',ray:'<path d="M3 15L16 2"/><circle cx="3" cy="15" r="1.6"/><circle cx="8" cy="10" r="1.6"/>',
  hray:'<path d="M4 9h13"/><circle cx="4" cy="9" r="1.6"/>',arrow:'<path d="M3 15L14 4"/><path d="M8 4h6v6"/>',hline:'<path d="M1 9h16"/><circle cx="9" cy="9" r="1.6"/>',
  vline:'<path d="M9 1v16"/><circle cx="9" cy="9" r="1.6"/>',channel:'<path d="M2 12L12 3M6 16L16 7"/>',pitch:'<path d="M2 9h6M8 9l8-6M8 9h8M8 9l8 6"/><circle cx="2" cy="9" r="1.4"/>',
  fib:'<path d="M2 3h14M2 7h14M2 10h14M2 15h14"/>',fibext:'<path d="M2 15l4-8 3 4"/><path d="M9 3h8M9 7h8M9 11h8"/>',fibtime:'<path d="M2 2v14M5 2v14M8 2v14M12 2v14M17 2v14"/>',
  ew5:'<path d="M1 15l3-6 2 3 4-9 2 4 4-5"/>',ewabc:'<path d="M2 4l5 8 3-4 6 8"/>',rect:'<rect x="3" y="4" width="12" height="10" rx="1"/>',text:'<path d="M4 4h10M9 4v11"/>',
  callout:'<path d="M3 3h12v8H8l-4 4v-4H3z"/>',measure:'<path d="M3 15V3h12"/><path d="M3 9h6M9 3v6"/>',prange:'<path d="M9 2v14M6 5l3-3 3 3M6 13l3 3 3-3"/>',
  drange:'<path d="M2 9h14M5 6L2 9l3 3M13 6l3 3-3 3"/>',long:'<rect x="3" y="3" width="12" height="6" fill="currentColor" opacity=".25"/><rect x="3" y="9" width="12" height="6"/><path d="M3 9h12"/>',
  short:'<rect x="3" y="3" width="12" height="6"/><rect x="3" y="9" width="12" height="6" fill="currentColor" opacity=".25"/><path d="M3 9h12"/>',
  vprof:'<path d="M3 2v14"/><path d="M3 4h5M3 7h9M3 10h12M3 13h6"/>'};
const GROUPS=[
  {k:'g_lines',name:'Lines',tools:['trend','ray','hray','arrow','hline','vline','channel','pitch']},
  {k:'g_fib',name:'Fibonacci',tools:['fib','fibext','fibtime']},
  {k:'g_ew',name:'Elliott Wave',tools:['ew5','ewabc']},
  {k:'g_ann',name:'Shapes and notes',tools:['rect','text','callout']},
  {k:'g_meas',name:'Measure and positions',tools:['measure','prange','drange','long','short']},
  {k:'g_vol',name:'Volume',tools:['vprof']}];
const KEYS={trend:'Alt+T',hline:'Alt+H',vline:'Alt+V',fib:'Alt+F'};
S.gsel=Object.assign({},store.get('gsel',{}));S.hideDraw=store.get('hideDraw',false);
const gCur=g=>S.gsel[g.k]&&g.tools.includes(S.gsel[g.k])?S.gsel[g.k]:g.tools[0];
const svg=(p,w=18)=>`<svg width="${w}" height="${w}" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const UTIL=[['magnet','Magnet: snap to open/high/low/close','<path d="M4 3v6a5 5 0 0010 0V3"/><path d="M4 6h3M11 6h3"/>'],
  ['hideall','Hide all drawings','<path d="M1 9s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z"/><circle cx="9" cy="9" r="2"/><path d="M2 16L16 2"/>'],
  ['objects','Object list: every drawing on this symbol','<path d="M3 4h12M3 9h12M3 14h12"/><circle cx="1.5" cy="4" r=".6"/>'],
  ['undo','Undo (Ctrl+Z)','<path d="M5 7h7a4 4 0 010 8H8"/><path d="M8 4L5 7l3 3"/>'],
  ['clear','Remove all drawings on this symbol','<path d="M3 5h12M7 5V3h4v2M5 5l1 11h6l1-11"/>'],
  ['fit','Reset view (double-click chart)','<path d="M2 6V2h4M12 2h4v4M16 12v4h-4M6 16H2v-4"/>']];
renderRail=function(){
  const grp=GROUPS.map(g=>{const t=gCur(g),on=g.tools.includes(S.tool);return `<button data-g="${g.k}" data-k="${t}" title="${TNAME[t]}${KEYS[t]?' ('+KEYS[t]+')':''} · more ${g.name.toLowerCase()} tools: right-click or hold" aria-label="${TNAME[t]}" class="grp ${on?'on':''}">${svg(ICONS[t])}<i class="gtri" data-open="${g.k}"></i></button>`}).join('');
  $('#rail').innerHTML=`<button data-k="cursor" title="Crosshair (pan & select)" aria-label="Crosshair" class="${S.tool==='cursor'?'on':''}">${svg('<path d="M9 2v14M2 9h14"/>')}</button>`+grp+'<hr>'+
    UTIL.map(([k,t,p])=>`<button data-k="${k}" title="${t}" aria-label="${t}" class="${(k==='magnet'&&S.magnet)||(k==='hideall'&&S.hideDraw)?'on':''}">${svg(p)}</button>`).join('')};
function openFly(gk,btn){closeFly();const g=GROUPS.find(x=>x.k===gk);if(!g)return;const r=btn.getBoundingClientRect(),el=document.createElement('div');el.className='fly';el.id='fly';
  el.innerHTML=`<div class="flyh">${g.name}</div>`+g.tools.map(t=>`<button data-t="${t}" class="${S.tool===t?'on':''}">${svg(ICONS[t])}<span>${TNAME[t]}</span>${KEYS[t]?`<kbd>${KEYS[t]}</kbd>`:''}</button>`).join('');
  document.body.append(el);el.style.left=(r.right+6)+'px';el.style.top=Math.min(r.top,innerHeight-el.offsetHeight-8)+'px';
  el.addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;S.gsel[gk]=b.dataset.t;store.set('gsel',S.gsel);S.tool=b.dataset.t;S.pending=null;closeFly();renderRail();draw()})}
function closeFly(){$('#fly')?.remove()}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#fly,.gtri,[data-g]'))closeFly()},true);
{let holdT=0;const R=$('#rail');
  R.addEventListener('contextmenu',e=>{const b=e.target.closest('[data-g]');if(b){e.preventDefault();openFly(b.dataset.g,b)}});
  R.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-g]');clearTimeout(holdT);if(b)holdT=setTimeout(()=>{holdT=-1;openFly(b.dataset.g,b)},450)});
  R.addEventListener('pointerup',()=>{if(holdT!==-1)clearTimeout(holdT)});
  R.addEventListener('click',e=>{if(holdT===-1){holdT=0;e.stopImmediatePropagation();return}
    const tri=e.target.closest('.gtri');if(tri){e.stopImmediatePropagation();const b=tri.closest('[data-g]');openFly(b.dataset.g,b);return}
    const k=e.target.closest('button')?.dataset.k;if(k==='hideall'){e.stopImmediatePropagation();S.hideDraw=!S.hideDraw;store.set('hideDraw',S.hideDraw);if(S.hideDraw)S.sel=null;toast(S.hideDraw?'Drawings hidden. Click the eye again to show them.':'Drawings shown.');renderRail();draw()}
    else if(k==='objects'){e.stopImmediatePropagation();openObjects()}},true)}

/* geometry helpers for point-list drawings */
const lineAt=(a,b,t)=>{if(b.t===a.t)return a.p;const f=(t-a.t)/(b.t-a.t);return S.log&&a.p>0&&b.p>0?Math.exp(Math.log(a.p)+(Math.log(b.p)-Math.log(a.p))*f):a.p+(b.p-a.p)*f};
const extend=(a,b,len=4000)=>{const d=Math.hypot(b.x-a.x,b.y-a.y)||1;return{x:a.x+(b.x-a.x)*len/d,y:a.y+(b.y-a.y)*len/d}};
function pitchLines(d){const [p0,p1,p2]=d.pts.map(scr),m={x:(p1.x+p2.x)/2,y:(p1.y+p2.y)/2},dx=m.x-p0.x,dy=m.y-p0.y;
  return[[p0,extend(p0,m)],[p1,extend(p1,{x:p1.x+dx,y:p1.y+dy})],[p2,extend(p2,{x:p2.x+dx,y:p2.y+dy})]]}
function label(g,txt,x,y,col,up){g.font='600 12px Inter,system-ui';const w=Math.max(18,g.measureText(txt).width+8),yy=up?y-16:y+16;g.fillStyle=col;g.beginPath();
  if(g.roundRect)g.roundRect(x-w/2,yy-9,w,18,9);else g.rect(x-w/2,yy-9,w,18);g.fill();g.fillStyle='#fff';g.textAlign='center';g.fillText(txt,x,yy+4)}
function drawPts(g,C,d,sel){
  const col=d.color||C.acc,P=d.pts.map(scr);g.strokeStyle=col;g.fillStyle=col;g.lineWidth=sel?2:1.5;
  if(d.type==='ew5'||d.type==='ewabc'){const labs=d.type==='ew5'?['0','1','2','3','4','5']:['0','A','B','C'];
    g.beginPath();P.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.stroke();
    P.forEach((p,i)=>{const prev=d.pts[i-1]?.p,next=d.pts[i+1]?.p,v=d.pts[i].p,hi=(prev==null||v>=prev)&&(next==null||v>=next)?true:(prev==null||v<=prev)&&(next==null||v<=next)?false:(next!=null?v>next:v>prev);label(g,labs[i],p.x,p.y,col,hi)})}
  else if(d.type==='fibext'){g.setLineDash([3,3]);g.strokeStyle=C.cross;g.beginPath();P.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.stroke();g.setLineDash([]);
    if(P.length===3){const [a,b,c]=d.pts,mv=b.p-a.p,x0=P[2].x,x1=Math.max(P[1].x,P[2].x)+Math.max(80,Math.abs(P[1].x-P[0].x));g.font='11px Inter,system-ui';g.textAlign='left';FIBX.forEach((f,j)=>{const p=c.p+mv*f,y=Math.round(L.M.y(p))+.5,hue=FIBXC[j];
      if(j<FIBX.length-1){const y2=L.M.y(c.p+mv*FIBX[j+1]);g.fillStyle=alpha(hue,.07);g.fillRect(x0,y,x1-x0,y2-y)}
      g.strokeStyle=hue;g.lineWidth=1;g.beginPath();g.moveTo(x0,y);g.lineTo(x1,y);g.stroke();g.fillStyle=hue;g.fillText(`${f} (${fp(p)})`,x1+4,y+4)})}}
  else if(d.type==='pitch'){if(P.length<3){g.beginPath();g.moveTo(P[0].x,P[0].y);g.lineTo(P[1].x,P[1].y);g.stroke()}
    else{const ls=pitchLines(d);g.fillStyle=alpha(col,.07);g.beginPath();g.moveTo(ls[1][0].x,ls[1][0].y);g.lineTo(ls[1][1].x,ls[1][1].y);g.lineTo(ls[2][1].x,ls[2][1].y);g.lineTo(ls[2][0].x,ls[2][0].y);g.fill();
      for(const[p,q]of ls){g.beginPath();g.moveTo(p.x,p.y);g.lineTo(q.x,q.y);g.stroke()}g.setLineDash([3,3]);g.beginPath();g.moveTo(P[1].x,P[1].y);g.lineTo(P[2].x,P[2].y);g.stroke();g.setLineDash([])}}
  else if(d.type==='callout'){const [a,b]=P;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();g.beginPath();g.arc(a.x,a.y,3,0,7);g.fill();
    const txt=d.text||'Callout';g.font='600 13px Inter,system-ui';const lines=txt.split('\n'),w=Math.max(...lines.map(s=>g.measureText(s).width))+16,h=lines.length*17+10;
    g.fillStyle=col;g.beginPath();if(g.roundRect)g.roundRect(b.x-w/2,b.y-h/2,w,h,6);else g.rect(b.x-w/2,b.y-h/2,w,h);g.fill();g.fillStyle='#fff';g.textAlign='center';lines.forEach((s,i)=>g.fillText(s,b.x,b.y-h/2+19+i*17))}
  if(d.alert?.on)bell(g,P[0].x,P[0].y,col);
  if(sel){g.fillStyle=C.bg;g.strokeStyle=col;g.lineWidth=1.5;for(const p of P){g.beginPath();g.arc(p.x,p.y,4.5,0,7);g.fill();g.stroke()}}
}
function bell(g,x,y,col){g.save();g.fillStyle='#f59f00';g.strokeStyle='#fff';g.lineWidth=1;g.beginPath();g.arc(x+12,y-12,7,0,7);g.fill();g.fillStyle='#fff';g.font='9px Inter,system-ui';g.textAlign='center';g.fillText('🔔',x+12,y-9);g.restore()}
/* simple 2-point / 1-point new tools (a/b based) */
function drawShape2(g,C,d,col,a,b){
  if(d.type==='hray'){const y=Math.round(a.y)+.5;g.beginPath();g.moveTo(a.x,y);g.lineTo(L.pw,y);g.stroke();g.beginPath();g.arc(a.x,y,2.5,0,7);g.fill()}
  else if(d.type==='prange'||d.type==='drange'){const up=d.b.p>=d.a.p,cc=d.type==='prange'?(up?C.up:C.dn):col;g.fillStyle=alpha(cc,.12);g.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);g.strokeStyle=cc;g.lineWidth=1.2;
    const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;g.beginPath();if(d.type==='prange'){g.moveTo(mx,a.y);g.lineTo(mx,b.y);g.moveTo(a.x,a.y);g.lineTo(b.x,a.y);g.moveTo(a.x,b.y);g.lineTo(b.x,b.y)}else{g.moveTo(a.x,my);g.lineTo(b.x,my);g.moveTo(a.x,a.y);g.lineTo(a.x,b.y);g.moveTo(b.x,a.y);g.lineTo(b.x,b.y)}g.stroke();
    const bars=Math.round(idxOf(d.b.t)-idxOf(d.a.t)),span=Math.abs(d.b.t-d.a.t),days=Math.floor(span/864e5),hrs=Math.round(span%864e5/36e5),pct=(d.b.p/d.a.p-1)*100;
    const txt=d.type==='prange'?`${fp(d.b.p-d.a.p)} (${pct>=0?'+':''}${pct.toFixed(2)}%)`:`${bars} bars · ${days?days+'d ':''}${hrs}h`;
    g.font='600 12px Inter,system-ui';const tw=g.measureText(txt).width+14,ty=Math.max(a.y,b.y)+6;g.fillStyle=cc;g.fillRect(mx-tw/2,ty,tw,20);g.fillStyle='#fff';g.textAlign='center';g.fillText(txt,mx,ty+14)}
  else if(d.type==='fibtime'){const ia=idxOf(d.a.t),ib=idxOf(d.b.t),u=ib-ia;g.font='11px Inter,system-ui';g.textAlign='left';
    FIBT.forEach((f,j)=>{const x=Math.round(X(ia+u*f))+.5;if(x<-5||x>L.pw+5)return;g.strokeStyle=alpha(FIBXC[j%FIBXC.length],.9);g.lineWidth=1;g.beginPath();g.moveTo(x,0);g.lineTo(x,L.mainH);g.stroke();g.fillStyle=FIBXC[j%FIBXC.length];g.fillText(String(f),x+3,L.mainH-6)})}
  else if(d.type==='vprof'){drawProfile(g,C,Math.round(Math.min(idxOf(d.a.t),idxOf(d.b.t))),Math.round(Math.max(idxOf(d.a.t),idxOf(d.b.t))),{x0:Math.min(a.x,b.x),x1:Math.max(a.x,b.x),rows:d.rows||24,va:70,left:true});
    g.strokeStyle=alpha(col,.6);g.setLineDash([3,3]);g.beginPath();g.moveTo(a.x,0);g.lineTo(a.x,L.mainH);g.moveTo(b.x,0);g.lineTo(b.x,L.mainH);g.stroke();g.setLineDash([])}
}
function hitPts(d,mx,my){
  const P=d.pts.map(scr);for(let i=0;i<P.length;i++)if(Math.hypot(mx-P[i].x,my-P[i].y)<9)return{d,h:'p'+i};
  let on=false;
  if(d.type==='pitch'&&P.length===3)on=pitchLines(d).some(([p,q])=>segDist(mx,my,p,q)<6);
  else if(d.type==='fibext'&&P.length===3){const x0=P[2].x,x1=Math.max(P[1].x,P[2].x)+Math.max(80,Math.abs(P[1].x-P[0].x));on=mx>=x0-4&&mx<=x1+4&&FIBX.some(f=>Math.abs(L.M.y(d.pts[2].p+(d.pts[1].p-d.pts[0].p)*f)-my)<5)}
  else if(d.type==='callout'){const b=P[1];on=Math.abs(mx-b.x)<70&&Math.abs(my-b.y)<16}
  if(!on)for(let i=1;i<P.length;i++)if(segDist(mx,my,P[i-1],P[i])<6){on=true;break}
  return on?{d,h:null}:null}

/* drawing toolbar (shows when a drawing is selected) */
const dtb=document.createElement('div');dtb.className='dtb';dtb.id='dtb';wrap.append(dtb);
function syncDtb(){const d=S.sel;if(!d||S.drag||!(S.draw[S.sym]||[]).includes(d)){dtb.style.display='none';dtb._d=null;return}
  if(dtb._d!==d||dtb._k!==JSON.stringify([d.locked,d.alert?.on,d.color])){dtb._d=d;dtb._k=JSON.stringify([d.locked,d.alert?.on,d.color]);
    dtb.innerHTML=`<span class="dtn">${TNAME[d.type]||d.type}</span><label title="Colour"><input type="color" data-a="color" value="${hex(d.color||pal().acc)}"></label>`+
      (ALERTABLE.has(d.type)?`<button data-a="alert" class="${d.alert?.on?'on':''}" title="${d.alert?.on?'Alert on: you get a notice when price crosses this drawing. Click to turn off.':'Alert me when price crosses this drawing'}">🔔</button>`:'')+
      `${d.type==='callout'||d.type==='text'?'<button data-a="edit" title="Edit text">✎</button>':''}<button data-a="lock" class="${d.locked?'on':''}" title="${d.locked?'Locked: can’t be moved. Click to unlock.':'Lock in place'}">${d.locked?'🔒':'🔓'}</button><button data-a="hide" title="Hide (find it again in the object list)">${svg('<path d="M1 9s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z"/><path d="M2 16L16 2"/>',16)}</button><button data-a="dup" title="Duplicate">⧉</button><button data-a="del" title="Delete (Del)">${svg('<path d="M3 5h12M7 5V3h4v2M5 5l1 11h6l1-11"/>',16)}</button>`}
  dtb.style.display='flex'}
dtb.addEventListener('pointerdown',e=>e.stopPropagation());
dtb.addEventListener('input',e=>{const d=dtb._d;if(d&&e.target.dataset.a==='color'){d.color=e.target.value;saveDraw();draw()}});
dtb.addEventListener('click',e=>{const a=e.target.closest('[data-a]')?.dataset.a,d=dtb._d;if(!a||!d||a==='color')return;const list=S.draw[S.sym]||[];
  if(a==='del'){pushHist();S.draw[S.sym]=list.filter(x=>x!==d);S.sel=null}
  else if(a==='lock')d.locked=!d.locked;
  else if(a==='hide'){d.hidden=true;S.sel=null;toast('Drawing hidden. Open the object list (rail) to show it again.')}
  else if(a==='dup'){pushHist();const c=JSON.parse(JSON.stringify(d));delete c.alert;const sh=pt=>({t:pt.t+ms()*5,p:pt.p});if(c.pts)c.pts=c.pts.map(sh);else for(const k of['a','b','c'])if(c[k])c[k]=sh(c[k]);list.push(c);S.sel=c}
  else if(a==='alert'){if(d.alert?.on){d.alert.on=false;toast('Alert off for this drawing.')}else{d.alert={on:true,once:true};d._side=null;try{if(window.Notification&&Notification.permission==='default')Notification.requestPermission()}catch(x){}toast(`Alert on: you’ll get a notice when ${S.sym} crosses this ${TNAME[d.type].toLowerCase()} (once). Uses your Alert delivery settings.`)}}
  else if(a==='edit'){const v=prompt('Text',d.text||'');if(v!=null){d.text=v}}
  saveDraw();dtb._d=null;syncDtb();draw()});

/* object list */
function openObjects(){let m=$('#objM');if(!m){m=document.createElement('div');m.className='modal';m.id='objM';m.innerHTML=`<div class="dlg" role="dialog" aria-label="Object list"><div class="dlgh"><h3>Drawings on <span id="objS"></span></h3><button data-close aria-label="Close">×</button></div><div class="objl" id="objL"></div><div class="dlgf"><button class="btn ghost" id="objShow">Show all</button><button class="btn ghost" id="objLock">Lock all</button><span style="flex:1"></span><button class="btn" data-close>Done</button></div></div>`;document.body.append(m);
    m.addEventListener('click',e=>{if(e.target===m||e.target.closest('[data-close]')){m.classList.remove('open');return}const list=S.draw[S.sym]||[];
      if(e.target.id==='objShow'){list.forEach(d=>d.hidden=false);S.hideDraw=false;store.set('hideDraw',false);renderRail()}
      else if(e.target.id==='objLock'){const all=list.every(d=>d.locked);list.forEach(d=>d.locked=!all)}
      else{const r=e.target.closest('[data-i]');if(!r)return;const d=list[+r.dataset.i],a=e.target.closest('[data-a]')?.dataset.a;
        if(a==='eye')d.hidden=!d.hidden;else if(a==='lock')d.locked=!d.locked;else if(a==='bell'){d.alert={on:!d.alert?.on,once:true};d._side=null}else if(a==='del'){pushHist();list.splice(+r.dataset.i,1);if(S.sel===d)S.sel=null}
        else{d.hidden=false;S.sel=d;const t=(d.pts?d.pts[0]:d.a).t,i=idxOf(t);if(i<L.start||i>S.end)S.end=Math.min(S.c.length+8,i+(L.pw/S.bw)*.6);m.classList.remove('open')}}
      saveDraw();renderObjects();draw()})}
  renderObjects();m.classList.add('open')}
function renderObjects(){const list=S.draw[S.sym]||[];$('#objS').textContent=S.sym;
  $('#objL').innerHTML=list.length?list.map((d,i)=>{const p=(d.pts?d.pts[0]:d.a);return `<div class="objr ${d.hidden?'off':''}" data-i="${i}"><span class="obji" style="color:${d.color||'var(--acc)'}">${svg(ICONS[d.type]||'<circle cx="9" cy="9" r="3"/>',16)}</span><span class="objn">${esc(TNAME[d.type]||d.type)}${d.text?` · ${esc(d.text.slice(0,24))}`:''}<small>${p?fdt(p.t)+' · '+fp(p.p):''}</small></span>${ALERTABLE.has(d.type)?`<button data-a="bell" class="${d.alert?.on?'on':''}" title="Alert when price crosses">🔔</button>`:''}<button data-a="lock" title="Lock">${d.locked?'🔒':'🔓'}</button><button data-a="eye" title="Show/hide">${d.hidden?'🙈':'👁'}</button><button data-a="del" title="Delete">✕</button></div>`}).join(''):'<div class="empty">No drawings on this symbol yet.</div>'}

/* alerts on drawings: once per crossing of the line (or of any level of a Fib), checked on every price update */
function drawLevels(d,t){const T=TNAME[d.type];
  if(d.type==='hline')return[{k:'h',p:d.a.p,n:T}];
  if(d.type==='hray')return t>=d.a.t?[{k:'h',p:d.a.p,n:T}]:[];
  if(d.type==='trend'||d.type==='ray'||d.type==='arrow')return[{k:'l',p:lineAt(d.a,d.b,t),n:T}];
  if(d.type==='channel'){const off=d.c?chanOff(d):0;return[{k:'l1',p:lineAt(d.a,d.b,t),n:'channel line'},{k:'l2',p:lineAt({t:d.a.t,p:d.a.p+off},{t:d.b.t,p:d.b.p+off},t),n:'channel line'}]}
  if(d.type==='fib')return FIB.map((f,j)=>({k:'f'+j,p:d.b.p+(d.a.p-d.b.p)*f,n:`Fib ${f}`}));
  if(d.type==='fibext'&&d.pts.length===3){const[a,b,c]=d.pts;return FIBX.map((f,j)=>({k:'x'+j,p:c.p+(b.p-a.p)*f,n:`Fib extension ${f}`}))}
  if(d.type==='pitch'&&d.pts.length===3){const[a,b,c]=d.pts,m={t:(b.t+c.t)/2,p:(b.p+c.p)/2},dt=m.t-a.t,dp=m.p-a.p;return[{k:'m',p:lineAt(a,m,t),n:'pitchfork median'},{k:'u',p:lineAt(b,{t:b.t+dt,p:b.p+dp},t),n:'pitchfork line'},{k:'d',p:lineAt(c,{t:c.t+dt,p:c.p+dp},t),n:'pitchfork line'}]}
  return[]}
function checkDrawAlerts(sym,price,t){const list=S.draw[sym];if(!list||!isFinite(price))return;let ch=false;
  for(const d of list){if(!d.alert?.on)continue;const lv=drawLevels(d,t),side=d._side||{};let hit=null;
    for(const l of lv){if(!isFinite(l.p))continue;const s=Math.sign(price-l.p);if(side[l.k]!=null&&s&&s!==side[l.k]&&!hit)hit=l;if(s)side[l.k]=s}
    d._side=side;
    if(hit){deliver(`Drawing alert: ${sym} crossed ${hit.n} at ${fp(hit.p)}`,`Last price ${fp(price)} · ${TNAME[d.type]}${d.text?' "'+d.text+'"':''}`);if(d.alert.once){d.alert.on=false;ch=true}}}
  if(ch){saveDraw();draw()}}
