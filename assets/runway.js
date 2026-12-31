// Each MP4 is a complete Cycles render. The video drives the telemetry clock.
(() => {
  "use strict";
  const video = document.querySelector("#flightFilm");
  const stage = video.closest(".stage");
  const wait = document.getElementById("wait");
  const button = document.getElementById("landscape");
  const labels = {apron:"机场",lake:"湖谷"};
  const type = video.dataset.demo;
  const duration = type === "hover" ? 12 : 6;
  let environment=button.dataset.start, key="", generation=0;
  let wanted=false, enabled=true, target=0, rate=1, stalled=false, failed=false;
  let noticeTimer=0;
  video.muted=true;
  video.defaultMuted=true;

  function status(){
    clearTimeout(noticeTimer);
    if(!enabled) { wait.hidden=true; return; }
    if(failed){
      wait.textContent="加载失败，点击播放重试";
      wait.hidden=false;
    }else if(stalled || video.readyState<2 || video.seeking){
      noticeTimer=setTimeout(()=>{
        wait.textContent="正在加载回放…";
        wait.hidden=false;
      },180);
    }else{
      wait.hidden=true;
    }
  }

  function onFailure(){
    if(!enabled)return;
    failed=true;
    wanted=false;
    window.dispatchEvent(new Event("filmstop"));
    status();
  }

  function begin(){
    if(!enabled||!wanted||!key)return;
    const id=generation;
    video.playbackRate=rate;
    video.play().catch(error=>{
      if(id!==generation || !wanted || error.name==="AbortError")return;
      if(error.name==="NotAllowedError"){
        wanted=false;
        window.dispatchEvent(new Event("filmstop"));
        wait.hidden=true;
      }else onFailure();
    });
  }

  function position(seconds){
    if(!Number.isFinite(seconds))return;
    target=Math.min(duration-.001,Math.max(0,seconds));
    if(video.readyState>=1 && Math.abs(video.currentTime-target)>.003){
      video.currentTime=target;
    }
  }
  function activate(){
    generation++;
    failed=false;
    stalled=false;
    video.pause();
    video.src="../films/"+key+".mp4";
    video.defaultPlaybackRate=rate;
    video.load();
    status();
    begin();
  }
  function select(profile,view,seconds,instrument=false){
    if(instrument){
      if(enabled){
        video.pause(); enabled=false;
        video.hidden=true; button.hidden=true; status();
      }
      return;
    }
    const resumed=!enabled;
    enabled=true; video.hidden=false; button.hidden=false;
    const next=[type,profile,environment,view].join("-");
    if(key!==next){
      key=next;
      stage.dataset.scenery=environment+(view+1);
      target=seconds;
      activate();
    }else if(resumed){
      position(seconds);
      begin();
    }else if(!wanted&&!failed)position(seconds);
  }
  function pause(){ wanted=false; video.pause(); }
  function play(seconds,speed){
    wanted=true;
    rate=speed;
    if(!enabled)return;
    if(failed){target=seconds;activate();return;}
    position(seconds);
    begin();
  }
  function time(){
    if(failed||!enabled||video.seeking||video.readyState<2)return null;
    return video.ended ? duration : video.currentTime;
  }
  function setRate(speed){
    rate=speed;
    video.defaultPlaybackRate=speed;
    video.playbackRate=speed;
  }
  video.addEventListener("loadedmetadata",()=>{
    position(target);
    video.playbackRate=rate;
  });
  video.addEventListener("error",onFailure);
  for (const ev of ["loadeddata","playing","canplay","seeked","ended"]){
    video.addEventListener(ev,()=>{stalled=false; status()});
  }
  video.addEventListener("seeking",status);
  video.addEventListener("waiting",()=>{stalled=true;status()});
  const other=()=>environment==="apron"?"lake":"apron";
  function label(){
    button.querySelector("span").textContent=labels[environment];
    button.title="切换到"+labels[other()]+"场景";
    button.setAttribute("aria-label","当前场景为"+labels[environment]+"，"+button.title);
  }
  button.onclick=()=>{
    environment=other();
    label();
    window.dispatchEvent(new Event("filmchange"));
  };
  label();
  // Only crop the excess sky and foreground within the tested framing range.
  const fit=new ResizeObserver(([entry])=>{
    const {width,height}=entry.contentRect;
    const ratio=width/Math.max(1,height);
    video.style.objectFit=ratio<1.04 || ratio>1.98?"contain":"cover";
  });
  fit.observe(stage);
  window.FlightFilm={select,play,pause,time,setRate};
})();
