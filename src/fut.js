/* ---------- futures data (OKX public API: works from the US, allows browser access) ---------- */
// Binance and Bybit futures data are blocked from the US, so these come from OKX's USDT perpetual for the same coin.
// History OKX keeps: open interest and long/short about 60 days on 1H (years on 1D), funding about 3 months,
// liquidations only the most recent orders (the app keeps collecting them while it's open).
const OKX='https://www.okx.com/api/v5';
const FUT={};   // key -> {t:[], v:{}, at, busy, err}
const okxInst=sym=>{const m=/^([A-Z0-9]+)USDT$/.exec(sym);return m?m[1]+'-USDT-SWAP':null};
const okxPer=tf=>({'1m':'5m','3m':'5m','5m':'5m','15m':'15m','30m':'30m','1h':'1H','2h':'2H','4h':'4H','6h':'6H','12h':'12H','1d':'1D','3d':'3D','1w':'1W','1M':'1M'})[tf]||'1H';
async function okx(path){const r=await fetch(OKX+path);if(!r.ok)throw new Error('OKX '+r.status);const j=await r.json();if(j.code!=='0')throw new Error(j.msg||('OKX code '+j.code));return j.data}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function okxPaged(base,pages,tsOf){let out=[],end='';for(let k=0;k<pages;k++){const d=await okx(base+(end?`&end=${end}`:''));if(!d.length)break;out=out.concat(d);const last=+tsOf(d[d.length-1]);end=last-1;if(d.length<100)break;await sleep(250)}return out}
const FSRC={
  oi:{label:'open interest',load:async(inst,per,since,pages)=>{const d=await okxPaged(`/rubik/stat/contracts/open-interest-history?instId=${inst}&period=${per}&limit=100`,pages,r=>r[0]);return d.map(r=>[+r[0],{oi:+r[3],oiCcy:+r[2]}])}},
  lsr:{label:'long/short ratio',load:async(inst,per,since,pages)=>{const d=await okxPaged(`/rubik/stat/contracts/long-short-account-ratio-contract?instId=${inst}&period=${per}&limit=100`,pages,r=>r[0]);return d.map(r=>[+r[0],{r:+r[1]}])}},
  taker:{label:'taker volume',load:async(inst,per,since,pages)=>{const d=await okxPaged(`/rubik/stat/taker-volume-contract?instId=${inst}&period=${per}&limit=100&unit=2`,pages,r=>r[0]);return d.map(r=>[+r[0],{s:+r[1],b:+r[2]}])}},
  fund:{label:'funding',load:async(inst)=>{let out=[],after='';for(let k=0;k<4;k++){const d=await okx(`/public/funding-rate-history?instId=${inst}&limit=100${after?`&after=${after}`:''}`);if(!d.length)break;out=out.concat(d);after=d[d.length-1].fundingTime;if(d.length<100)break;await sleep(250)}
    return out.map(r=>[+r.fundingTime,{f:+r.realizedRate||+r.fundingRate}])}},
  liq:{label:'liquidations',load:async(inst)=>{const uly=inst.replace('-SWAP',''),ct=await ctVal(inst),d=await okx(`/public/liquidation-orders?instType=SWAP&uly=${uly}&state=filled&limit=100`);
    const key='liq:'+inst,old=store.get(key,[]),seen=new Set(old.map(x=>x[0]+':'+x[3]+':'+x[1]));
    for(const g of d)for(const x of g.details||[]){const t=+x.ts,usd=+x.sz*ct*(+x.bkPx),side=x.posSide==='long'?1:-1,k=t+':'+side+':'+usd;if(!seen.has(k)){seen.add(k);old.push([t,usd,+x.bkPx,side])}}
    old.sort((a,b)=>a[0]-b[0]);const keep=old.slice(-4000);store.set(key,keep);return keep.map(r=>[r[0],{usd:r[1],side:r[3]}])}}};
const CTV={};async function ctVal(inst){if(CTV[inst])return CTV[inst];const d=await okx(`/public/instruments?instType=SWAP&instId=${inst}`);return CTV[inst]=+(d[0]?.ctVal||1)}
function futGet(kind){const inst=okxInst(S.sym);if(!inst)return{err:`No OKX perpetual for ${S.sym}`};const per=kind==='fund'||kind==='liq'?'':okxPer(S.tf),key=kind+'|'+inst+'|'+per;let E=FUT[key];
  const stale=!E||(Date.now()-E.at>(kind==='liq'?3e4:6e4));
  if(stale&&!(E&&E.busy)){E=FUT[key]=E||{rows:[],at:0};E.busy=true;const first=!E.rows.length,pages=first?15:1;
    FSRC[kind].load(inst,per,S.c[0]?.t,pages).then(rows=>{const m=new Map(E.rows);for(const[t,v]of rows)m.set(t,v);E.rows=[...m].sort((a,b)=>a[0]-b[0]);E.err=null}).catch(e=>{E.err=`Couldn’t load ${FSRC[kind].label} from OKX (${e.message})`})
      .finally(()=>{E.busy=false;E.at=Date.now();recalc(false);buildLegend();draw()})}
  return E}
// value at each chart bar: the latest OKX point at or before the bar's close
function futAlign(E,f,D){const n=D.time.length,out=new Array(n).fill(null),R=E.rows,bar=n>1?D.time[1]-D.time[0]:36e5;if(!R.length)return out;let j=0;
  for(let i=0;i<n;i++){const end=D.time[i]+bar;while(j<R.length&&R[j][0]<end)j++;out[i]=j>0?f(R[j-1][1]):null}return out}
function futPlots(kind,D,mk){const E=futGet(kind);if(E.err&&!E.rows?.length)throw new Error(E.err);if(!E.rows.length)throw new Error('Loading OKX '+FSRC[kind].label+'…');return mk(E,D)}
// per-bar sums (taker volume buckets and liquidations happen inside a bar, not at its close)
function futSum(E,f,D){const n=D.time.length,out=new Array(n).fill(null),bar=n>1?D.time[1]-D.time[0]:36e5;let j=0;const R=E.rows;
  for(let i=0;i<n;i++){let s=null;while(j<R.length&&R[j][0]<D.time[i])j++;let k=j;while(k<R.length&&R[k][0]<D.time[i]+bar){s=(s||0)+f(R[k][1]);k++}j=k;out[i]=s}
  if(R.length){const t0=R[0][0];for(let i=0;i<n;i++)if(D.time[i]+bar<=t0)out[i]=null;else if(out[i]==null)out[i]=0}return out}
Object.assign(DEFS,{
  oi:{n:'Open Interest (OKX perp, USD)',s:'OI',cat:'Futures data',inp:{},f:D=>futPlots('oi',D,(E,D)=>[pl('Open interest',futAlign(E,x=>x.oi,D),K.blue,'area')])},
  fund:{n:'Funding Rate (OKX perp, % per 8h)',s:'Funding',cat:'Futures data',inp:{},f:D=>futPlots('fund',D,(E,D)=>{const v=futAlign(E,x=>x.f*100,D);return{plots:[pl('Funding %',v,K.blue,'hist',{cols:v.map(x=>x==null?null:x>=0?K.green:K.red)})],levels:[0,.01]}})},
  lsr:{n:'Long/Short Account Ratio (OKX perp)',s:'L/S',cat:'Futures data',inp:{},f:D=>futPlots('lsr',D,(E,D)=>({plots:[pl('Long/short',futAlign(E,x=>x.r,D),K.purple)],levels:[1]}))},
  taker:{n:'Taker Buy vs Sell (OKX perp, USD)',s:'Taker',cat:'Futures data',inp:{},f:D=>futPlots('taker',D,(E,D)=>{const v=futSum(E,x=>x.b-x.s,D);return{plots:[pl('Buy − sell',v,K.teal,'hist',{cols:v.map(x=>x==null?null:x>=0?K.green:K.red)})],levels:[0]}})},
  liq:{n:'Liquidations (OKX perp, USD)',s:'Liqs',cat:'Futures data',inp:{},f:D=>futPlots('liq',D,(E,D)=>{const lo=futSum(E,x=>x.side>0?x.usd:0,D),sh=futSum(E,x=>x.side<0?-x.usd:0,D);
    return{plots:[pl('Longs liquidated',lo,K.red,'hist'),pl('Shorts liquidated',sh,K.green,'hist')],levels:[0]}})}});
setInterval(()=>{if(S.studies.some(st=>['oi','fund','lsr','taker','liq'].includes(st.id)&&!st.hide)){recalc(false);draw()}},30000);
