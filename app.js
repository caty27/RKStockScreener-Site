const $=id=>document.getElementById(id),pc=v=>isFinite(v)?(v*100).toFixed(1)+'%':'n/a',n2=v=>isFinite(v)?v.toFixed(2):'n/a',cl=v=>v>=0?'pos':'neg';
const money=v=>isFinite(v)?Math.round(v).toLocaleString('en-IN'):'n/a';
let D=null;
document.querySelectorAll('nav [data-t]').forEach(b=>b.onclick=()=>{document.querySelectorAll('nav [data-t]').forEach(x=>x.setAttribute('aria-selected',x===b));document.querySelectorAll('main section').forEach(s=>s.classList.toggle('on',s.id===b.dataset.t))});
function load(rows,q,name){D={rows,q};const a=rows[0],z=rows[rows.length-1],d=t=>new Date(t).toISOString().slice(0,10);
 const w=[];if(q.badOHLC)w.push(q.badOHLC+' rows with inconsistent OHLC (High/Low repaired in memory only)');if(q.dup)w.push(q.dup+' duplicate dates removed');if(q.skipped)w.push(q.skipped+' unreadable rows skipped');if(q.gaps)w.push(q.gaps+' daily moves above 40%: possible split or bonus. Use adjusted prices.');if(q.freq==='Intraday')w.push('Intraday data: results are indicative only');if(q.hasVolume===false&&!q.closesOnly)w.push('No volume column in this file');
 $('dq').innerHTML=`<h3>${name}</h3><p>${rows.length} rows, ${d(a.t)} to ${d(z.t)}, ${q.freq.toLowerCase()} data. Original file is never changed.</p>`+(w.length?w.map(x=>`<span class="pill warn">${x}</span>`).join(''):'<span class="pill">No data issues found</span>')}
$('f').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{const{rows,q}=Q.parseCSV(r.result);load(rows,q,f.name);$('err').innerHTML=''}catch(x){D=null;$('err').innerHTML=`<div class=msg>${x.message}</div>`}};r.readAsText(f)};
$('demo').onclick=()=>{const rows=Q.demo();load(rows,{dup:0,badOHLC:0,skipped:0,gaps:0,hasVolume:true,freq:'Daily',ppy:252},'Synthetic demo data (random, not a real instrument)')};
function chart(cv,title,xs,ser,yl,mk){const W=cv.width=Math.max(600,cv.clientWidth*2),H=cv.height=520,x=cv.getContext('2d'),P={l:100,r:30,t:70,b:80};x.fillStyle='#fff';x.fillRect(0,0,W,H);
 let lo=1/0,hi=-1/0;ser.forEach(s=>s.d.forEach(v=>{if(isFinite(v)){lo=Math.min(lo,v);hi=Math.max(hi,v)}}));if(lo===hi){lo--;hi++}
 const X=i=>P.l+i/(xs.length-1)*(W-P.l-P.r),Y=v=>H-P.b-(v-lo)/(hi-lo)*(H-P.t-P.b);
 x.font='22px system-ui';x.fillStyle='#000';x.strokeStyle='#e2e2e2';x.lineWidth=1;x.textAlign='right';
 for(let k=0;k<=4;k++){const v=lo+(hi-lo)*k/4,y=Y(v);x.beginPath();x.moveTo(P.l,y);x.lineTo(W-P.r,y);x.stroke();x.fillText(Math.abs(v)>=1000?Math.round(v).toLocaleString('en-IN'):v.toFixed(2),P.l-8,y+7)}
 x.textAlign='center';for(let k=0;k<=4;k++){const i=Math.round((xs.length-1)*k/4);x.fillText(new Date(xs[i]).toISOString().slice(0,7),X(i),H-P.b+30)}
 x.font='bold 26px system-ui';x.textAlign='left';x.fillText(title,P.l,36);x.font='20px system-ui';x.fillText(yl,P.l,58);x.textAlign='center';x.fillText('Date (YYYY-MM)',W/2,H-10);
 ser.forEach(s=>{x.beginPath();x.strokeStyle=s.c||'#000';x.lineWidth=s.w||2.5;x.setLineDash(s.dash||[]);let st=false;s.d.forEach((v,i)=>{if(!isFinite(v)){st=false;return}st?x.lineTo(X(i),Y(v)):x.moveTo(X(i),Y(v));st=true});x.stroke()});x.setLineDash([]);
 (mk||[]).forEach(m=>{const px=X(m.i),py=Y(ser[0].d[m.i]),b=m.t==='b';x.beginPath();x.fillStyle=b?'#000':'#fff';x.strokeStyle='#000';x.lineWidth=2;const d=b?-1:1;x.moveTo(px,py+d*-14*-1*0);x.moveTo(px,py+(b?16:-16));x.lineTo(px-10,py+(b?32:-32));x.lineTo(px+10,py+(b?32:-32));x.closePath();x.fill();x.stroke()});
 let lx=W-P.r-10;x.textAlign='right';[...ser].reverse().forEach(s=>{x.font='20px system-ui';x.fillStyle='#000';x.fillText(s.n,lx,58);const w=x.measureText(s.n).width;x.beginPath();x.strokeStyle=s.c||'#000';x.lineWidth=3;x.setLineDash(s.dash||[]);x.moveTo(lx-w-50,52);x.lineTo(lx-w-10,52);x.stroke();x.setLineDash([]);lx-=w+70});
 if(mk&&mk.length){x.textAlign='left';x.fillStyle='#000';x.font='18px system-ui';x.fillText('Filled triangle = buy, hollow = sell',P.l,H-38)}}
function run(){if(!D){$('err').innerHTML='<div class=msg>Load a CSV or the demo data first.</div>';return}
 const o={fast:+$('fast').value,slow:+$('slow').value,type:$('type').value,cap:+$('cap').value,cost:+$('cost').value,slip:+$('slip').value};
 if(!(o.fast>=2&&o.slow>o.fast&&o.cap>0&&o.cost>=0&&o.slip>=0)){$('err').innerHTML='<div class=msg>Fast must be at least 2 and smaller than slow; capital must be positive; costs cannot be negative.</div>';return}
 if(o.slow>D.rows.length/3){$('err').innerHTML=`<div class=msg>Slow period ${o.slow} is too long for ${D.rows.length} rows. Use at most ${Math.floor(D.rows.length/3)}.</div>`;return}
 $('err').innerHTML='';const R=D.rows,A=Q.runAll(R,o,D.q.ppy),rg=Q.regime(R),sc=Q.marketScore(R),{p,pb,ts}=A,xs=R.map(r=>r.t),c=R.map(r=>r.c);
 const row=(n,a,b,f)=>`<tr><td>${n}</td><td>${f(a)}</td><td>${f(b)}</td></tr>`;
 const net=p.tot>0&&ts.net>0,beats=p.tot>pb.tot;let v=[];
 v.push(net?`<b>Profitable after costs</b>: ${pc(p.tot)} total return on ${money(o.cap)}.`:'<b>Not profitable after costs.</b>');
 v.push(beats?`It beat buy-and-hold (${pc(pb.tot)}) over this sample.`:`It did <b>not</b> beat buy-and-hold (${pc(pb.tot)}).`);
 v.push(`Max drawdown ${pc(p.mdd)} against ${pc(pb.mdd)} for buy-and-hold; exposure ${pc(p.exposure)} of the time.`);
 v.push(`Out-of-sample (last 30%): strategy ${pc(A.oos.os)} vs buy-and-hold ${pc(A.oos.osBH)}.`+(A.oos.os<0&&A.oos.is>0?' Positive in-sample but negative out-of-sample is a classic overfitting sign.':''));
 if(ts.n<30)v.push(`<b>Only ${ts.n} trades: statistically unreliable.</b> Treat this as a description of history, not evidence of an edge.`);
 const pos=A.grid.filter(g=>g.tot>0).length;v.push(`Parameter stability: ${pos} of ${A.grid.length} neighbouring settings were profitable.`);
 $('out').innerHTML=`<div class=card><h2>Result</h2><ul>${v.map(x=>`<li>${x}</li>`).join('')}</ul></div>
 <div class=card><h2>Market read: ${rg.label}</h2><span class=pill>${rg.vol}</span><span class=pill>Score ${sc.total.toFixed(0)}/100: ${sc.band}</span><span class=pill>RSI ${n2(sc.rsi)}</span>
 <p class=note>Regime is a rule-based classification from price vs ${Math.min(50,Math.floor(R.length/6))}- and ${rg.sn}-bar averages and volatility. It is not a confirmed market condition.</p>
 <div class=tw><table><tr><th>Factor</th><th>Weight used</th><th>Score</th></tr>${sc.parts.map(x=>`<tr><td>${x.n}</td><td>${x.eff===null?'excluded (no data)':x.eff.toFixed(0)+'%'}</td><td>${x.s===null?'N/A':x.s.toFixed(0)}</td></tr>`).join('')}</table></div></div>
 <div class=card><h2>Strategy vs buy-and-hold</h2><div class=tw><table><tr><th></th><th>Strategy (net)</th><th>Buy &amp; hold</th></tr>
 ${row('Final capital',A.b.eq.at(-1),A.bh.at(-1),money)}${row('Total return',p.tot,pb.tot,pc)}${row('CAGR',p.cagr,pb.cagr,pc)}${row('Volatility (ann.)',p.vol,pb.vol,pc)}${row('Sharpe (rf=0)',p.sharpe,pb.sharpe,n2)}${row('Sortino',p.sortino,pb.sortino,n2)}${row('Max drawdown',p.mdd,pb.mdd,pc)}${row('Avg drawdown',p.avgdd,pb.avgdd,pc)}</table></div>
 <h3>Trades</h3><div class=tw><table><tr><th>Trades</th><th>Wins</th><th>Losses</th><th>Win rate</th><th>Avg win</th><th>Avg loss</th><th>Profit factor</th></tr><tr><td>${ts.n}</td><td>${ts.wins}</td><td>${ts.losses}</td><td>${pc(ts.win)}</td><td>${money(ts.avgW)}</td><td>${money(ts.avgL)}</td><td>${n2(ts.pf)}</td></tr></table></div>
 <p class=note>Buy-and-hold daily 95% VaR ${pc(A.var95)}, CVaR ${pc(A.cvar95)} (historical). An open trade at the end is marked at the last close.</p></div>
 <div class=card><h2>Charts</h2><canvas id=c1></canvas><canvas id=c2></canvas><canvas id=c3></canvas></div>
 <div class=card><h2>Sensitivity: nearby settings</h2><div class=tw><table><tr><th>Fast / Slow</th><th>Return</th><th>Sharpe</th><th>Max DD</th><th>Trades</th></tr>${A.grid.map(g=>`<tr><td>${g.f} / ${g.s}</td><td class=${cl(g.tot)}>${pc(g.tot)}</td><td>${n2(g.sharpe)}</td><td>${pc(g.mdd)}</td><td>${g.n}</td></tr>`).join('')}</table></div><p class=note>Do not pick the best row. Look for a broad region that works.</p></div>`;
 chart($('c1'),`Price with ${o.type}(${o.fast}) and ${o.type}(${o.slow})`,xs,[{n:'Close',d:c,w:2},{n:o.type+' '+o.fast,d:A.b.F,c:'#555',dash:[10,6]},{n:o.type+' '+o.slow,d:A.b.S,c:'#999',dash:[2,6],w:3}],'Price',A.b.marks);
 chart($('c2'),'Equity curve vs buy-and-hold',xs,[{n:'Strategy (net)',d:A.b.eq},{n:'Buy & hold',d:A.bh,c:'#777',dash:[10,6]}],'Portfolio value');
 chart($('c3'),'Drawdown',xs,[{n:'Strategy',d:p.dd.map(x=>x*100)},{n:'Buy & hold',d:pb.dd.map(x=>x*100),c:'#777',dash:[10,6]}],'Drawdown from peak (%)')}
$('run').onclick=run;
let ip=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();ip=e;$('inst').hidden=false});$('inst').onclick=async()=>{if(ip){ip.prompt();ip=null;$('inst').hidden=true}};
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
