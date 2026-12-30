
"use strict";
const $=id=>document.getElementById(id);
const all=selector=>Array.from(document.querySelectorAll(selector));
const rad=Math.PI/180, tau=2*Math.PI;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const traces=[{"name":"组合扰动","note":"外力与力矩叠加，驱动增益逐渐下降","passed":true,"turn":359.94,"peak":59.6,"error":7.02,"inverted":0.55,"settled":2.27,"errorAt":1.12,"pitch":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,4,9,16,26,38,54,72,92,113,136,160,184,208,231,254,276,296,313,328,339,348,354,358,360,360,360,359,359,359,359,359,359,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360],"distance":[0,1,1,2,2,3,3,3,3,2,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,3,6,9,14,20,27,34,42,48,54,58,59,59,58,55,51,47,44,42,40,38,37,37,36,35,34,32,30,28,25,23,20,18,15,13,11,9,8,7,6,6,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,4,4,4,4,4,4,4,3,3,3,3,3,3,3,3,2,2,2,2,2,2,2,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],"tracking":[0.0,0.1,0.6,1.2,1.7,2.2,2.4,2.4,2.3,2.1,1.8,1.6,1.3,1.1,0.9,0.7,0.6,0.4,0.3,0.3,0.4,0.5,0.5,0.6,0.7,0.7,0.7,0.7,0.8,1.0,1.1,1.1,1.2,1.6,2.3,2.9,3.5,4.0,4.4,4.3,4.1,4.2,4.6,5.3,5.8,6.0,5.6,4.6,3.5,3.2,4.2,5.6,6.7,7.0,6.8,6.4,5.7,5.0,4.1,3.2,2.2,1.3,0.7,1.0,1.5,2.0,2.4,2.6,2.8,2.8,2.7,2.6,2.4,2.1,1.8,1.5,1.3,1.1,1.0,1.1,1.3,1.4,1.6,1.8,1.9,1.9,2.0,2.0,1.9,1.8,1.7,1.5,1.3,1.2,1.0,0.8,0.6,0.4,0.3,0.2,0.1,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.2,0.3,0.4,0.4,0.5,0.5,0.6,0.6,0.6,0.7,0.7,0.7,0.6,0.6,0.6,0.5,0.5,0.4,0.4,0.4,0.4,0.3,0.3,0.3,0.3,0.3,0.3,0.3,0.3,0.3,0.3,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4]},
{"name":"标称工况","note":"无附加外扰或参数偏差","passed":true,"turn":360.0,"peak":61.3,"error":0.66,"inverted":0.56,"settled":1.12,"errorAt":0.15,"pitch":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,4,9,16,25,37,52,69,89,110,132,156,180,204,228,250,272,291,308,323,335,345,352,356,359,360,360,359,359,359,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360],"distance":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,4,7,12,17,24,32,40,47,53,58,61,61,59,55,49,42,34,26,19,13,8,5,3,3,3,3,3,2,2,2,2,2,2,2,1,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"tracking":[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.4,0.6,0.7,0.5,0.2,0.1,0.2,0.4,0.4,0.6,0.6,0.6,0.5,0.4,0.4,0.4,0.3,0.4,0.4,0.3,0.4,0.4,0.4,0.4,0.4,0.5,0.5,0.6,0.7,0.6,0.6,0.5,0.4,0.3,0.3,0.2,0.2,0.2,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]},
{"name":"重度扰动","note":"姿态跟踪误差超过 15° 上限","passed":false,"turn":360.01,"peak":72.7,"error":17.06,"inverted":0.53,"settled":2.06,"errorAt":0.53,"pitch":[0,0,0,0,-1,-1,-1,-1,-1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,6,14,24,37,51,67,84,104,126,149,173,197,220,243,264,285,303,319,332,342,349,354,358,359,360,360,359,359,360,360,360,360,360,359,359,359,359,360,360,360,360,361,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360,360],"distance":[0,1,1,1,2,2,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,3,5,9,15,22,30,39,47,55,62,68,71,73,72,71,69,66,63,61,59,57,56,56,56,55,55,54,52,50,47,44,40,36,32,27,23,19,16,13,10,9,7,6,5,4,4,3,3,3,2,2,2,2,2,2,2,1,1,1,1,1,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],"tracking":[0.0,0.1,0.5,1.0,1.4,1.6,1.7,1.6,1.4,1.2,1.0,1.0,1.0,0.9,0.9,0.9,0.8,0.7,0.5,0.4,0.3,0.3,0.4,0.4,0.4,0.5,0.5,0.7,2.3,5.3,8.8,11.6,13.5,14.5,15.1,15.5,16.1,16.7,17.0,16.9,16.2,15.3,14.3,13.3,12.3,11.4,9.9,7.5,5.1,4.1,4.7,5.7,6.3,6.2,5.6,4.7,3.7,2.9,2.3,1.8,1.3,1.2,1.2,1.1,0.9,0.7,0.8,1.1,1.3,1.4,1.5,1.4,1.3,1.1,0.9,0.7,0.6,0.6,0.7,0.9,1.0,1.2,1.2,1.3,1.2,1.2,1.1,1.0,0.8,0.6,0.4,0.2,0.2,0.3,0.5,0.6,0.7,0.8,0.8,0.8,0.8,0.8,0.8,0.7,0.6,0.5,0.4,0.2,0.1,0.1,0.2,0.3,0.4,0.5,0.6,0.6,0.6,0.6,0.6,0.6,0.5,0.5,0.4,0.3,0.3,0.3,0.2,0.2,0.1,0.1,0.1,0.1,0.2,0.2,0.2,0.2,0.1,0.1,0.2,0.2,0.2,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1]}];
// Pre-rendered views of the original airframe. Each sheet holds 20 frames.
const sky=$('sky'), cache=new Map();
let lens=0,activeSheet=-1;
function getSheet(id){
  if(cache.has(id))return cache.get(id);
  const image=new Image();
  image.onload=()=>{if(id===activeSheet)render()};
  image.onerror=()=>{if(id===activeSheet)render()};
  image.src='./frames/'+String(id).padStart(2,'0')+'.webp';
  cache.set(id,image);
  return image;
}
function frameNumber(time){
  // 10 Hz before the trigger and during the hold, 50 Hz through the turn.
  return clamp(Math.round(time<0?10*(1+time):time<1.5?10+50*time:85+10*(time-1.5)),0,119);
 }
function drawExterior(g,cx,cy,r,time){
  const frame=frameNumber(time);
  const channel=trial*2+lens;
  const id=channel*6+Math.floor(frame/20);
  activeSheet=id;
  const img=getSheet(id);
  const local=frame%20;
  if(id%6<5)getSheet(id+1);
  if(local<=4&&id%6>0)getSheet(id-1);
  for(const key of cache.keys())if(Math.abs(key-id)>1)cache.delete(key);
  const waiting=$("wait");
  waiting.hidden=!!img.naturalWidth;
  if(!img.complete||!img.naturalWidth){
    waiting.textContent=img.complete?'画面加载失败，请刷新重试':'正在加载飞行画面…';
    return;
  }
  const w=img.naturalWidth/4,h=img.naturalHeight/5;
  const dx=r*(lens?2.97:3.24),dy=dx*h/w;
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
  FlightField.shadow(g,sky.clientWidth,sky.clientHeight,cx,dx);
  g.drawImage(img,(local%4)*w,Math.floor(local/4)*h,w,h,
              cx-dx/2-.045*r,cy-dy/2-.045*r,dx,dy);
}
function surface(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
  }
  const c=canvas.getContext('2d');
  c.setTransform(d,0,0,d,0,0);
  c.clearRect(0,0,w,h);
  return [c,w,h];
}
function paintStage(deg,seconds){
  const [g,w,h]=surface(sky);
  if(!w||!h)return;
  const cx=w*.5, cy=h*(w<540?.462:.49), R=Math.min(h*.378,w*.338);

  FlightField.select(lens);
  drawExterior(g,cx,cy,R,seconds);
}

// The original simulation ran at 100 Hz. Only three rounded 25 Hz series
// per trial are embedded here. References are generated analytically.
const plotInfo=[
  {key:'pitch',max:380,top:360,unit:'°',color:'#52ead1',out:'angleVal'},
  {key:'distance',max:80,top:80,unit:'cm',color:'#75b7ff',out:'distanceVal',limit:5},
  {key:'tracking',max:20,top:20,unit:'°',color:'#c3a4ff',out:'trackingVal',limit:15}
];
let preview=true,trial=0,t=.12,playing=false,repeat=false,last=0,frameId=0;
const current=()=>traces[trial];
const seekTime=x=>clamp(x,-1,5);
function sample(series,time){
  const p=(seekTime(time)+1)*25,i=Math.floor(p);
  return series[i]+(series[Math.min(150,i+1)]-series[i])*(p-i);
}
function target(time){
  const u=clamp(time/1.12,0,1);
  return 360*u*u*u*(10+u*(-15+6*u));
}
function chart(config){
  const {key,max,top,unit,color,out,limit}=config;
  const el=$(key),[g,w,h]=surface(el);
  const x0=31,y0=9,bottom=h-18;
  if(w<55||h<34)return;
  const xx=s=>x0+(s+1)*(w-x0-9)/6;
  const yy=v=>bottom-(v/max)*(bottom-y0);
  const data=current()[key],value=sample(data,t);
  $(out).innerHTML=value.toFixed(1)+'<small>'+unit+'</small>';
  $(out).classList.toggle('alarm',key==='tracking'&&value>15);
  function line(x,y,u,v,c,width=1){
    g.strokeStyle=c;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
  }
  g.font='10px ui-monospace, monospace';g.textBaseline='middle';g.fillStyle='#8ea5bd';
  g.textAlign='right';
  for(const v of [0,top/2,top]){
    g.fillText(v,x0-8,yy(v));line(x0,yy(v),w-9,yy(v),'#24384c');
  }
  g.textAlign='center';
  for(let j=-1;j<=5;j++){
    line(xx(j),y0,xx(j),bottom,'#213449');
    g.fillText(j+(j===5?'s':''),xx(j),bottom+12);
  }
  if(trial===0){g.fillStyle='#ffad692b';g.fillRect(xx(.50),y0,xx(.62)-xx(.5),bottom-y0)}
  function curve(values){
    g.beginPath();
    for(let i=0;i<151;i++){
      const s=-1+i/25;
      g[i?'lineTo':'moveTo'](xx(s),yy(values?values[i]:target(s)));
    }
  }
  g.save();g.beginPath();g.rect(x0,0,w-x0,bottom+2);g.clip();
  curve(data);
  const fill=g.createLinearGradient(0,y0,0,bottom);
  fill.addColorStop(0,color+'40');fill.addColorStop(1,color+'03');
  g.strokeStyle=color;g.lineWidth=1.9;g.lineJoin='round';g.stroke();
  g.lineTo(xx(5),bottom);g.lineTo(x0,bottom);g.closePath();g.fillStyle=fill;g.fill();
  g.setLineDash([4,4]);
  if(limit!==undefined){
    line(x0,yy(limit),w-8,yy(limit),'#a6b6c8',1);
  }else{
    curve(null);g.lineWidth=1.3;g.strokeStyle='#d1e4f3';g.stroke();
  }
  g.restore();
  if(limit!==undefined){
    g.textAlign='right';g.fillStyle='#b2c3d7';
    g.fillText((limit===5?'回稳 ':'上限 ')+limit+unit,w-12,yy(limit)-8);
  }
  line(xx(t),y0,xx(t),bottom,'#d0ebf7a6');
  g.beginPath();g.arc(xx(t),yy(value),3.6,0,tau);g.fillStyle=color;g.fill();
  g.strokeStyle='#edf8ff';g.lineWidth=1.4;g.stroke();
}
function readout(){
  const d=current(),angle=sample(d.pitch,t);
  $('liveAngle').textContent=angle.toFixed(1)+'°';
  $('timer').textContent=(t<-.004?'−':'+')+Math.abs(t).toFixed(2)+' s';
  $('scrub').value=t.toFixed(2);
  $('scrub').style.setProperty('--at',((t+1)*100/6)+'%');
  $('phase').textContent=t<0?'悬停配平':t>=d.settled?'稳定悬停':t>=1.12?'回位调整':
    Math.abs(angle-180)<35?'倒飞过渡':t<.56?'加速前翻':'减速制动';
  const hit=trial===0&&t>=.5&&t<.62;
  const over=sample(d.tracking,t)>15;
  $('event').textContent=over?'姿态跟踪超限':hit?'冲击力与力矩叠加':
    trial===0&&t>=.45?'平均驱动衰减 '+(6.4*clamp((t-.45)/.35,0,1)).toFixed(1)+'%':
    trial===0&&t>=.18?'水平外力作用中':t<0?'等待起翻信号':t<1.12?'跟踪前翻参考角':'保持悬停目标';
  $('event').parentElement.classList.toggle('alert',hit||over);
  const marks=all('#marks button');
  const active=marks.filter(m=>Number(m.dataset.at)<=t+.0001).pop();
  marks.forEach(m=>m.classList.toggle('active',m===active));
  paintStage(angle,t);
  for(const config of plotInfo)chart(config);
}
function render(){if(!$('replay').hidden)readout()}
function loadCase(i,when=.12){
  pause();
  trial=i;
  const d=current();
  all('.case-picker button').forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
  $('note').textContent=d.note+(i===0?' · 橙色区间为冲击时段':'');
  $('turn').textContent=d.turn.toFixed(2)+'°';
  $('peak').textContent=d.peak.toFixed(1)+' cm';
  $('err').textContent=d.error.toFixed(2)+'°';
  $('settled').textContent=d.settled.toFixed(2)+' s';
  $('verdict').classList.toggle('fail',!d.passed);
  $('verdict').innerHTML='<svg><use href="#ic-'+(d.passed?'ok':'x')+'"/></svg>'+(d.passed?'通过':'未通过');
  $('marks').replaceChildren();
  for(const [s,label] of [[-1,'−1 s'],[0,'起翻'],[d.inverted,'倒飞'],[1.12,'回位'],[d.settled,'回稳'],[5,'5 s']]){
    const m=document.createElement('button');
    m.dataset.at=s;m.textContent=label;m.style.left=(100*(s+1)/6)+'%';
    m.title=label+' · '+s.toFixed(2)+' s';m.onclick=()=>seek(s);
    $('marks').appendChild(m);
  }
  seek(when);preview=arguments.length<2;updatePlay();
}
function updatePlay(){
  $('play').setAttribute('aria-label',playing?'暂停':'播放');
  $('play').querySelector('use').setAttribute('href',playing?'#ic-pause':'#ic-play');
  $('fsPlay').setAttribute('aria-label',playing?'暂停':'播放');
  $('fsPlay').querySelector('use').setAttribute('href',playing?'#ic-pause':'#ic-play');
  $('status').textContent=preview?'回放预览':playing?'正在回放':t>=5?'回放结束':'回放暂停';
  $('status').classList.toggle('paused',!playing&&!preview);
}
function pause(){
  playing=false;cancelAnimationFrame(frameId);last=0;updatePlay();
}
function seek(s){preview=false;t=seekTime(s);pause();render()}
function tick(now){
  if(!playing)return;
  const dt=last?(now-last)/1000:0;last=now;
  const next=t+Math.min(.125,dt)*Number($("speed").value);
  const sheet=getSheet((trial*2+lens)*6+Math.floor(frameNumber(Math.min(5,next))/20));
  if(FlightField.loading()){
    $("wait").hidden=false;
    $("wait").textContent="正在加载飞行场景…";
    frameId=requestAnimationFrame(tick);
    return;
  }
  if(!sheet.complete||!sheet.naturalWidth){
    if(sheet.complete)pause();
    else frameId=requestAnimationFrame(tick);
    $("wait").hidden=false;
    $("wait").textContent=sheet.complete?"画面加载失败，请刷新重试":"正在加载飞行画面…";
    return;
  }
  $("wait").hidden=true;
  t=next;
  if(t>=5){
    if(repeat)t=-1+((t+1)%6);
    else{seek(5);return}
  }
  render();frameId=requestAnimationFrame(tick);
}
function toggle(){
  if(playing){pause();render();return}
  if(preview||t>=5)t=-1;
  preview=false;
  playing=true;last=0;updatePlay();frameId=requestAnimationFrame(tick);
}
function show(id){
  pause();
  for(const name of ['replay','stats','method'])$(name).hidden=name!==id;
  all('.nav button').forEach(b=>{
    if(b.dataset.tab===id)b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  });
  window.scrollTo(0,0);render();
}
for(const item of all('[data-tab]'))item.onclick=()=>show(item.dataset.tab);
for(const item of all('[data-time]'))item.onclick=()=>{show('replay');loadCase(0,Number(item.dataset.time))};
$('failure').onclick=()=>{show('replay');loadCase(2,traces[2].errorAt)};
all('.case-picker button').forEach((b,i)=>b.onclick=()=>loadCase(i));
$('fsPlay').onclick=$('play').onclick=toggle;
$('fsReset').onclick=$('reset').onclick=()=>seek(-1);
$('loop').onclick=()=>{repeat=!repeat;$('loop').setAttribute('aria-pressed',repeat)};
$('scrub').oninput=e=>seek(Number(e.target.value));
$('help').onclick=()=>{pause();$('shortcuts').showModal()};
$('close').onclick=()=>$('shortcuts').close();
$('camera').onclick=()=>{
  lens=1-lens;
  $('camera').querySelector('span').textContent=lens?'侧视':'斜视';
  render();
};
if(!document.fullscreenEnabled)$('fullscreen').hidden=true;
$('fullscreen').onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen();
  else await $('stage').requestFullscreen();
};
function drag(el,begin,move,end){
  el.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.target.closest('button'))return;
    el.setPointerCapture(e.pointerId);
    begin(e);
  });
  el.addEventListener('pointermove',e=>{if(el.hasPointerCapture(e.pointerId))move(e)});
  el.addEventListener('lostpointercapture',end);
}
let dragStart;
drag($('stage'),e=>{
  dragStart=[e.clientX,t];
  pause();
  $('stage').classList.add('drag');
},e=>{
  const [x,time]=dragStart;
  seek(time+(e.clientX-x)*3/$('stage').clientWidth);
},()=>$('stage').classList.remove('drag'));
for(const info of plotInfo){
  const el=$(info.key);
  const move=e=>seek(6*(e.clientX-el.getBoundingClientRect().left-31)/(el.clientWidth-40)-1);
  drag(el,move,move,()=>{});
}
document.addEventListener('keydown',e=>{
  if($('shortcuts').open||$('replay').hidden||e.altKey||e.metaKey||e.ctrlKey||e.target.tagName==='SELECT')return;
  if(e.code==='Space'&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return;
  const handlers={Space:toggle,ArrowLeft:()=>seek(t-.04),ArrowRight:()=>seek(t+.04),
    Home:()=>seek(-1),End:()=>seek(5),KeyV:()=>$('camera').click(),KeyL:()=>$('loop').click()};
  if(handlers[e.code]){e.preventDefault();handlers[e.code]()}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
for(const [name,n,passed,refused] of [['轻度',100,95,0],['中度',200,199,0],['中度加时变衰减',200,199,0],['重度',100,62,26]]){
  const pct=(100*passed/n).toFixed(1)+'%';
  const tr=$('fresh').insertRow();
  for(const cell of [name,refused,n-refused-passed,passed+'/'+n])tr.insertCell().textContent=cell;
  tr.insertCell().innerHTML='<div class="percent"><div class="meter"><i style="--pct:'+pct+'"></i></div><span>'+pct+'</span></div>';
}
window.addEventListener("platechange",render);
const query = new URLSearchParams(location.search);
const jump = query.has('t') && Number.isFinite(+query.get('t'));
const autoplay = !jump && !matchMedia('(prefers-reduced-motion: reduce)').matches;
loadCase(0, jump ? +query.get('t') : autoplay ? -1 : 0.32);
if(autoplay) toggle();
const resize=new ResizeObserver(render);
for(const el of all('canvas'))resize.observe(el);

