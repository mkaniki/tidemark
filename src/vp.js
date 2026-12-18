/* ---------- volume profile: visible range (indicator) and fixed range (drawing tool) ---------- */
// Each candle's volume is spread over the price rows its high-low range covers. Buy/sell split uses Binance's
// taker-buy volume when available, otherwise the candle's direction. POC = busiest row; value area = the rows
// around the POC holding 70% of the volume.
function profileOf(i0,i1,rows){const c=S.c;i0=Math.max(0,i0);i1=Math.min(c.length-1,i1);if(i1<i0)return null;
  let lo=Infinity,hi=-Infinity;for(let i=i0;i<=i1;i++){lo=Math.min(lo,c[i].l);hi=Math.max(hi,c[i].h)}if(!(hi>lo))return null;
  const step=(hi-lo)/rows,buy=new Float64Array(rows),sell=new Float64Array(rows);
  for(let i=i0;i<=i1;i++){const b=c[i],v=b.v||0;if(!v)continue;const br=b.tb!=null&&b.tb>=0&&b.tb<=v?b.tb/v:(b.c>=b.o?1:0),span=Math.max(b.h-b.l,step*1e-6);
    const r0=Math.max(0,Math.floor((b.l-lo)/step)),r1=Math.min(rows-1,Math.floor((b.h-lo)/step));
    for(let r=r0;r<=r1;r++){const a=Math.max(b.l,lo+r*step),z=Math.min(b.h,lo+(r+1)*step),f=b.h>b.l?Math.max(0,z-a)/span:1/(r1-r0+1),x=v*f;buy[r]+=x*br;sell[r]+=x*(1-br)}}
  const tot=new Float64Array(rows);let poc=0,sum=0;for(let r=0;r<rows;r++){tot[r]=buy[r]+sell[r];sum+=tot[r];if(tot[r]>tot[poc])poc=r}
  return{lo,hi,step,buy,sell,tot,poc,sum}}
function valueArea(P,pct){let a=P.poc,b=P.poc,acc=P.tot[P.poc];const goal=P.sum*pct/100;
  while(acc<goal&&(a>0||b<P.tot.length-1)){const up=b<P.tot.length-1?P.tot[b+1]:-1,dn=a>0?P.tot[a-1]:-1;if(up>=dn){b++;acc+=up}else{a--;acc+=dn}}return[a,b]}
function drawProfile(g,C,i0,i1,o){const P=profileOf(i0,i1,o.rows||24);if(!P)return;const[va0,va1]=valueArea(P,o.va||70),mx=Math.max(...P.tot)||1;
  const W=o.left?Math.max(60,(o.x1-o.x0)*.7):(o.x1-o.x0);
  for(let r=0;r<P.tot.length;r++){const yT=L.M.y(P.lo+(r+1)*P.step),yB=L.M.y(P.lo+r*P.step),h=Math.max(1,Math.abs(yB-yT)-1),y=Math.min(yT,yB)+.5,inVA=r>=va0&&r<=va1,a=inVA?.5:.22;
    const wb=P.buy[r]/mx*W,ws=P.sell[r]/mx*W;
    if(o.left){g.fillStyle=alpha(C.up,a);g.fillRect(o.x0,y,wb,h);g.fillStyle=alpha(C.dn,a);g.fillRect(o.x0+wb,y,ws,h)}
    else{g.fillStyle=alpha(C.up,a);g.fillRect(o.x1-wb-ws,y,wb,h);g.fillStyle=alpha(C.dn,a);g.fillRect(o.x1-ws,y,ws,h)}}
  const yp=Math.round(L.M.y(P.lo+(P.poc+.5)*P.step))+.5,xa=o.left?o.x0:o.x1-W,xb=o.left?Math.max(o.x1,o.x0+W):o.x1;
  g.strokeStyle='#ff9800';g.lineWidth=1.5;g.beginPath();g.moveTo(xa,yp);g.lineTo(xb,yp);g.stroke();
  g.setLineDash([4,3]);g.lineWidth=1;g.strokeStyle=alpha(C.ink,.45);for(const r of[va0,va1+1]){const y=Math.round(L.M.y(P.lo+r*P.step))+.5;g.beginPath();g.moveTo(xa,y);g.lineTo(xb,y);g.stroke()}g.setLineDash([]);
  g.font='600 11px Inter,system-ui';g.fillStyle='#ff9800';g.textAlign=o.left?'left':'right';g.fillText('POC '+fp(P.lo+(P.poc+.5)*P.step),o.left?xa+4:xb-4,yp-4)}
DEFS.vpvr={n:'Volume Profile (visible range)',s:'VPVR',cat:'Volume',ov:1,inp:{rows:24,width:30,va:70},f:()=>({plots:[]})};
