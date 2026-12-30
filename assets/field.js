// A scene and a camera select one rendered background. All assets are local.
(() => {
  "use strict";
  const toggle=document.getElementById("landscape");
  const stage=document.querySelector(".stage");
  const labels={apron:"机场",lake:"湖谷"};
  const plates=new Map();
  let setting=toggle.dataset.start, currentView=0, requested="", shown="", failed=false;
  const alternate=()=>setting==="lake"?"apron":"lake";
  function select(view) {
    currentView=view;
    const key=setting+(view+1);
    if(key===requested)return;
    requested=key; failed=false;
    const label=labels[setting];
    toggle.querySelector("span").textContent=label;
    toggle.title="切换到"+labels[alternate()]+"场景";
    toggle.setAttribute("aria-label","背景为"+label+"，"+toggle.title);
    function apply(img){
      if(requested!==key)return;
      stage.style.setProperty("--viewpoint",'url("'+img.src+'")');
      stage.dataset.scenery=key;
      shown=key;
      window.dispatchEvent(new Event("platechange"));
    }
    if(plates.has(key)){ apply(plates.get(key)); return; }
    const img=new Image();
    img.onload=()=>{plates.set(key,img);apply(img)};
    img.onerror=()=>{
      if(requested!==key)return;
      failed=true;
      toggle.querySelector("span").textContent="重试";
      toggle.title = "点击重试加载场景";
      toggle.setAttribute("aria-label", toggle.title);
      window.dispatchEvent(new Event("platechange"));
    };
    img.src="../assets/"+key+".webp";
  }
  toggle.onclick=()=>{
    if(failed)requested=""; else setting=alternate();
    select(currentView);
  };
  function shadow(ctx,w,h,x,span,dz=0){
    if(!shown.startsWith("apron"))return;
    const floorY=shown==="apron1"?.722:.735;
    const y=h*.50+Math.max(h,w*.6)*(floorY-.5);
    ctx.save();
    ctx.translate(x+.097*span,y+dz);
    ctx.scale(span*.29,Math.min(28,h*.049));
    const shade=ctx.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,"rgba(8,17,27,.48)");
    shade.addColorStop(.48,"rgba(8,17,27,.27)");
    shade.addColorStop(1,"rgba(8,17,27,0)");
    ctx.fillStyle=shade;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  // A missing plate is recoverable. The scene switch can retry without
  // interrupting the controls, instruments or playback.
  window.FlightField={
    select, shadow,
    ready:()=>shown===requested&&!!shown,
    loading:()=>requested!==shown&&!failed
  };
  select(0);
})();
