/* Quant Desk core: indicators, backtest, scoring, DCF. Pure functions, no DOM. */
(function(root){
const sum=a=>a.reduce((x,y)=>x+y,0),mean=a=>a.length?sum(a)/a.length:NaN;
const std=a=>{if(a.length<2)return NaN;const m=mean(a);return Math.sqrt(sum(a.map(x=>(x-m)**2))/(a.length-1))};
const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[Math.floor(s.length/2)]};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const nan=n=>Array(n).fill(NaN);
function sma(a,n){const o=nan(a.length);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o}
function ema(a,n){const o=nan(a.length),k=2/(n+1);let p=NaN;for(let i=0;i<a.length;i++){if(i===n-1)p=mean(a.slice(0,n));else if(i>=n)p=a[i]*k+p*(1-k);if(i>=n-1)o[i]=p}return o}
function rsi(c,n=14){const o=nan(c.length);let g=0,l=0;for(let i=1;i<c.length;i++){const d=c[i]-c[i-1],u=Math.max(d,0),w=Math.max(-d,0);if(i<=n){g+=u;l+=w;if(i===n){g/=n;l/=n;o[i]=l===0?100:100-100/(1+g/l)}}else{g=(g*(n-1)+u)/n;l=(l*(n-1)+w)/n;o[i]=l===0?100:100-100/(1+g/l)}}return o}
function macdH(c){const a=ema(c,12),b=ema(c,26),m=a.map((x,i)=>x-b[i]);const s=ema(m.map(x=>isNaN(x)?0:x),9);return m.map((x,i)=>x-s[i])}
function atr(r,n=14){const o=nan(r.length);let p=NaN;for(let i=1;i<r.length;i++){const t=Math.max(r[i].h-r[i].l,Math.abs(r[i].h-r[i-1].c),Math.abs(r[i].l-r[i-1].c));if(i<n)p=isNaN(p)?t:p+t;else if(i===n){p=(p+t)/n;o[i]=p}else{p=(p*(n-1)+t)/n;o[i]=p}}return o}
function pDate(s){const m=/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/.exec(s);return m?new Date(+m[3],+m[2]-1,+m[1]):new Date(s)}
function parseCSV(t){
 const L=t.replace(/^\uFEFF/,'').trim().split(/\r?\n/);if(L.length<3)throw new Error('File needs a header and at least 2 rows.');
 const sep=L[0].includes('\t')?'\t':(L[0].includes(';')&&!L[0].includes(','))?';':',';
 const H=L[0].split(sep).map(s=>s.trim().toLowerCase().replace(/"/g,''));
 const f=(...n)=>{for(const x of n){const i=H.findIndex(h=>h===x);if(i>=0)return i}return H.findIndex(h=>n.some(x=>h.startsWith(x)))};
 const ix={d:f('date','timestamp','time'),o:f('open'),h:f('high'),l:f('low'),c:f('close','adj close','price','ltp'),v:f('volume','vol','shares traded')};
 if(ix.d<0||ix.c<0)throw new Error('Could not find Date and Close columns. Found: '+H.join(', '));
 const rows=[],q={dup:0,badOHLC:0,skipped:0,gaps:0},seen=new Set();
 for(let i=1;i<L.length;i++){
  const p=L[i].split(sep).map(s=>s.replace(/"/g,'').trim());if(p.length<2)continue;
  const dt=pDate(p[ix.d]),c=parseFloat((p[ix.c]||'').replace(/,/g,''));
  if(isNaN(dt)||isNaN(c)||c<=0){q.skipped++;continue}
  const g=k=>ix[k]>=0&&p[ix[k]]!==''&&p[ix[k]]!==undefined?parseFloat(p[ix[k]].replace(/,/g,'')):NaN;
  let o=g('o'),h=g('h'),l=g('l');if(isNaN(o))o=c;if(isNaN(h))h=c;if(isNaN(l))l=c;
  if(h<Math.max(o,c,l)-1e-9||l>Math.min(o,c,h)+1e-9)q.badOHLC++;
  const k=dt.getTime();if(seen.has(k)){q.dup++;continue}seen.add(k);
  rows.push({t:k,o,h:Math.max(h,o,c,l),l:Math.min(l,o,c,h),c,v:g('v')||0});
 }
 rows.sort((a,b)=>a.t-b.t);
 for(let i=1;i<rows.length;i++){if(Math.abs(rows[i].c/rows[i-1].c-1)>0.4)q.gaps++}
 if(rows.length<60)throw new Error('Need at least 60 valid rows; found '+rows.length+'.');
 q.hasVolume=rows.some(r=>r.v>0);q.hasOHLC=ix.o>=0&&ix.h>=0&&ix.l>=0;
 const gap=med(rows.slice(1).map((r,i)=>(r.t-rows[i].t)/864e5));
 q.gapDays=gap;q.freq=gap<0.9?'Intraday':gap<=4?'Daily':gap<=10?'Weekly':'Monthly';
 q.ppy=gap<0.9?252*6:gap<=4?252:gap<=10?52:12;
 return{rows,q};
}
function maSeries(c,n,type){return type==='EMA'?ema(c,n):sma(c,n)}
function backtest(rows,o){
 const c=rows.map(r=>r.c),F=maSeries(c,o.fast,o.type),S=maSeries(c,o.slow,o.type);
 const cost=o.cost/1e4,slip=o.slip/1e4;let cash=o.cap,sh=0,pos=0,state=0,en=null;
 const eq=[],trades=[],marks=[],inpos=[];
 for(let i=0;i<rows.length;i++){
  if(i>=1){ // decision made at close i-1, executed at open i (no look-ahead)
   const j=i-1,ok=j>=1&&!isNaN(S[j])&&!isNaN(S[j-1]);
   if(ok){if(F[j]>S[j]&&F[j-1]<=S[j-1])state=1;else if(F[j]<S[j]&&F[j-1]>=S[j-1])state=0}
   if(state&&!pos){const px=rows[i].o*(1+slip),n=Math.floor(cash/(px*(1+cost)));if(n>0){cash-=n*px*(1+cost);sh=n;pos=1;en={i,px,n};marks.push({i,t:'b'})}}
   else if(!state&&pos){const px=rows[i].o*(1-slip);cash+=sh*px*(1-cost);trades.push({ei:en.i,xi:i,pnl:(px*(1-cost)-en.px*(1+cost))*sh,ret:px*(1-cost)/(en.px*(1+cost))-1,open:false});sh=0;pos=0;marks.push({i,t:'s'})}
  }
  eq.push(cash+sh*rows[i].c);inpos.push(pos);
 }
 if(pos){const px=rows[rows.length-1].c;trades.push({ei:en.i,xi:rows.length-1,pnl:(px-en.px*(1+cost))*sh,ret:px/(en.px*(1+cost))-1,open:true})}
 return{eq,trades,marks,F,S,inpos};
}
function perf(eq,rows,ppy,inpos){
 const r=[];for(let i=1;i<eq.length;i++)r.push(eq[i]/eq[i-1]-1);
 const yrs=Math.max((rows[rows.length-1].t-rows[0].t)/(365.25*864e5),1/365);
 const tot=eq[eq.length-1]/eq[0]-1,m=mean(r),sd=std(r),dn=Math.sqrt(mean(r.map(x=>Math.min(x,0)**2)));
 let pk=eq[0],mdd=0;const dd=eq.map(v=>{pk=Math.max(pk,v);const d=v/pk-1;mdd=Math.min(mdd,d);return d});
 return{tot,cagr:eq[eq.length-1]>0?(1+tot)**(1/yrs)-1:-1,sharpe:sd>0?m/sd*Math.sqrt(ppy):NaN,sortino:dn>0?m/dn*Math.sqrt(ppy):NaN,mdd,avgdd:mean(dd),dd,vol:sd*Math.sqrt(ppy),exposure:inpos?mean(inpos):1,r};
}
function tradeStats(t){
 const w=t.filter(x=>x.pnl>0),l=t.filter(x=>x.pnl<=0),gp=sum(w.map(x=>x.pnl)),gl=-sum(l.map(x=>x.pnl));
 return{n:t.length,wins:w.length,losses:l.length,win:t.length?w.length/t.length:NaN,avgW:w.length?gp/w.length:0,avgL:l.length?-gl/l.length:0,pf:gl>0?gp/gl:(gp>0?Infinity:NaN),net:gp-gl};
}
function runAll(rows,o,ppy){
 const b=backtest(rows,o),p=perf(b.eq,rows,ppy,b.inpos),ts=tradeStats(b.trades);
 const bh=rows.map(r=>o.cap*r.c/rows[0].c),pb=perf(bh,rows,ppy);
 const k=Math.floor(rows.length*0.7),seg=(e,a,z)=>e[z-1]/e[a]-1;
 const oos={is:seg(b.eq,0,k),os:seg(b.eq,k-1,rows.length),isBH:seg(bh,0,k),osBH:seg(bh,k-1,rows.length)};
 const grid=[];
 for(const f of [Math.max(2,Math.round(o.fast/2)),o.fast,o.fast*2])for(const s of [Math.round(o.slow/2),o.slow,o.slow*2]){
  if(f>=s||s>rows.length/3)continue;const bb=backtest(rows,{...o,fast:f,slow:s}),pp=perf(bb.eq,rows,ppy);
  grid.push({f,s,tot:pp.tot,sharpe:pp.sharpe,mdd:pp.mdd,n:bb.trades.length})}
 const rs=pb.r,sr=[...p.r].sort((a,b)=>a-b),i5=Math.floor(sr.length*0.05);
 const hist=[...rs].sort((a,b)=>a-b),h5=Math.max(0,Math.floor(hist.length*0.05));
 const var95=-hist[h5],cvar95=-mean(hist.slice(0,h5+1));
 return{b,p,ts,bh,pb,oos,grid,var95,cvar95};
}
function regime(rows){
 const c=rows.map(r=>r.c),n=c.length,sn=Math.min(200,Math.floor(n/3)),m50=sma(c,Math.min(50,Math.floor(n/6))),m200=sma(c,sn),a=atr(rows),i=n-1;
 const ap=a.map((v,k)=>v/c[k]).filter(x=>!isNaN(x)),ratio=ap[ap.length-1]/med(ap.slice(-250));
 const up=m50[i]>m50[i-20],px=c[i],dist=px/m200[i]-1;let r;
 if(px>m50[i]&&m50[i]>m200[i]&&up)r=dist>0.05?'Strong bullish trend':'Weak bullish trend';
 else if(px<m50[i]&&m50[i]<m200[i]&&!up)r=dist<-0.05?'Strong bearish trend':'Weak bearish trend';
 else if((px<m50[i]&&m50[i]>m200[i])||(px>m50[i]&&m50[i]<m200[i]))r='Potential trend reversal';
 else r='Sideways / consolidation';
 return{label:r,vol:ratio>1.4?'High-volatility':ratio<0.7?'Low-volatility':'Normal volatility',ratio,m50:m50[i],m200:m200[i],sn};
}
function marketScore(rows){
 const c=rows.map(r=>r.c),n=c.length,i=n-1,sn=Math.min(200,Math.floor(n/3)),m50=sma(c,Math.min(50,Math.floor(n/6))),m200=sma(c,sn);
 const R=rsi(c)[i],H=macdH(c)[i],A=atr(rows),ap=A.map((v,k)=>v/c[k]).filter(x=>!isNaN(x));
 const t=[c[i]>m50[i],c[i]>m200[i],m50[i]>m200[i],m50[i]>m50[i-20]];
 const hasV=rows.some(r=>r.v>0);let obv=0;const ob=rows.map((r,k)=>k?(obv+=Math.sign(r.c-rows[k-1].c)*r.v):0);
 const v10=mean(rows.slice(-10).map(r=>r.v)),v50=mean(rows.slice(-50).map(r=>r.v));
 const hi=(a,z)=>Math.max(...rows.slice(a,z).map(r=>r.h)),lo=(a,z)=>Math.min(...rows.slice(a,z).map(r=>r.l));
 const ratio=ap[ap.length-1]/med(ap.slice(-250));
 const parts=[
  {n:'Trend strength',w:20,s:100*t.filter(Boolean).length/4},
  {n:'Momentum',w:20,s:clamp((R-30)/40,0,1)*50+(H>0?50:0)},
  {n:'Volume confirmation',w:15,s:hasV?((ob[i]>ob[i-20]?60:0)+(v10>v50?40:0)):null},
  {n:'Market structure',w:15,s:(hi(n-20,n)>hi(n-40,n-20)?50:0)+(lo(n-20,n)>lo(n-40,n-20)?50:0)},
  {n:'Volatility conditions',w:10,s:clamp(100-(ratio-0.5)*100/1.5,0,100)},
  {n:'Relative strength',w:10,s:null},{n:'Fundamental factors',w:10,s:null}];
 const av=parts.filter(p=>p.s!==null),W=sum(av.map(p=>p.w));
 const total=sum(av.map(p=>p.s*p.w))/W;parts.forEach(p=>p.eff=p.s===null?null:p.w/W*100);
 const band=total>=80?'Strong bullish alignment':total>=60?'Moderately bullish':total>=40?'Neutral or mixed':total>=20?'Moderately bearish':'Strong bearish alignment';
 return{parts,total,band,rsi:R,macdH:H};
}
function stockScore(x){
 const num=v=>v===''||v==null||isNaN(+v)?null:+v,g=k=>num(x[k]);
 const avg=a=>{a=a.filter(v=>v!==null);return a.length?mean(a):null};
 const ccr=g('ocf')!==null&&g('np')>0?g('ocf')/g('np'):null;
 const mp=(v,a,b)=>v===null?null:clamp((v-a)/(b-a),0,1)*100;
 const gov=g('gov'),pl=g('pledge')||0;
 const govS=gov===null?null:clamp([100,70,35,0][gov-1]-pl*1.5,0,100);
 const parts=[
  {n:'Business quality (moat)',w:15,s:g('moat')===null?null:g('moat')*10},
  {n:'Industry attractiveness',w:10,s:g('ind')},
  {n:'Revenue & earnings growth',w:15,s:avg([mp(g('rg'),0,25),mp(g('eg'),0,25)])},
  {n:'Profitability & ROCE',w:15,s:avg([mp(g('roce'),5,30),mp(g('roe'),5,30)])},
  {n:'Balance sheet strength',w:10,s:g('de')===null?null:mp(2-g('de'),0,2)},
  {n:'Cash flow quality',w:10,s:ccr===null?null:mp(ccr,0.3,1.1)},
  {n:'Management & governance',w:10,s:govS},
  {n:'Valuation (P/E vs sector)',w:10,s:g('pe')!==null&&g('spe')>0?mp(1.6-g('pe')/g('spe'),0,1):null},
  {n:'Market & technical strength',w:5,s:g('tech')}];
 const av=parts.filter(p=>p.s!==null),W=sum(av.map(p=>p.w));
 if(av.length<4)return{error:'Fill at least 4 scoring inputs so the score is meaningful.'};
 const total=sum(av.map(p=>p.s*p.w))/W;parts.forEach(p=>p.eff=p.s===null?null:p.w/W*100);
 const flags=[];
 if(gov>=3)flags.push('Elevated governance risk');if(pl>25)flags.push('Promoter pledge above 25%');
 if(ccr!==null&&ccr<0.6)flags.push('Cash conversion below 0.6x (earnings not backed by cash)');
 if(g('de')>2)flags.push('Debt-to-equity above 2');
 if(g('pe')!==null&&g('spe')>0&&g('pe')>1.5*g('spe'))flags.push('P/E more than 1.5x sector');
 const band=total>=90?'Exceptional quality candidate':total>=80?'Very strong candidate':total>=70?'Attractive research candidate':total>=60?'Average or developing candidate':total>=50?'Below-average candidate':'Weak research candidate';
 return{parts,total,band,flags,ccr,fcf:g('ocf')!==null&&g('capex')!==null?g('ocf')-g('capex'):null,covered:av.length,capped:flags.length&&total>=70};
}
function dcf(p){
 const{fcf,g,wacc,tg,net,sh}=p;if(!(wacc>tg)||!(sh>0)||!(fcf>0))return null;
 let f=fcf,pv=0;for(let y=1;y<=5;y++){const gy=g+(tg-g)*(y-1)/5;f*=1+gy;pv+=f/(1+wacc)**y}
 const ev=pv+f*(1+tg)/(wacc-tg)/(1+wacc)**5;return{ev,eq:ev-net,ps:(ev-net)/sh};
}
function scenarios(p){
 const b={...p},d={...p,g:p.g-0.05,wacc:p.wacc+0.015,tg:p.tg-0.01},u={...p,g:p.g+0.05,wacc:p.wacc-0.01,tg:p.tg+0.005};
 return{bear:dcf(d),base:dcf(b),bull:dcf(u)};
}
function demo(seed){
 let s=seed||42;const rnd=()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 const gauss=()=>Math.sqrt(-2*Math.log(rnd()+1e-12))*Math.cos(2*Math.PI*rnd());
 const rows=[];let p=1000,d=new Date(2019,0,1);
 while(rows.length<1500){d=new Date(d.getTime()+864e5);if(d.getDay()%6===0)continue;
  const ph=rows.length/1500,mu=ph<0.25?0.0007:ph<0.4?-0.0009:ph<0.75?0.0008:-0.0003,vol=ph>0.38&&ph<0.45?0.02:0.01;
  const o=p*(1+0.002*gauss()),c=o*(1+mu+vol*gauss());rows.push({t:d.getTime(),o,h:Math.max(o,c)*(1+0.004*rnd()),l:Math.min(o,c)*(1-0.004*rnd()),c,v:Math.round(1e6*(1+0.3*gauss()+Math.abs(c/o-1)*20))});p=c}
 return rows;
}
const API={tradeStats,med,clamp,sum,pDate,sma,ema,rsi,macdH,atr,parseCSV,backtest,perf,runAll,regime,marketScore,stockScore,dcf,scenarios,demo,mean,std};
if(typeof module!=='undefined')module.exports=API;else root.Q=API;
})(this);
