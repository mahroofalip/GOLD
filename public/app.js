const $=id=>document.getElementById(id);
const money=n=>Number.isFinite(n)?n.toFixed(2):'—';

// User-controlled, locally generated alert tones. No external audio files required.
let alertAudio=null, soundsEnabled=false, previousDecision=null, previousFeedStatus=null, previousCandidate=null;
const soundIds=['soundBuy','soundSell','soundWait','soundForming','soundStale'];
function getAudio(){
 const AC=window.AudioContext||window.webkitAudioContext;
 if(!AC)return null;
 if(!alertAudio)alertAudio=new AC();
 if(alertAudio.state==='suspended')alertAudio.resume();
 return alertAudio;
}
function playAlert(kind){
 if(!soundsEnabled)return;
 const selectId={BUY:'soundBuy',SELL:'soundSell',WAIT:'soundWait',FORMING:'soundForming',STALE:'soundStale'}[kind];
 const style=$(selectId)?.value||'none';
 if(style==='none')return;
 const ac=getAudio();if(!ac)return;
 const volume=(Number($('alertVolume')?.value??45)/100)*0.16;
 if(volume<=0)return;
 const patterns={
  chime:[[880,0,.16],[1175,.19,.22]],
  triple:[[660,0,.13],[880,.16,.13],[1175,.32,.2]],
  bell:[[740,0,.42]],
  sonar:[[520,0,.12],[780,.16,.28]],
  siren:[[660,0,.18],[990,.2,.18],[660,.4,.18],[990,.6,.25]],
  double:[[660,0,.12],[440,.2,.18]],
  soft:[[330,0,.3]]
 };
 const notes=patterns[style]||patterns.soft;
 notes.forEach(([freq,delay,duration])=>{
  const osc=ac.createOscillator(),gain=ac.createGain(),start=ac.currentTime+delay;
  osc.type=style==='bell'?'sine':'triangle';osc.frequency.setValueAtTime(freq,start);
  if(style==='siren')osc.frequency.linearRampToValueAtTime(freq===660?990:660,start+duration);
  gain.gain.setValueAtTime(0.0001,start);gain.gain.exponentialRampToValueAtTime(volume,start+.018);
  gain.gain.exponentialRampToValueAtTime(0.0001,start+duration);
  osc.connect(gain);gain.connect(ac.destination);osc.start(start);osc.stop(start+duration+.03);
 });
}
function alertTransition(decision,candidate,status){
 if(previousDecision===null){previousDecision=decision;previousCandidate=candidate;previousFeedStatus=status;return;}
 if(status==='STALE'&&previousFeedStatus!=='STALE')playAlert('STALE');
 else if(decision!==previousDecision){
  if(decision==='BUY'||decision==='SELL')playAlert(decision);
  else if(decision==='WAIT'&&previousDecision!=='WAIT')playAlert('WAIT');
 }else if(candidate!=='WAIT'&&previousCandidate==='WAIT')playAlert('FORMING');
 previousDecision=decision;previousCandidate=candidate;previousFeedStatus=status;
}
function initSoundControls(){
 const enable=$('enableSounds');
 enable?.addEventListener('click',()=>{
  const ac=getAudio();
  if(!ac){$('soundStatus').textContent='This browser does not support audio alerts.';return;}
  soundsEnabled=!soundsEnabled;
  enable.textContent=soundsEnabled?'Sounds enabled · click to mute':'Enable sounds';
  enable.classList.toggle('enabled',soundsEnabled);
  $('soundStatus').textContent=soundsEnabled?'Alerts enabled. Test each sound below.':'Alerts muted.';
  if(soundsEnabled)playAlert('FORMING');
 });
 soundIds.forEach(id=>$(id)?.addEventListener('change',()=>{}));
 document.querySelectorAll('[data-test-sound]').forEach(btn=>btn.addEventListener('click',()=>{
  const id=btn.dataset.testSound,kind={soundBuy:'BUY',soundSell:'SELL',soundWait:'WAIT',soundForming:'FORMING',soundStale:'STALE'}[id];
  const was=soundsEnabled;soundsEnabled=true;playAlert(kind);soundsEnabled=was;
  $('soundStatus').textContent='Tested '+kind+' sound. '+(was?'Alerts remain enabled.':'Enable sounds to hear automatic alerts.');
 }));
}

let state=null,timeframe='M1',busy=false;
const canvas=$('chart'),ctx=canvas.getContext('2d');
function setFeed(status,age){
 const pill=$('feedStatus'),side=$('sideConnection');
 pill.className='status-pill '+(status==='LIVE'?'live':status==='STALE'?'stale':'waiting');
 pill.innerHTML='<i></i> '+(status==='LIVE'?'LIVE MT5':status==='STALE'?'FEED STALE':'WAITING FOR MT5');
 $('connectionText').textContent=status==='LIVE'?'Live':status==='STALE'?'Stale':'Waiting';
 $('connectionText').className=status==='LIVE'?'live':'warn';
 side.innerHTML='<i></i><span>'+(status==='LIVE'?'Gold feed live':status==='STALE'?'Feed stale':'Waiting for MT5')+'</span>';
 $('feedAge').textContent=age==null?'—':age+'s';
 $('lastUpdate').textContent=state?.receivedAt?'Last broker update '+new Date(state.receivedAt).toLocaleTimeString():'No market data received yet';
}
function volumeProfile(bars,bins=32){
 if(bars.length<12)return null;
 const lo=Math.min(...bars.map(b=>b.low)),hi=Math.max(...bars.map(b=>b.high));
 if(!(hi>lo))return null;
 const step=(hi-lo)/bins,vol=Array(bins).fill(0);
 for(const b of bars){
  const low=Math.max(0,Math.min(bins-1,Math.floor((b.low-lo)/step)));
  const high=Math.max(0,Math.min(bins-1,Math.floor((b.high-lo)/step)));
  const span=Math.max(1,high-low+1),v=Number(b.volume)||1;
  for(let i=low;i<=high;i++)vol[i]+=v/span;
 }
 const poc=vol.indexOf(Math.max(...vol)),total=vol.reduce((x,y)=>x+y,0);
 let left=poc,right=poc,acc=vol[poc];
 while(acc<total*.70&&(left>0||right<bins-1)){
  const lv=left>0?vol[left-1]:-1,rv=right<bins-1?vol[right+1]:-1;
  if(rv>lv){right++;acc+=vol[right];}else{left--;acc+=vol[left];}
 }
 return {lo,hi,step,vol,poc,left,right,pocPrice:lo+(poc+.5)*step,vah:lo+(right+1)*step,val:lo+left*step,max:Math.max(...vol)};
}

function estimateOrderFlow(bars){
 if(!bars||bars.length<10)return {delta:0,score:0,bias:'WAIT',buy:0,sell:0};
 const data=bars.slice(-40);let buy=0,sell=0;
 data.forEach(b=>{
  const v=Math.max(0,Number(b.volume)||0),range=Math.max(0.000001,b.high-b.low);
  // Candle-body/range weighting is only a directional tick-volume proxy, not bid/ask classified trades.
  const pressure=Math.max(-1,Math.min(1,(2*b.close-b.high-b.low)/range));
  const buyShare=(1+pressure)/2;
  buy+=v*buyShare;sell+=v*(1-buyShare);
 });
 const total=buy+sell,delta=buy-sell,score=total?Math.round(Math.min(100,Math.abs(delta)/total*100)):0;
 return {delta,score,bias:score<12?'NEUTRAL':delta>0?'BUYERS':'SELLERS',buy,sell};
}
function detectAMD(bars){
 if(!bars||bars.length<30)return {phase:'WAITING',start:0,end:0,detail:'Need more candles'};
 const d=bars.slice(-45),recent=d.slice(-8),base=d.slice(-28,-8);
 const baseRange=Math.max(...base.map(x=>x.high))-Math.min(...base.map(x=>x.low));
 const avgRange=base.reduce((a,b)=>a+(b.high-b.low),0)/base.length;
 const compact=baseRange/Math.max(0.00001,avgRange)<7.5;
 const rangeHigh=Math.max(...base.map(x=>x.high)),rangeLow=Math.min(...base.map(x=>x.low));
 const sweptHigh=recent.some(x=>x.high>rangeHigh)&&recent[recent.length-1].close<rangeHigh;
 const sweptLow=recent.some(x=>x.low<rangeLow)&&recent[recent.length-1].close>rangeLow;
 const last=recent[recent.length-1],avgVol=base.reduce((a,b)=>a+(Number(b.volume)||0),0)/base.length;
 const expansion=(last.high-last.low)>avgRange*1.25&&(Number(last.volume)||0)>avgVol*1.1;
 if(compact&&(sweptHigh||sweptLow))return {phase:'MANIPULATION',start:bars.length-8,end:bars.length-1,detail:sweptLow?'Low sweep + reclaim candidate':'High sweep + rejection candidate'};
 if(compact&&expansion)return {phase:'DISTRIBUTION',start:bars.length-5,end:bars.length-1,detail:'Range expansion after compression'};
 if(compact)return {phase:'CONSOLIDATION',start:Math.max(0,bars.length-28),end:bars.length-9,detail:'Tight range / balance candidate'};
 return {phase:'NO CLEAR PHASE',start:0,end:0,detail:'No clear consolidation-manipulation-distribution sequence'};
}

function marketNarration(bars,flow,amd){
 if(!bars||bars.length<12)return {headline:'WAITING FOR PRICE ACTION',tone:'NO CONFIRMED READ',text:'I’m waiting for more Gold candles. There is not enough information yet to describe the market confidently.'};
 const recent=bars.slice(-12),last=recent[recent.length-1],prev=recent[recent.length-2];
 const highs=recent.slice(0,-2).map(x=>x.high),lows=recent.slice(0,-2).map(x=>x.low);
 const rangeHigh=Math.max(...highs),rangeLow=Math.min(...lows),range=rangeHigh-rangeLow;
 const avgBody=recent.slice(0,-2).reduce((a,b)=>a+Math.abs(b.close-b.open),0)/Math.max(1,recent.length-2);
 const body=Math.abs(last.close-last.open),up=last.close>last.open;
 const closeNearHigh=(last.high-last.close)/Math.max(.00001,last.high-last.low)<.2;
 const closeNearLow=(last.close-last.low)/Math.max(.00001,last.high-last.low)<.2;
 const breakoutUp=last.close>rangeHigh,breakoutDown=last.close<rangeLow;
 const sweepHigh=last.high>rangeHigh&&last.close<rangeHigh;
 const sweepLow=last.low<rangeLow&&last.close>rangeLow;
 const direction=flow.bias==='BUYERS'?'buyers':flow.bias==='SELLERS'?'sellers':'neither side';
 let headline='PRICE IS MOVING SIDEWAYS',tone='CONSOLIDATION',text='Gold is moving inside a relatively tight range. Buyers and sellers are balancing each other; there is no clean directional move yet. I would wait for a candle close outside this range before calling a breakout.';
 if(sweepHigh){
  headline='POSSIBLE HIGH-SIDE LIQUIDITY SWEEP';tone='MANIPULATION CANDIDATE';
  text='Price pushed above the recent highs but came back inside the range. That can be a liquidity grab or failed breakout. I would not call it a confirmed reversal yet; watch whether the next candles hold below the swept high.';
 }else if(sweepLow){
  headline='POSSIBLE LOW-SIDE LIQUIDITY SWEEP';tone='MANIPULATION CANDIDATE';
  text='Price dipped below the recent lows and reclaimed the range. That can be a liquidity grab or false breakdown. I would wait for follow-through and a structure shift before treating it as a bullish setup.';
 }else if(breakoutUp||breakoutDown){
  const bull=breakoutUp;
  headline=bull?'PRICE BREAKING ABOVE THE RANGE':'PRICE BREAKING BELOW THE RANGE';
  tone='BREAKOUT — WAIT FOR CONFIRMATION';
  text=`Gold has closed ${bull?'above':'below'} the recent range. This may be the start of expansion or distribution away from the range. A breakout can fail, so watch for a retest that holds ${bull?'above':'below'} the broken boundary.`;
 }else if(body>avgBody*1.5&&(closeNearHigh||closeNearLow)){
  const bull=up&&closeNearHigh;
  headline=bull?'STRONG BULLISH DISPLACEMENT CANDLE':'STRONG BEARISH DISPLACEMENT CANDLE';
  tone='MOMENTUM EXPANSION';
  text=`A larger-than-usual candle has closed near its ${bull?'high':'low'}, showing strong ${bull?'upward':'downward'} momentum. The estimated flow currently favours ${direction}. I would look for a pullback or retest rather than chase the candle.`;
 }else if(amd.phase==='CONSOLIDATION'){
  headline='MARKET IS CONSOLIDATING';tone='RANGE / BALANCE';
  text='Price is compressing in a sideways range. This is a waiting phase: mark the range high and low. A wick outside followed by a close back inside may be a liquidity sweep; a strong close and hold outside may be a genuine breakout.';
 }else if(amd.phase==='DISTRIBUTION'){
  headline='RANGE EXPANSION AFTER COMPRESSION';tone='POSSIBLE DISTRIBUTION';
  text='After a quieter range, price is expanding. This can be the distribution leg of an accumulation-manipulation-distribution style sequence, but the label is only a price-action interpretation. Check whether the move holds and whether structure confirms it.';
 }else{
  headline=up?'BUYERS HAVE THE LAST CANDLE':'SELLERS HAVE THE LAST CANDLE';tone='NO CLEAR STRUCTURE BREAK';
  text=`The latest candle closed ${up?'higher':'lower'}, and the estimated volume delta currently leans toward ${direction}. One candle is not enough to confirm a trend. I’m waiting for a break of structure, a retest, or a clearer range reaction.`;
 }
 return {headline,tone,text};
}
function renderOrderFlow(bars){
 const f=estimateOrderFlow(bars),a=detectAMD(bars);
 const deltaEl=$('deltaValue'),scoreEl=$('deltaScore'),biasEl=$('deltaBias'),phaseEl=$('amdPhase');
 if(deltaEl)deltaEl.textContent=(f.delta>=0?'+':'')+Math.round(f.delta);
 if(scoreEl)scoreEl.textContent=f.score+'/100';
 if(biasEl)biasEl.textContent=f.bias;
 if(phaseEl)phaseEl.textContent=a.phase;
 if(biasEl)biasEl.style.color=f.bias==='BUYERS'?'#48c99b':f.bias==='SELLERS'?'#ef7d83':'#e5c477';
 if(phaseEl)phaseEl.style.color=a.phase==='MANIPULATION'?'#e5c477':a.phase==='DISTRIBUTION'?'#48c99b':'#9aa9b7';
 const voice=marketNarration(bars,f,a);
 const vh=$('voiceHeadline'),vt=$('voiceTone'),vx=$('voiceText');
 if(vh)vh.textContent=voice.headline;
 if(vt)vt.textContent=voice.tone;
 if(vx)vx.textContent=voice.text;
 return {flow:f,amd:a,voice};
}
function drawChart(bars){
 const dpr=window.devicePixelRatio||1,w=canvas.clientWidth||800,h=380;
 canvas.width=w*dpr;canvas.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 if(!bars.length){$('chartEmpty').style.display='block';$('chartNote').textContent='No candles received';return;}
 $('chartEmpty').style.display='none';$('chartNote').textContent=bars.length+' candles · broker feed';
 const pad={l:12,r:72,t:16,b:25},ch=h-pad.t-pad.b;
 const profile=volumeProfile(bars.slice(-250));
 const profileW=Math.min(150,Math.max(88,w*.19));
 const gap=18,chartLeft=pad.l+profileW+gap,chartRight=w-pad.r,cw=Math.max(120,chartRight-chartLeft);
 let lo=Math.min(...bars.map(b=>b.low)),hi=Math.max(...bars.map(b=>b.high));
 const extra=(hi-lo)*.08||1;lo-=extra;hi+=extra;
 const y=v=>pad.t+(hi-v)/(hi-lo)*ch,step=cw/bars.length,body=Math.max(2,Math.min(10,step*.58));
 ctx.font='10px DM Mono, monospace';ctx.fillStyle='#8493a3';ctx.strokeStyle='#243241';ctx.lineWidth=1;
 for(let i=0;i<=4;i++){const yy=pad.t+i*ch/4;ctx.beginPath();ctx.moveTo(chartLeft,yy);ctx.lineTo(chartRight,yy);ctx.stroke();const val=hi-i*(hi-lo)/4;ctx.fillText(val.toFixed(2),chartRight+8,yy+3);}
 // AMD phase annotation is heuristic; it labels candidate price-action phases, not proven intent.
 const amd=detectAMD(bars);
 if(amd.phase!=='NO CLEAR PHASE'&&amd.phase!=='WAITING'&&amd.end>amd.start){
  const x1=chartLeft+amd.start*step,x2=chartLeft+(amd.end+1)*step;
  ctx.save();ctx.fillStyle=amd.phase==='MANIPULATION'?'rgba(214,179,106,.12)':amd.phase==='DISTRIBUTION'?'rgba(72,201,155,.10)':'rgba(107,130,155,.10)';
  ctx.fillRect(x1,pad.t,Math.max(4,x2-x1),ch);
  ctx.fillStyle='#e5c477';ctx.font='10px DM Mono, monospace';ctx.fillText(amd.phase,x1+4,pad.t+13);
  ctx.restore();
 }
 // Fair Value Gap (FVG) candidates: three-candle imbalance zones.
 // Bullish FVG: current low > high two candles earlier.
 // Bearish FVG: current high < low two candles earlier.
 const fvgZones=[];
 for(let i=Math.max(2,bars.length-90);i<bars.length;i++){
  const older=bars[i-2],current=bars[i];
  if(current.low>older.high)fvgZones.push({i,low:older.high,high:current.low,type:'BULLISH'});
  if(current.high<older.low)fvgZones.push({i,low:current.high,high:older.low,type:'BEARISH'});
 }
 ctx.save();
 fvgZones.slice(-10).forEach(z=>{
  const x=chartLeft+Math.max(0,z.i-1)*step;
  const top=y(z.high),bottom=y(z.low);
  const bullish=z.type==='BULLISH';
  ctx.fillStyle=bullish?'rgba(45,190,145,.20)':'rgba(177,105,220,.20)';
  ctx.strokeStyle=bullish?'rgba(65,220,170,.85)':'rgba(190,130,235,.85)';
  ctx.lineWidth=1;ctx.setLineDash([3,3]);
  ctx.fillRect(x,top,Math.max(4,chartRight-x),Math.max(2,bottom-top));
  ctx.strokeRect(x,top,Math.max(4,chartRight-x),Math.max(2,bottom-top));
  ctx.setLineDash([]);ctx.fillStyle=bullish?'#65ddb2':'#c99be9';
  ctx.font='9px DM Mono, monospace';
  ctx.fillText(bullish?'BULL FVG':'BEAR FVG',Math.min(chartRight-64,x+4),Math.max(pad.t+10,top+10));
 });
 ctx.restore();
 // Fixed-range style horizontal volume profile, calculated from broker candle tick volume.
 if(profile){
  const maxW=profileW-12;
  profile.vol.forEach((v,i)=>{
   const price=profile.lo+(i+.5)*profile.step,yy=y(price),barH=Math.max(2,ch/profile.vol.length-1),bw=maxW*(v/profile.max);
   const inVA=i>=profile.left&&i<=profile.right;
   ctx.fillStyle=i===profile.poc?'#e6bd68':inVA?'#2d9ea0':'#6b527c';
   ctx.globalAlpha=.88;ctx.fillRect(pad.l+maxW-bw,yy-barH/2,bw,barH);ctx.globalAlpha=1;
  });
  ctx.strokeStyle='#e6bd68';ctx.lineWidth=1.4;ctx.setLineDash([4,3]);ctx.beginPath();ctx.moveTo(chartLeft,y(profile.pocPrice));ctx.lineTo(chartRight,y(profile.pocPrice));ctx.stroke();
  ctx.strokeStyle='#4fb8bd';ctx.setLineDash([2,4]);
  [profile.vah,profile.val].forEach(v=>{ctx.beginPath();ctx.moveTo(chartLeft,y(v));ctx.lineTo(chartRight,y(v));ctx.stroke();});
  ctx.setLineDash([]);ctx.fillStyle='#d8bb7b';ctx.fillText('POC',pad.l+4,y(profile.pocPrice)-4);
  ctx.fillStyle='#60c2c4';ctx.fillText('VAH',pad.l+4,y(profile.vah)-4);ctx.fillText('VAL',pad.l+4,y(profile.val)-4);
 }
 const flow=estimateOrderFlow(bars);ctx.fillStyle='#9aabba';ctx.font='9px DM Mono, monospace';ctx.fillText('Δ '+(flow.delta>=0?'+':'')+Math.round(flow.delta),pad.l+4,pad.t+ch-5);
 bars.forEach((b,i)=>{const x=chartLeft+i*step+step/2,up=b.close>=b.open,col=up?'#48c99b':'#ef7d83';ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y(b.high));ctx.lineTo(x,y(b.low));ctx.stroke();const top=y(Math.max(b.open,b.close)),bottom=y(Math.min(b.open,b.close));ctx.fillRect(x-body/2,top,body,Math.max(1,bottom-top));});
 const last=bars[bars.length-1];ctx.strokeStyle='#d6b36a';ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(chartLeft,y(last.close));ctx.lineTo(chartRight,y(last.close));ctx.stroke();ctx.setLineDash([]);
 ctx.fillStyle='#d6b36a';ctx.fillRect(chartRight+2,y(last.close)-9,68,18);ctx.fillStyle='#15130e';ctx.fillText(last.close.toFixed(2),chartRight+7,y(last.close)+3);
}
function setupScan(bars){
 const empty={direction:'WAIT',score:0,checks:[false,false,false,false,false],entry:null,stop:null,target:null,reason:'Waiting for enough candles.'};
 if(bars.length<35)return empty;
 const data=bars.slice(-80),last=data[data.length-1],prev=data.slice(0,-1);
 const recent=data.slice(-6,-1),swing=data.slice(-26,-6);
 const priorLow=Math.min(...swing.map(x=>x.low)),priorHigh=Math.max(...swing.map(x=>x.high));
 const bullishSweep=recent.some(x=>x.low<priorLow)&&last.close>priorLow;
 const bearishSweep=recent.some(x=>x.high>priorHigh)&&last.close<priorHigh;
 const direction=bullishSweep?'BUY':bearishSweep?'SELL':'WAIT';
 const bullBos=direction==='BUY'&&last.close>Math.max(...data.slice(-12,-1).map(x=>x.high));
 const bearBos=direction==='SELL'&&last.close<Math.min(...data.slice(-12,-1).map(x=>x.low));
 const structureBreak=bullBos||bearBos;
 const fvg=direction==='BUY'?data[data.length-3].high<last.low:direction==='SELL'?data[data.length-3].low>last.high:false;
 const bodies=data.slice(-21,-1).map(x=>Math.abs(x.close-x.open)),avgBody=bodies.reduce((x,y)=>x+y,0)/Math.max(1,bodies.length);
 const displacement=Math.abs(last.close-last.open)>avgBody*1.35&&(direction==='BUY'?last.close>last.open:direction==='SELL'?last.close<last.open:false);
 const vols=data.slice(-21,-1).map(x=>Number(x.volume)||0),avgVol=vols.reduce((x,y)=>x+y,0)/Math.max(1,vols.length);
 const relativeVol=avgVol>0&&(Number(last.volume)||0)>avgVol*1.25;
 const checks=[direction!=='WAIT',structureBreak,fvg,displacement,relativeVol],score=checks.filter(Boolean).length*20;
 const entry=last.close,atr=data.slice(-14).reduce((sum,b)=>sum+(b.high-b.low),0)/14;
 const stop=direction==='BUY'?Math.min(...recent.map(x=>x.low)):direction==='SELL'?Math.max(...recent.map(x=>x.high)):null;
 const risk=stop==null?null:Math.abs(entry-stop),target=direction==='BUY'?entry+2*risk:direction==='SELL'?entry-2*risk:null;
 return {direction:score>=60?direction:'WAIT',candidate:direction,score,checks,entry:direction==='WAIT'?null:entry,stop:direction==='WAIT'?null:stop,target:direction==='WAIT'?null:target,reason:score>=60?'Potential confluence detected. Wait for candle close and verify spread/session.':direction!=='WAIT'?'Liquidity sweep candidate; confirmation is incomplete.':'No recent sweep-and-reclaim pattern.'};
}

function renderInstitutionalSignal(bars){
 const s=setupScan(bars);
 const candidate=s.candidate||'WAIT';
 const confirmed=s.score>=80 && candidate!=='WAIT' && s.checks[0] && s.checks[1] && s.checks[3];
 const decision=confirmed?candidate:'WAIT';
 alertTransition(decision,candidate,state?.status||'WAITING');
 const banner=$('signalBanner');
 banner.className='signal-banner '+(decision==='BUY'?'buy':decision==='SELL'?'sell':'wait');
 $('signalIcon').textContent=decision==='BUY'?'↗':decision==='SELL'?'↘':'Ⅱ';
 $('signalDecision').textContent=decision;
 $('signalReason').textContent=confirmed
  ? (decision==='BUY'?'Bullish sweep/reclaim with structure and displacement confirmation.':'Bearish sweep/reclaim with structure and displacement confirmation.')
  : (candidate!=='WAIT'?'Setup is forming, but strict confirmation is incomplete.':'No qualified liquidity-sweep setup. Protect capital and wait.');
 $('signalScore').textContent=s.score+' / 100';
 $('signalMeter').style.width=s.score+'%';
 const flags={
  liquidity:s.checks[0],
  displacement:s.checks[3],
  structure:s.checks[1],
  imbalance:s.checks[2],
  execution:confirmed
 };
 document.querySelectorAll('.flow-node').forEach(node=>{
  const active=!!flags[node.dataset.step];
  node.classList.toggle('done',active);
  node.classList.toggle('pending',!active);
  const em=node.querySelector('em');
  if(em)em.textContent=active?'DETECTED':(node.dataset.step==='execution'?'WAIT':'PENDING');
 });
 $('signalEntry').textContent=confirmed?money(s.entry):'—';
 $('signalInvalidation').textContent=confirmed?money(s.stop):'—';
 $('signalTarget').textContent=confirmed?money(s.target):'—';
 $('signalBias').textContent=confirmed?(decision==='BUY'?'BULLISH':'BEARISH'):(candidate==='WAIT'?'NEUTRAL':candidate+' FORMING');
}

function renderSetup(bars){
 const s=setupScan(bars),labels=['Liquidity sweep + reclaim','Structure break','Fair value gap','Displacement candle','Relative tick volume'];
 $('setupStatus').textContent=s.score>=60?'SETUP CANDIDATE':s.candidate==='WAIT'?'NO SETUP':'FORMING · NOT CONFIRMED';
 $('setupStatus').className='setup-status '+(s.score>=60?'good':s.candidate==='WAIT'?'wait':'forming');
 $('setupDirection').textContent=s.score>=60?(s.direction==='BUY'?'Bullish confluence candidate':'Bearish confluence candidate'):s.candidate==='WAIT'?'No confirmed setup':(s.candidate==='BUY'?'Bullish sweep candidate':'Bearish sweep candidate');
 $('setupScore').textContent=s.score+' / 100';$('scoreFill').style.width=s.score+'%';
 $('setupChecks').innerHTML=labels.map((x,i)=>`<div><span>${x}</span><b class="${s.checks[i]?'yes':'no'}">${s.checks[i]?'YES':'—'}</b></div>`).join('');
 $('setupEntry').textContent=money(s.entry);$('setupStop').textContent=money(s.stop);$('setupTarget').textContent=money(s.target);
 $('setupFoot').textContent=s.reason+' Heuristic candle analysis only; tick volume is not centralized exchange volume and cannot prove institutional activity.';
}
function render(s){
 state=s;const q=s.quote;
 if(q){$('midPrice').textContent=money((q.bid+q.ask)/2);$('bid').textContent=money(q.bid);$('ask').textContent=money(q.ask);$('spread').textContent=Number(q.spreadPoints||0).toFixed(1)+' pts';}
 const bars=s.frames?.[timeframe]||[];
 if(bars.length){$('sessionHigh').textContent=money(Math.max(...bars.map(b=>b.high)));$('sessionLow').textContent=money(Math.min(...bars.map(b=>b.low)));$('lastClose').textContent=money(bars[bars.length-1].close);}
 $('candleCount').textContent=bars.length;$('snapshotTf').textContent=timeframe;
 drawChart(bars);renderOrderFlow(bars);renderSetup(bars);renderInstitutionalSignal(bars);setFeed(s.status,s.ageSeconds);
}
async function poll(){if(busy)return;busy=true;try{const r=await fetch('/api/state',{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);render(await r.json());}catch(e){setFeed('STALE',null);}finally{busy=false;}}
document.querySelectorAll('.tf').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.tf').forEach(x=>x.classList.toggle('active',x===b));timeframe=b.dataset.tf;if(state)render(state);}));
function calcRisk(){const bal=Number($('balance').value),pct=Number($('riskPct').value),dist=Number($('stopDistance').value),contract=Number($('contractSize').value);const cash=bal*pct/100,lot=dist>0&&contract>0?cash/(dist*contract):0;$('riskCash').textContent='$'+(Number.isFinite(cash)?cash.toFixed(2):'—');$('lotSize').textContent=Number.isFinite(lot)?lot.toFixed(3):'—';}
['balance','riskPct','stopDistance','contractSize'].forEach(id=>$(id).addEventListener('input',calcRisk));
$('jumpChart').onclick=()=>$('chartSection').scrollIntoView({behavior:'smooth'});$('jumpRisk').onclick=()=>$('riskSection').scrollIntoView({behavior:'smooth'});

const fullscreenButton=$('chartFullscreen');
const chartPanel=document.querySelector('.chart-panel');
if(fullscreenButton&&chartPanel){
 fullscreenButton.addEventListener('click',async()=>{
  try{
   if(!document.fullscreenElement){
    await chartPanel.requestFullscreen();
   }else{
    await document.exitFullscreen();
   }
  }catch(err){
   $('chartNote').textContent='Full-screen mode is unavailable in this browser.';
  }
 });
 document.addEventListener('fullscreenchange',()=>{
  const active=document.fullscreenElement===chartPanel;
  fullscreenButton.textContent=active?'⤢ Exit full screen':'⛶ Full screen';
  setTimeout(()=>{if(state)drawChart(state.frames?.[timeframe]||[]);},120);
 });
}

function clock(){$('clock').textContent=new Date().toLocaleTimeString();}
clock();setInterval(clock,1000);calcRisk();initSoundControls();poll();setInterval(poll,2000);
window.addEventListener('resize',()=>{if(state)drawChart(state.frames?.[timeframe]||[]);});
