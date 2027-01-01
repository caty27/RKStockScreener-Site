/* Quant Desk lab: strategies, portfolio, forecast validation, screener, industries. Pure functions. */
(function(root){
const Q=root.Q||require('./core.js');
const{sma,rsi,macdH,atr,mean,std,med,clamp,sum,tradeStats,perf,pDate}=Q;
const NA=Array;const mp=(v,a,b)=>v===null||v===undefined||isNaN(v)?null:clamp((v-a)/(b-a),0,1)*100;
const avg=a=>{a=a.filter(v=>v!==null&&!isNaN(v));return a.length?mean(a):null};
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
/* ---------- portfolio ---------- */
function parseWide(t){const L=t.replace(/^\uFEFF/,'').trim().split(/\r?\n/),sep=L[0].includes('\t')?'\t':(L[0].includes(';')&&!L[0].includes(','))?';':',';
 const H=L[0].split(sep).map(s=>s.trim().replace(/"/g,''));if(H.length<3)throw new Error('Need a Date column and at least 2 instrument columns.');
 const rows=[];for(let i=1;i<L.length;i++){const p=L[i].split(sep).map(s=>s.replace(/"/g,'').trim()),d=pDate(p[0]);if(isNaN(d))continue;rows.push([d.getTime(),...p.slice(1).map(v=>parseFloat(v.replace(/,/g,'')))])}
 rows.sort((a,b)=>a[0]-b[0]);const dates=[],px=H.slice(1).map(()=>[]);
 rows.forEach(r=>{if(dates.length&&dates[dates.length-1]===r[0])return;dates.push(r[0]);px.forEach((a,j)=>a.push(r[j+1]))});
 const keep=[],names=[],out=[];px.forEach((a,j)=>{const miss=a.filter(v=>!(v>0)).length;if(miss/a.length>0.2)return;let last=a.find(v=>v>0);out.push(a.map(v=>{if(v>0)last=v;return last}));names.push(H[j+1])});
 if(dates.length<60||out.length<2)throw new Error('Need 60+ dates and 2+ usable instruments; got '+dates.length+' dates, '+out.length+' instruments.');
 return{dates,names,px:out}}
/* ---------- breadth, industries, screener ---------- */
function industries(fund,mom){const by={};fund.forEach(f=>{if(f.sector)(by[f.sector]=by[f.sector]||[]).push(f)});const m=(A,k)=>{const v=A.map(x=>x[k]).filter(x=>x!==null&&!isNaN(x));return v.length?med(v):null};
 const rows=Object.entries(by).map(([sector,A])=>{const rg=m(A,'rg'),eg=m(A,'eg'),roe=m(A,'roe'),pe=m(A,'pe'),de=m(A,'de'),moat=m(A,'moat');
  const parts=[{n:'Growth',w:20,s:avg([mp(rg,0,25),mp(eg,0,25)])},{n:'Profitability',w:15,s:mp(roe,5,30)},{n:'Competitive advantage',w:15,s:moat===null?null:moat*10},{n:'Valuation',w:10,s:pe===null?null:mp(40-pe,0,28)},{n:'Balance sheet',w:5,s:de===null?null:mp(2-de,0,2)},
   {n:'Demand outlook',w:15,s:null},{n:'Policy & regulation',w:10,s:null},{n:'Earnings visibility',w:5,s:null},{n:'Global competitiveness',w:5,s:null}];
  const av=parts.filter(p=>p.s!==null),W=sum(av.map(p=>p.w)),score=av.length?sum(av.map(p=>p.s*p.w))/W:null,mo=mom[sector];
  let status='No price data';if(mo)status=mo.b50<.35||mo.rs3<-.05?'Weak':(mo.rs3>.03&&mo.b50>.6)?'Strongly improving':mo.rs3>0?'Improving':mo.rs3>-.02?'Stable':'Deteriorating';
  return{sector,n:A.length,rg,eg,roe,pe,de,score,used:W,status,rs3:mo?mo.rs3:null,b50:mo?mo.b50:null,r6:mo?mo.r6:null}}).filter(r=>r.score!==null).sort((a,b)=>b.score-a.score);return rows}
function autoDCF(f){const g=avg([f.rg,f.eg]);if(!(f.fcf>0&&f.shares>0&&f.price>0)||g===null)return null;const gg=clamp(g/100,.04,.15),S=Q.scenarios({fcf:f.fcf,g:gg,wacc:.12,tg:.04,net:f.netdebt||0,sh:f.shares});
 return S.base?{bear:S.bear&&S.bear.ps,base:S.base.ps,bull:S.bull&&S.bull.ps,mos:S.base.ps/f.price-1,g:gg}:null}
const SCORE_CATS=[['Growth',15],['Profitability',15],['Balance sheet',10],['Cash flow',10],['Valuation',15],['Income',4],['Ownership & governance',8],['Momentum',8],['Risk & stability',5],['Liquidity',3],['Industry',5],['Business quality',2]];
function score2(f,x){const has=v=>v!=null&&!isNaN(v),f1=(v,u='')=>has(v)?(+v).toFixed(1)+u:'N/A',spe=x.spe,iv=x.iv;
 const ccr=has(f.ocf)&&f.np>0?f.ocf/f.np:null,fcfy=has(f.fcf)&&f.mcap>0?f.fcf/f.mcap*100:null,tv=has(f.v1m)&&f.price>0?f.v1m*f.price/1e7:null;
 const graham=f.eps>0&&f.bv>0?Math.sqrt(22.5*f.eps*f.bv):null,loss=has(f.np)&&f.np<=0,peg=f.pe>0&&f.eg>0?f.pe/f.eg:null,P=[],add=(cat,label,d,s,key,dir,tol)=>P.push({cat,label,d,key,dir,tol,s:s==null||isNaN(s)?null:clamp(s,0,100)});
 add('Growth','Revenue growth (year on year)',f1(f.rg,'%'),mp(f.rg,0,25),'rg',1,2);add('Growth','Earnings growth (year on year)',f1(f.eg,'%'),mp(f.eg,0,25),'eg',1,2);add('Growth','Sales growth, 3-year CAGR',f1(f.sg3,'%'),mp(f.sg3,0,20),'sg3',1,2);
 add('Profitability','Return on equity',f1(f.roe,'%'),mp(f.roe,5,30),'roe',1,2);add('Profitability','Return on capital employed',f1(f.roce,'%'),mp(f.roce,5,30),'roce',1,2);add('Profitability','Operating margin (last year)',f1(f.opm,'%'),mp(f.opm,5,30),'opm',1,2);add('Profitability','Net profit margin',f1(f.pm,'%'),mp(f.pm,3,25),'pm',1,1);
 add('Balance sheet','Debt to equity',has(f.de)?f.de.toFixed(2):'N/A',has(f.de)?mp(2-f.de,0,2):null,'de',-1,0.1);add('Balance sheet','Interest cover (EBIT ÷ interest)',has(f.ic)?f.ic.toFixed(1)+'x':'N/A',mp(f.ic,1.5,10),'ic',1,0.5);add('Balance sheet','Current ratio',has(f.curr)?f.curr.toFixed(2):'N/A',mp(f.curr,0.8,2),'curr',1,0.1);
 add('Cash flow','Operating cash flow ÷ net profit',has(ccr)?ccr.toFixed(2)+'x':'N/A',mp(ccr,0.3,1.1),'ccr',1,0.1);add('Cash flow','Free cash flow yield',f1(fcfy,'%'),mp(fcfy,0,8),'fcfy',1,0.5);
 const okpe=has(f.pe)&&f.pe>0&&spe>0;
 add('Valuation','P/E versus industry median',loss?'loss-making':okpe?f.pe.toFixed(1)+' vs '+spe.toFixed(1):'N/A',loss?5:okpe?mp(1.6-f.pe/spe,0,1):null,'pe',-1,1);
 add('Valuation','PEG (P/E ÷ earnings growth)',has(peg)?peg.toFixed(2):'N/A',has(peg)?mp(2.5-peg,0,2):null);
 add('Valuation','Rough DCF value versus price',iv?((iv.mos>=0?'+':'')+(iv.mos*100).toFixed(0)+'%'):'N/A',iv?mp(iv.mos,-0.5,0.5):null);
 add('Valuation','Price versus Graham value',graham&&f.price?(f.price/graham).toFixed(2)+'x':'N/A',graham&&f.price?mp(1.5-f.price/graham,0,0.8):null);
 add('Income','Dividend yield',f1(f.dy,'%'),mp(f.dy,0,3),'dy',1,0.2);
 add('Ownership & governance','Promoter/insider holding',f1(f.ph,'%'),mp(f.ph,15,65),'ph',1,3);add('Ownership & governance','Promoter pledge',f1(f.pledge,'%'),has(f.pledge)?mp(40-f.pledge,0,40):null,'pledge',-1,1);
 add('Ownership & governance','Governance rating (analyst input)',has(f.gov)?f.gov+' of 4':'N/A',has(f.gov)?[100,70,35,0][f.gov-1]:null);add('Ownership & governance','Institutional holding',f1(f.ih,'%'),mp(f.ih,3,35),'ih',1,3);
 add('Momentum','6-month price move',f1(f.r6,'%'),mp(f.r6,-10,40),'r6',1,3);add('Momentum','12-month price move',f1(f.r12,'%'),mp(f.r12,-15,50),'r12',1,3);add('Momentum','Price vs 200-day average',f1(f.s200,'%'),mp(f.s200,-10,20),'s200',1,3);
 add('Risk & stability','Volatility (annual)',f1(f.vol,'%'),has(f.vol)?mp(60-f.vol,0,45):null,'vol',-1,3);add('Risk & stability','Worst fall in the period',f1(f.dd,'%'),has(f.dd)?mp(70+f.dd,0,60):null,'dd',1,3);
 add('Liquidity','Average daily traded value',has(tv)?'₹'+tv.toFixed(1)+' Cr':'N/A',has(tv)?mp(Math.log10(tv+0.01),-1,1.5):null,'tv',1,0.5);
 add('Industry','Industry attractiveness',f1(x.ind),has(x.ind)?x.ind:null);
 add('Business quality','Competitive-advantage score (analyst input)',has(f.moat)?f.moat+'/10':'N/A',has(f.moat)?f.moat*10:null);
 const cats=SCORE_CATS.map(([name,w])=>{const ps=P.filter(p=>p.cat===name),av=ps.filter(p=>p.s!==null);return{name,w,params:ps,s:av.length?mean(av.map(p=>p.s)):null,nav:av.length}});
 const av=cats.filter(c=>c.s!==null),W=sum(av.map(c=>c.w));if(av.length<2)return{error:'Fewer than two scoring categories have data.'};
 cats.forEach(c=>c.eff=c.s===null?null:c.w/W*100);const total=sum(av.map(c=>c.s*c.w))/W,coverage=W/100,nAvail=P.filter(p=>p.s!==null).length;
 const flags=[];if(f.gov>=3)flags.push('Elevated governance risk');if(f.pledge>25)flags.push('Promoter pledge above 25%');if(ccr!==null&&ccr<0.6)flags.push('Profit not backed by cash (cash conversion below 0.6x)');
 if(f.de>2)flags.push('Debt-to-equity above 2');if(has(f.ic)&&f.ic<1.5)flags.push('Interest cover below 1.5x');if(okpe&&f.pe>1.5*spe)flags.push('P/E more than 1.5x the industry');if(loss)flags.push('Loss-making');if(f.s200<-20)flags.push('Trading far below its 200-day average');if(tv!==null&&tv<0.5)flags.push('Thinly traded (under ₹0.5 Cr a day)');
 const band=total>=90?'Exceptional':total>=80?'Very strong':total>=70?'Attractive':total>=60?'Average':total>=50?'Below average':'Weak';
 return{total,band,cats,coverage,nAvail,nTotal:P.length,conf:coverage>=0.75?'High':coverage>=0.5?'Medium':'Low',flags,ccr,fcfy,tv,graham}}
function screen(fund,ind){const sm={};fund.forEach(f=>{if(f.pe>0&&f.sector)(sm[f.sector]=sm[f.sector]||[]).push(f.pe)});const im={};ind.forEach(r=>im[r.sector]=r.score);
 return fund.map(f=>{const spe=sm[f.sector]&&sm[f.sector].length>=3?med(sm[f.sector]):null,iv=autoDCF(f),indS=im[f.sector]??null,sc=score2(f,{spe,ind:indS,iv});
  const ccr=f.ocf!=null&&f.np>0?f.ocf/f.np:null,chk=[[f.roce??f.roe,v=>v>=18],[f.de,v=>v<=.5],[f.rg,v=>v>=10],[ccr,v=>v>=.8],[f.gov,v=>v<=2]].filter(([v])=>v!=null&&!isNaN(v));
  const quality=chk.length>=3&&chk.every(([v,t])=>t(v)),under=f.pe>0&&spe&&f.pe<.85*spe&&(ccr==null||ccr>=.8)&&(f.de==null||f.de<=1)&&!!iv&&iv.mos>0,trap=f.pe>0&&spe&&f.pe<.7*spe&&((ccr!=null&&ccr<.6)||f.eg<0||f.de>1.5);
  const base={...f,spe,iv,ccr,ind:indS,quality,under,trap};
  return sc.error?{...base,score:null,band:'Not scored',conf:'None',flags:[],cats:[],nAvail:0,nTotal:29,coverage:0}:{...base,score:sc.total,band:sc.band,conf:sc.conf,flags:sc.flags,cats:sc.cats,nAvail:sc.nAvail,nTotal:sc.nTotal,coverage:sc.coverage,tv:sc.tv,graham:sc.graham,fcfy:sc.fcfy}})
  .sort((a,b)=>(b.score??-1)-(a.score??-1))}
function parseFund(t){const L=t.replace(/^\uFEFF/,'').trim().split(/\r?\n/),sep=L[0].includes('\t')?'\t':',',H=L[0].split(sep).map(s=>s.trim().toLowerCase().replace(/"/g,''));
 if(!H.includes('ticker'))throw new Error('Fundamentals CSV needs a "ticker" column.');
 const numK=['mcap','rg','eg','roe','roce','de','pe','ocf','np','capex','fcf','shares','netdebt','price','chg','moat','gov','pledge','r1','r3','r6','r12','s50','s200','vol','dd','hi','lo','rsi','bv','pb','eps','dy','ph','ih','v1m','v1w','ta','opm','opm4','sg3','h52','l52','hm','lm','ath','atl','beta','peg','fpe','eve','ev','pm','om','gm','roa','curr','quick','ebitda','rev','payout','fyavg','flt','ps','cash','debt','tgt','tgtlo','tgthi','nan','eqg','fv','ic','debtd','invd','payd','ccc','roe4','roce4','fii'];
 return L.slice(1).map(l=>{const p=l.split(sep).map(s=>s.replace(/"/g,'').trim()),o={};H.forEach((h,i)=>o[h]=p[i]);numK.forEach(k=>{const v=parseFloat(o[k]);o[k]=isNaN(v)?null:v});o.sector=o.sector||'Unclassified';o.name=o.name||o.ticker;return o}).filter(o=>o.ticker)}
function pxStats(a,dates){const n=a.length,c=a[n-1],mean_=k=>mean(a.slice(-k)),r=k=>n>k?(c/a[n-1-k]-1)*100:null,lr=a.slice(1).map((v,i)=>Math.log(v/a[i]));let pk=a[0],dd=0;a.forEach(v=>{pk=Math.max(pk,v);dd=Math.min(dd,v/pk-1)});
 const w=a.slice(-252),d=new Date(dates[n-1]),mi=dates.map((t,i)=>i).filter(i=>{const x=new Date(dates[i]);return x.getMonth()===d.getMonth()&&x.getFullYear()===d.getFullYear()}),mm=mi.map(i=>a[i]);
 const h52=Math.max(...w),l52=Math.min(...w),ath=Math.max(...a),atl=Math.min(...a),dt=i=>new Date(dates[i]).toISOString().slice(0,10);
 return{price:+c.toFixed(2),chg:+r(1).toFixed(2),r1:+r(21).toFixed(2),r3:+r(63).toFixed(2),r6:+r(126).toFixed(2),r12:n>252?+r(252).toFixed(2):null,s50:+((c/mean_(50)-1)*100).toFixed(2),s200:+((c/mean_(200)-1)*100).toFixed(2),
  vol:+(std(lr)*Math.sqrt(252)*100).toFixed(2),dd:+(dd*100).toFixed(2),h52,l52,hm:Math.max(...mm),lm:Math.min(...mm),ath,atl,athd:dt(a.indexOf(ath)),atld:dt(a.indexOf(atl)),atb:'2y',hi:+((c/h52-1)*100).toFixed(2),lo:+((c/l52-1)*100).toFixed(2)}}
function demoUniverse(){const sec=[['Information Technology',.18,.28,22,.05],['Banks',.12,.14,14,.9],['Pharma',.14,.17,28,.15],['Autos',.1,.15,20,.3]],W={dates:[],names:[],px:[]},fund=[],R=rng(5);
 let k=0;sec.forEach(([s,rg,roe,pe,de],si)=>{for(let j=0;j<4;j++){k++;const rows=Q.demo(100+k),nm=`DEMO${k}`,cl=rows.map(r=>r.c);if(!W.dates.length)W.dates=rows.map(r=>r.t);W.names.push(nm);W.px.push(cl);
  const J=()=>.7+.6*R(),st=pxStats(cl,W.dates),pr=st.price;fund.push({ticker:nm,name:`Demo ${s} ${j+1}`,sector:s,cap:['Large','Mid','Small','Micro'][(k-1)%4],mcap:1e11*J()*10,rg:rg*100*J(),eg:rg*100*J()*1.1,roe:roe*100*J(),roce:roe*100*J()*1.1,de:de*J(),pe:pe*J(),ocf:100*J(),np:90*J(),capex:30*J(),fcf:70*J(),shares:10,netdebt:20,
   bv:pr*.4,pb:2.5,eps:pr/(pe*J()),dy:2*R(),ph:30+40*R(),ih:10+25*R(),v1m:1e6*J(),v1w:1e6*J(),ta:5e3*J(),opm:12+12*R(),opm4:14,sg3:rg*100*J(),moat:3+6*R(),gov:1+Math.floor(R()*3),pledge:R()*10,pm:8+10*R(),ic:3+8*R(),curr:1+R(),beta:.8+.6*R(),tgt:pr*(1.1+.3*R()),tgtlo:pr*.9,tgthi:pr*1.5,nan:8,rec:'buy',roe4:roe*100,roce4:roe*100,...st})}});
 W.names.push('DEMO-NIFTY');W.px.push(Q.demo(7).map(r=>r.c));return{W,fund,idx:Q.demo(7)}}
function outcomes(px){const n=px.length,h=n>=300?126:63;if(n<h+60)return null;const r=[];for(let i=0;i+h<n;i++)r.push(px[i+h]/px[i]-1);const s=[...r].sort((a,b)=>a-b),q=p=>s[Math.min(s.length-1,Math.floor(p*s.length))];
 return{h,n:r.length,p10:q(.1),p50:q(.5),p90:q(.9),worst:s[0],best:s[s.length-1],pos:r.filter(x=>x>0).length/r.length}}
function phases(px,thr0){if(px.length<60)return null;for(const thr of(thr0?[thr0]:[.2,.15,.1])){let hi=px[0],lo=px[0],hiI=0,loI=0,dir=0,start=0;const legs=[];
 for(let i=1;i<px.length;i++){const p=px[i];
  if(dir===0){if(p>hi){hi=p;hiI=i}if(p<lo){lo=p;loI=i}if(p>=lo*(1+thr)){dir=1;start=loI;hi=p;hiI=i}else if(p<=hi*(1-thr)){dir=-1;start=hiI;lo=p;loI=i}}
  else if(dir===1){if(p>hi){hi=p;hiI=i}if(p<=hi*(1-thr)){legs.push({t:'bull',a:start,b:hiI,chg:hi/px[start]-1});dir=-1;start=hiI;lo=p;loI=i}}
  else{if(p<lo){lo=p;loI=i}if(p>=lo*(1+thr)){legs.push({t:'bear',a:start,b:loI,chg:lo/px[start]-1});dir=1;start=loI;hi=p;hiI=i}}}
 if(legs.length>=2||thr===.1){const st=t=>{const L=legs.filter(x=>x.t===t);return L.length?{n:L.length,avg:mean(L.map(x=>x.chg)),best:t==='bull'?Math.max(...L.map(x=>x.chg)):Math.min(...L.map(x=>x.chg)),days:mean(L.map(x=>x.b-x.a))}:null};
  return{thr,bull:st('bull'),bear:st('bear'),now:{t:dir===1?'bull':dir===-1?'bear':'range',chg:px[px.length-1]/px[start]-1,days:px.length-1-start}}}}return null}
function outlook(price,o){const rows=[];
 if(o.dcf&&o.dcf.bear!=null&&o.dcf.bull!=null)rows.push({k:'dcf',label:'What the business may be worth',lab:['Pessimistic value','Expected value','Optimistic value'],bear:o.dcf.bear,base:o.dcf.base,bull:o.dcf.bull,note:'A rough cash-flow valuation per share: if growth disappoints, as expected, or beats expectations'});
 if(o.an&&o.an.lo>0&&o.an.hi>o.an.lo&&o.an.mean>0){const up=(o.an.mean/price-1)*100;rows.push({k:'an',label:'What analysts expect',lab:['Lowest target','Average target','Highest target'],fixed:true,bear:o.an.lo,base:Math.min(Math.max(o.an.mean,o.an.lo),o.an.hi),bull:o.an.hi,
  note:`${o.an.n?o.an.n+' analysts':'Analysts'} who follow this stock publish price targets (collected by Yahoo Finance). Their average target is ${Math.abs(up).toFixed(0)}% ${up>=0?'above':'below'} today's price${o.an.rec?'; their consensus rating is "'+String(o.an.rec).replace('_',' ')+'"':''}. Targets are opinions and are often optimistic.`})}
 if(o.oc)rows.push({k:'hist',label:'What happened in similar past periods',lab:['Bad period','Typical period','Good period'],bear:price*(1+o.oc.p10),base:price*(1+o.oc.p50),bull:price*(1+o.oc.p90),note:`This stock's own results over ${o.oc.h} trading days: a bad period (1 in 10), a typical one, and a good one (1 in 10)`});
 if(o.vol>0){const s=o.vol/100;rows.push({k:'vol',label:'How far the price swings in a year',lab:['Low end of swing','Today','High end of swing'],bear:price*Math.exp(-s),base:price,bull:price*Math.exp(s),note:'The usual one-year ups and downs, covering roughly two years out of three'})}
 if(o.ph&&o.ph.bull&&o.ph.bear)rows.push({k:'ph',label:'Past rallies and falls',lab:['Typical fall','Today','Typical rise'],bear:price*(1+o.ph.bear.avg),base:price,bull:price*(1+o.ph.bull.avg),note:'The average size of this stock\'s earlier falls and rises'});
 rows.forEach(r=>{if(r.fixed)return;const a=[r.bear,r.base,r.bull].sort((x,y)=>x-y);r.bear=a[0];r.base=a[1];r.bull=a[2]});
 return{rows,sum:rows.length>=2?{bear:med(rows.map(r=>r.bear)),base:med(rows.map(r=>r.base)),bull:med(rows.map(r=>r.bull))}:null}}
function beta(sd,sp,idxRows,n=500){const m=new Map(idxRows.map(r=>[new Date(r.t).toISOString().slice(0,10),r.c])),a=[],b=[];let pa=null,pb=null;
 for(let i=Math.max(0,sd.length-n);i<sd.length;i++){const q=m.get(new Date(sd[i]).toISOString().slice(0,10));if(q==null)continue;if(pa!=null){a.push(sp[i]/pa-1);b.push(q/pb-1)}pa=sp[i];pb=q}
 if(a.length<60)return null;const ma=mean(a),mb=mean(b);let c=0,va=0,vb=0;for(let i=0;i<a.length;i++){c+=(a[i]-ma)*(b[i]-mb);va+=(a[i]-ma)**2;vb+=(b[i]-mb)**2}return{beta:c/vb,corr:c/Math.sqrt(va*vb),n:a.length}}
const CYCLICAL=/metal|oil|gas|auto|realty|real estate|capital goods|construction|chemical|textile|mining|cement|power|shipping/i;
function report(r,all,det){const has=v=>v!=null&&!isNaN(v),f1=v=>(+v).toFixed(1),scored=all.filter(x=>x.score!=null),same=scored.filter(x=>x.sector===r.sector),peers=same.filter(x=>x.ticker!==r.ticker),M={};
 ['rg','eg','sg3','roe','roce','opm','pm','de','ic','curr','ccr','fcfy','pe','dy','ph','ih','r6','r12','s200','vol','dd','tv'].forEach(k=>{const v=peers.map(x=>x[k]).filter(has);M[k]=v.length>=3?med(v):null});
 const vs=(k,u='%')=>M[k]!=null?` (industry median ${f1(M[k])}${u})`:'',S=[],W=[];
 if(has(r.rg)){if(r.rg>=15)S.push(`Revenue growing ${f1(r.rg)}% year on year${vs('rg')}`);else if(r.rg<0)W.push(`Revenue shrinking ${f1(r.rg)}% year on year${vs('rg')}`);else if(M.rg!=null&&r.rg<M.rg-5)W.push(`Revenue growth of ${f1(r.rg)}% trails peers${vs('rg')}`)}
 if(has(r.eg)){if(r.eg>=15)S.push(`Earnings growing ${f1(r.eg)}% year on year${vs('eg')}`);else if(r.eg<0)W.push(`Earnings falling ${f1(r.eg)}% year on year${vs('eg')}`)}
 if(has(r.roe)){if(r.roe>=18)S.push(`High return on equity ${f1(r.roe)}%${vs('roe')}`);else if(r.roe<8)W.push(`Low return on equity ${f1(r.roe)}%${vs('roe')}`)}
 if(has(r.roce)){if(r.roce>=18)S.push(`High return on capital employed ${f1(r.roce)}%`);else if(r.roce<8)W.push(`Low return on capital employed ${f1(r.roce)}%`)}
 if(has(r.de)){if(r.de<=0.3)S.push(`Low debt: debt-to-equity ${r.de.toFixed(2)}${vs('de','')}`);else if(r.de>1)W.push(`High debt: debt-to-equity ${r.de.toFixed(2)}${vs('de','')}`)}
 if(has(r.ccr)){if(r.ccr>=1)S.push(`Profits are backed by cash: operating cash flow is ${r.ccr.toFixed(2)}x net profit`);else if(r.ccr<0.6)W.push(`Profits not backed by cash: operating cash flow is only ${r.ccr.toFixed(2)}x net profit`)}
 if(has(r.np)&&r.np<=0)W.push('Currently not profitable, so earnings multiples do not apply');
 else if(has(r.pe)&&r.pe>0&&M.pe!=null){if(r.pe<0.8*M.pe)S.push(`Cheaper than industry peers: P/E ${f1(r.pe)} vs median ${f1(M.pe)}`);else if(r.pe>1.3*M.pe)W.push(`More expensive than industry peers: P/E ${f1(r.pe)} vs median ${f1(M.pe)}`)}
 if(r.iv){if(r.iv.mos>=0.2)S.push(`Trades ${f1(r.iv.mos*100)}% below the rough base-case DCF value`);else if(r.iv.mos<=-0.2)W.push(`Trades ${f1(-r.iv.mos*100)}% above the rough base-case DCF value`)}
 if(has(r.r12)){if(r.r12>=20&&r.s200>0)S.push(`Strong price trend: ${f1(r.r12)}% over 12 months and above its 200-day average`);else if(r.r12<=-15||r.s200<-10)W.push(`Weak price trend: ${f1(r.r12)}% over 12 months${has(r.s200)?', '+f1(r.s200)+'% vs 200-day average':''}`)}
 if(has(r.dd)&&r.dd<=-40)W.push(`Fell as much as ${f1(-r.dd)}% from a peak in the period covered`);
 if(has(r.hi)&&r.hi<=-30)W.push(`${f1(-r.hi)}% below its 52-week high`);
 if(has(r.vol)&&r.vol>=50)W.push(`Very volatile: about ${f1(r.vol)}% annualised`);
 if(has(r.mcap)&&r.mcap<5e9)W.push('Very small company (market cap below about ₹500 Cr): thin trading and limited disclosure are real risks');
 if(has(r.moat)){if(r.moat>=7)S.push(`Strong competitive-advantage score ${f1(r.moat)}/10 (analyst input)`);else if(r.moat<=3)W.push(`Weak competitive-advantage score ${f1(r.moat)}/10 (analyst input)`)}
 if(r.gov===1)S.push('Low governance risk rating (analyst input)');if(r.gov>=3)W.push('Elevated governance risk rating (analyst input)');
 if(has(r.pledge)&&r.pledge>=25)W.push(`Promoters have pledged ${f1(r.pledge)}% of their shares`);
 const gaps=[['roce','ROCE'],['moat','competitive-advantage score'],['gov','governance rating'],['pledge','promoter pledge'],['fcf','free cash flow'],['pe','P/E'],['ph','promoter/insider holding']].filter(([k])=>!has(r[k])).map(x=>x[1]);
 const q=det&&det.fin&&det.fin.q||[],qq=q.length>=2&&q[1].rev>0?(q[0].rev/q[1].rev-1)*100:null,qy=q.length>=5&&q[4].rev>0?(q[0].rev/q[4].rev-1)*100:null;
 const mk=()=>{const a=[];a.add=(w,t,why)=>a.push({t,w,why});return a},SS=mk(),WW=mk(),O=mk(),T=mk(),tgtUp=has(r.tgt)&&r.price>0?(r.tgt/r.price-1)*100:null;
 if(has(r.roe)&&has(r.roce)&&r.roe>=15&&r.roce>=15)SS.add(3,`High returns on capital: ROE ${f1(r.roe)}%, ROCE ${f1(r.roce)}%`,'The business earns a lot on the money invested in it, which tends to compound shareholder wealth over time.');
 if(has(r.de)&&r.de<=0.5)SS.add(2,`Conservative debt (debt-to-equity ${r.de.toFixed(2)})`,'Low borrowing means the company can survive a bad year without being forced to sell assets or raise money on poor terms.');
 if(has(r.ccr)&&r.ccr>=0.9)SS.add(2,`Reported profit converts to cash (${r.ccr.toFixed(2)}x)`,'Profits that arrive as cash are harder to fake and can fund dividends, expansion or debt repayment.');
 if(has(r.ph)&&r.ph>=50)SS.add(2,`Insiders/promoters hold about ${f1(r.ph)}%`,'Owners with a large stake gain or lose alongside you, which usually aligns their decisions with shareholders.');
 if(has(r.sg3)&&r.sg3>=12)SS.add(3,`Sales compounding ${f1(r.sg3)}% a year over 3 years`,'Sustained sales growth over several years is a stronger sign than one good quarter.');
 if(has(r.opm)&&r.opm>=15)SS.add(2,`Healthy operating margin ${f1(r.opm)}%${vs('opm')}`,'A wide margin gives room to absorb cost increases or price cuts.');
 if(has(r.ic)&&r.ic>=5)SS.add(2,`Comfortable interest cover (${f1(r.ic)}x)`,'Operating profit is several times the interest bill, so lenders are well protected.');
 if(has(r.dy)&&r.dy>=2)SS.add(1,`Pays a dividend yield of ${f1(r.dy)}%`,'Regular dividends return part of the profit to you in cash.');
 if(qy!=null&&qy>=15)SS.add(2,`Latest quarter sales up ${f1(qy)}% on the same quarter last year`,'Recent momentum suggests demand is still growing.');
 if(has(r.moat)&&r.moat>=7)SS.add(2,`Strong competitive-advantage score ${f1(r.moat)}/10 (analyst input)`,'A durable advantage helps a company defend its profits against rivals.');
 if(has(r.tv)&&r.tv>=10)SS.add(1,`Easy to trade (about ₹${r.tv.toFixed(0)} Cr a day)`,'High trading volume means you can usually buy or sell without moving the price much.');
 if((has(r.roe)&&r.roe<10)||(has(r.roce)&&r.roce<10))WW.add(3,`Modest returns on capital (ROE ${has(r.roe)?f1(r.roe)+'%':'N/A'}, ROCE ${has(r.roce)?f1(r.roce)+'%':'N/A'})`,'The business earns little on the money invested, so growth adds less value to shareholders.');
 if(has(r.de)&&r.de>1)WW.add(3,`Heavy borrowing (debt-to-equity ${r.de.toFixed(2)})`,'High debt raises risk: a slowdown or higher interest rates can hit profits hard.');
 if(has(r.ic)&&r.ic<2)WW.add(3,`Thin interest cover (${f1(r.ic)}x)`,'Operating profit barely covers the interest bill, leaving little cushion.');
 if(has(r.ccr)&&r.ccr<0.6)WW.add(3,`Cash flow lags reported profit (${r.ccr.toFixed(2)}x)`,'Profit that does not turn into cash can signal aggressive accounting or money stuck in receivables and inventory.');
 if(has(r.np)&&r.np<=0)WW.add(3,'Currently not profitable','Loss-making companies burn cash and may need to raise money, which can dilute existing shareholders.');
 if(has(r.eg)&&r.eg<0)WW.add(2,`Earnings falling (${f1(r.eg)}% year on year)`,'Shrinking profits usually pull the share price down unless the dip is temporary.');
 if(has(r.ph)&&r.ph<25)WW.add(1,`Low insider/promoter holding (${f1(r.ph)}%)`,'A small owner stake can mean weaker alignment between management and shareholders.');
 if(has(r.sg3)&&r.sg3<5)WW.add(2,`Slow sales growth over 3 years (${f1(r.sg3)}% a year)`,'Little growth limits how much profits can rise without cost cutting.');
 if(has(r.opm)&&r.opm<8)WW.add(2,`Thin operating margin (${f1(r.opm)}%)`,'A narrow margin means a small rise in costs can wipe out profit.');
 if(has(r.curr)&&r.curr<1)WW.add(1,`Current liabilities exceed current assets (ratio ${r.curr.toFixed(2)})`,'Short-term bills are larger than short-term resources, which can strain cash.');
 if(qq!=null&&qq<-10)WW.add(2,`Latest quarter sales fell ${f1(-qq)}% from the previous quarter`,'A sharp sequential drop can be a warning sign, though some businesses are seasonal.');
 if(has(r.tv)&&r.tv<1)WW.add(2,`Thinly traded (about ₹${r.tv.toFixed(1)} Cr a day)`,'Low volume makes it hard to buy or sell without moving the price.');
 if(has(r.pledge)&&r.pledge>=25)WW.add(3,`High promoter pledge (${f1(r.pledge)}%)`,'If the share price falls, lenders can sell pledged shares, which pushes the price down further.');
 if(M.pe!=null&&has(r.pe)&&r.pe>0&&r.pe<0.85*M.pe&&(!has(r.eg)||r.eg>0))O.add(2,`Valuation below industry (P/E ${f1(r.pe)} vs ${f1(M.pe)})`,'If growth holds, the market may eventually pay a price closer to the industry level.');
 if(r.iv&&r.iv.mos>=0.2)O.add(3,`Trades about ${f1(r.iv.mos*100)}% below a rough DCF value`,'If the company delivers the cash flows assumed, the price has room to rise towards that value.');
 if(has(r.eg)&&has(r.rg)&&r.eg>r.rg+5&&r.eg>0)O.add(2,'Profits growing faster than sales','Operating leverage lifts returns when costs grow slower than revenue, if it persists.');
 if(has(r.hi)&&r.hi<=-25&&has(r.roe)&&r.roe>=15)O.add(2,`Profitable business ${f1(-r.hi)}% below its 52-week high`,'Weak sentiment can create an opening, but the fall may also reflect a real problem worth investigating.');
 if(has(r.de)&&r.de<=0.3)O.add(1,'Low debt leaves room to invest or acquire','The balance sheet can fund expansion without straining finances.');
 if(has(r.ind)&&r.ind>=65)O.add(2,`Industry ranks well on growth and profitability (score ${f1(r.ind)})`,'A strong industry lifts most companies in it.');
 if(qy!=null&&qy>=20)O.add(2,`Strong sales momentum (latest quarter ${f1(qy)}% higher than a year ago)`,'Accelerating sales can lead to upgrades in expectations.');
 if(tgtUp!=null&&tgtUp>=20)O.add(1,`Analysts\' average target is ₹${r.tgt.toFixed(0)} (${f1(tgtUp)}% above the price)`,'Analysts covering the stock see room to rise, though targets are often optimistic.');
 if(has(r.mcap)&&r.mcap<2e10&&has(r.sg3)&&r.sg3>=15)O.add(2,'Small base with fast growth','Small companies growing quickly can scale a long way, with higher risk.');
 if(M.pe!=null&&has(r.pe)&&r.pe>1.3*M.pe)T.add(3,`Premium valuation (P/E ${f1(r.pe)} vs industry ${f1(M.pe)})`,'High expectations are priced in, so disappointing results can cause a sharp fall.');
 if(has(r.eg)&&r.eg<0)T.add(2,`Falling earnings (${f1(r.eg)}% year on year)`,'If the decline continues, valuation and price are likely to suffer.');
 if(CYCLICAL.test(r.sector||''))T.add(2,'Cyclical industry','Profits swing with the economic cycle and with commodity or demand shifts, so good years may not last.');
 if(has(r.ind)&&r.ind<=40)T.add(2,`Industry scores low on growth and profitability (${f1(r.ind)})`,'A weak industry makes it harder for any company in it to stand out.');
 if(has(r.s200)&&r.s200<0)T.add(1,`Price is below its 200-day average (${f1(r.s200)}%)`,'The market is currently cautious, and downtrends can persist.');
 if(has(r.vol)&&r.vol>=45)T.add(1,`High volatility (${f1(r.vol)}% a year)`,'Large swings can mean sharp short-term losses even if the business is fine.');
 if(has(r.beta)&&r.beta>1.3)T.add(1,`High sensitivity to the market (beta ${r.beta.toFixed(2)})`,'The stock tends to fall more than the market in a sell-off.');
 if(has(r.de)&&r.de>1)T.add(2,'Debt makes profits sensitive to interest rates','Higher rates or refinancing trouble would hit earnings directly.');
 if(qq!=null&&qq<-10)T.add(1,`Sales slipped ${f1(-qq)}% in the latest quarter`,'If the slowdown is not seasonal, earnings may follow.');
 if(has(r.mcap)&&r.mcap<5e9)T.add(2,'Small size','Limited disclosure, thin trading and dependence on a few customers or events raise the risk.');
 if(has(r.pledge)&&r.pledge>=25)T.add(2,'Pledged shares can be sold by lenders in a fall','Forced selling can deepen a price decline.');
 if(tgtUp!=null&&tgtUp<=-10)T.add(1,`Price is ${f1(-tgtUp)}% above the analysts\' average target`,'The market may already be paying more than analysts think the stock is worth.');
 T.add(1,'Market-wide sell-offs and policy changes','Almost every stock falls in a broad market decline, whatever its fundamentals.');
 const best=l=>[...l].sort((a,b)=>b.w-a.w).slice(0,8),pts=l=>sum(l.map(x=>x.w)),sp=pts(SS),wp=pts(WW),op=pts(O),tp=pts(T),net=50+50*((sp+op)-(wp+tp))/Math.max(1,sp+op+wp+tp);
 const mon=['Next quarterly results: does revenue growth hold near '+(has(r.rg)?f1(r.rg)+'%':'its recent pace')+' and do margins stay stable?'];
 if(!has(r.ccr)||r.ccr<0.8)mon.push('Operating cash flow versus reported profit (cash conversion)');
 if(!has(r.de)||r.de>0.5)mon.push('Interest cover and when the debt falls due');
 if(!has(r.pledge)||r.pledge>10||!has(r.gov))mon.push('Promoter pledge, auditor remarks, related-party transactions and regulatory notices in exchange filings');
 if(has(r.pe)&&M.pe!=null&&r.pe>M.pe)mon.push('Whether earnings growth justifies the premium valuation to peers');
 mon.push('Sector news that moves every company in this industry together');mon.push('Any new results or filings that change the growth, margin or debt figures used here');
 const top=peers.filter(x=>x.score!=null).slice(0,5);
 return{S,W,M,rank:[...same].sort((a,b)=>b.score-a.score).findIndex(x=>x.ticker===r.ticker)+1,nSector:same.length,gaps,mon,peers:top,sw:{S:best(SS),W:best(WW),O:best(O),T:best(T),pts:{S:Math.min(100,sp*10),W:Math.min(100,wp*10),O:Math.min(100,op*10),T:Math.min(100,tp*10)},net:Math.round(net),label:net>=62?'Favourable':net>=45?'Balanced':'Cautious'}}}
function verdict(r,R,out){const s=[],f=(v,d=0)=>(+v).toLocaleString('en-IN',{maximumFractionDigits:d});
 s.push(`${r.name} (${r.ticker}) is a ${r.cap?r.cap.toLowerCase()+'-cap ':''}${r.sector?r.sector+' ':''}stock with a research score of ${r.score.toFixed(0)}/100 (${r.band.toLowerCase()}; ${r.conf.toLowerCase()} confidence, ${r.nAvail} of ${r.nTotal} measures available).`);
 if(R.S.length)s.push('Main positives: '+R.S.slice(0,2).join('; ')+'.');if(R.W.length)s.push('Main concerns: '+R.W.slice(0,2).join('; ')+'.');
 if(out&&out.sum&&r.price){const p=r.price,pc_=v=>((v/p-1)*100).toFixed(0)+'%';s.push(`Blending business value, its own history and volatility gives a rough range of ₹${f(out.sum.bear)} (bear, ${pc_(out.sum.bear)}) to ₹${f(out.sum.bull)} (bull, +${((out.sum.bull/p-1)*100).toFixed(0)}%) around the current ₹${f(p,2)}. This is a map of possibilities, not a forecast.`)}
 if(r.flags.length)s.push('Red flags to check: '+r.flags.slice(0,3).join('; ')+'.');return s.join(' ')}
const API={score2,phases,outlook,beta,verdict,pxStats,outcomes,report,parseWide,industries,screen,parseFund,demoUniverse,autoDCF};
if(typeof module!=='undefined')module.exports=API;else root.L=API;
})(typeof window!=='undefined'?window:this);
