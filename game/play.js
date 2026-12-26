'use strict';

(() => {
  const {TAU,SIZE,START,sites,vents,clamp,mix,smooth,hash,height,nearestSite}=World;
  const byId=id=>document.getElementById(id);
  const view=byId('view'),fx=byId('effects'),ctx=fx.getContext('2d');
  const mini=byId('mini'),chart=byId('chart'),atlas=byId('atlas'),help=byId('help');
  let draw;
  try{draw=Landscape.create(view);}catch(error){byId('error').hidden=false;byId('error').textContent=error.message;return;}
  const map=World.makeChart();
  const storageKey='glasswake-progress-v1';
  let stored={};
  try{stored=JSON.parse(localStorage.getItem(storageKey)||'{}')||{};}catch{}
  const found=new Set(sites.filter(site=>site.type==='prism'&&Array.isArray(stored.found)&&stored.found.includes(site.id)).map(s=>s.id));
  const camp=sites[0], beacon=sites[4];
  let safe=sites.find(s=>s.id===stored.safe&&(s.type==='camp'||found.has(s.id)))||camp;
  const state={
    yaw:START.yaw,pitch:-.185,day:.322,clock:0,dt:0,found,lit:stored.lit===true&&found.size===3,
    p:{x:safe.x,y:safe.y,z:safe.z,vy:0,grounded:true,glide:false,facing:START.yaw,wind:1,moving:false,running:false}
  };
  const p=state.p, held=new Set();
  const prisms=sites.filter(s=>s.type==='prism');
  const elements={ count:byId('count'), objective:byId('objective'),brief:byId('brief'),weather:byId('weather'),
    region:byId('region'),time:byId('time'),tip:byId('tip'),notice:byId('notice'),heading:byId('heading'),
    mode:byId('mode'),meter:byId('meter'),legend:byId('legend') };
  const pips=[...document.querySelectorAll('.prisms i')];
  let selected=null, until=0, drag=null, audio=null, watery=0, jumpQueued=false, interactQueued=false, uiElapsed=1;
  let prev=performance.now();

  function chooseTarget(){
    if(selected)return selected;
    if(state.lit)return null;
    if(found.size===3)return beacon;
    return prisms.filter(s=>!found.has(s.id)).reduce((a,b)=>distance(a)<distance(b)?a:b);
  }

  function distance(s){return Math.hypot(p.x-s.x,p.z-s.z);}

  function save(){
    try{localStorage.setItem(storageKey,JSON.stringify({found:[...found],lit:state.lit,safe:safe.id}));}catch{}
  }

  function announce(message){
    elements.notice.textContent=message;
    until=state.clock+5;
  }

  function pulse(freq,gain=.07,duration=.27){
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    try{
      audio ||= new Audio();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
      const now=audio.currentTime, tone=audio.createOscillator(), env=audio.createGain();
      tone.type='sine';tone.frequency.setValueAtTime(freq,now);
      tone.frequency.exponentialRampToValueAtTime(freq*.58,now+duration);
      env.gain.setValueAtTime(.0001,now);env.gain.exponentialRampToValueAtTime(gain,now+.03);
      env.gain.exponentialRampToValueAtTime(.0001,now+duration);
      tone.connect(env);env.connect(audio.destination);tone.start(now);tone.stop(now+duration);
    }catch{}
  }

  function updateMission(){
    elements.count.textContent=found.size+' / 3';
    prisms.forEach((s,i)=>pips[i].classList.toggle('found',found.has(s.id)));
    if(state.lit){
      elements.objective.textContent='The sea-light is awake';
      elements.brief.textContent='The channel is open. The islands are yours to explore.';
    }else if(found.size===3){
      elements.objective.textContent='Relight Needle Beacon';
      elements.brief.textContent='Follow the gold trail inland. Seat the three prisms at the foot of the tower.';
    }
  }

  function interact(site){
    if(site.type==='prism'&&!found.has(site.id)){
      found.add(site.id);safe=site;selected=null;
      if(found.size===3)announce('Three prisms recovered. Needle Beacon is ready.');
      else announce(site.note);
      updateMission();save();pulse(760,.085,.42);
    }else if(site===beacon&&found.size===3&&!state.lit){
      state.lit=true;selected=null;state.day=.817;
      announce('The beacon is lit. Across the Long Tide, the channel is open.');
      updateMission();save();pulse(390,.11,.68);
    }else{
      announce(site.note);
      if(site===camp){safe=camp;save();}
      pulse(290,.045,.17);
    }
  }

  function returnToSite(){
    p.x=safe.x;p.z=safe.z;p.y=safe.y;p.vy=0;p.wind=1;p.grounded=true;p.glide=false;watery=0;
    draw.resetCamera();
    announce('Returned to '+safe.name+'.');
  }

  function timeLabel(){
    const mins=Math.floor(state.day*1440)%1440;
    return String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0');
  }

  function mapOverlay(canvas,isAtlas){
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    const pad=isAtlas?Math.min(w,h)*.017:0;
    const sz=Math.min(isAtlas?h:w,h)-pad*2, ox=(w-sz)/2,oy=(h-sz)/2;
    const to=v=>map.map(v)*sz/512;
    c.clearRect(0,0,w,h);
    c.fillStyle='#163841';c.fillRect(0,0,w,h);
    const mapSize=isAtlas?sz:w*.91;
    const mx=isAtlas?ox:(w-mapSize)/2,my=isAtlas?oy:(h-mapSize)/2;
    const factor=mapSize/sz;
    c.drawImage(map.canvas,mx,my,mapSize,mapSize);
    for(const s of sites){
      const x=mx+to(s.x)*factor,y=my+to(s.z)*factor;
      c.save();c.translate(x,y);c.rotate(Math.PI/4);
      c.fillStyle=found.has(s.id)?'#163a3f':s.color;c.strokeStyle=s.color;c.lineWidth=isAtlas?2:1.5;
      const r=isAtlas?6.3:4.5;c.fillRect(-r,-r,r*2,r*2);c.strokeRect(-r,-r,r*2,r*2);c.restore();
      if(isAtlas){
        c.font='600 17px Georgia';c.lineWidth=4;c.strokeStyle='#102e35';
        c.strokeText(s.name,x+13,y+5);c.fillStyle='#ffedca';c.fillText(s.name,x+13,y+5);
      }
    }
    const x=clamp(mx+to(p.x)*factor,6,w-6),y=clamp(my+to(p.z)*factor,7,h-7);
    c.save();c.translate(x,y);c.rotate(state.yaw);
    const r=isAtlas?12:9;
    c.beginPath();c.moveTo(0,-r);c.lineTo(r*.65,r*.62);c.lineTo(0,r*.30);c.lineTo(-r*.65,r*.62);c.closePath();
    c.strokeStyle='#102e35';c.lineWidth=4;c.stroke();c.fillStyle='#fffbe8';c.fill();c.restore();
    c.fillStyle='#eee1be';c.font=isAtlas?'bold 18px Consolas':'bold 16px Consolas';
    c.fillText('N',isAtlas?16:11,isAtlas?26:20);
    if(isAtlas){
      c.strokeStyle='#f2dab2';c.lineWidth=2;
      const line=sz*200/1520, bx=20,by=h-25;
      c.beginPath();c.moveTo(bx,by-4);c.lineTo(bx,by);c.lineTo(bx+line,by);c.lineTo(bx+line,by-4);c.stroke();
      c.font='14px Consolas';c.fillText('200 m',bx,by-7);
    }
  }

  function makeLegend(){
    elements.legend.replaceChildren();
    for(const s of sites){
      const button=document.createElement('button'),name=document.createElement('b'),text=document.createElement('small');
      name.textContent=s.name;
      text.textContent=(s.type==='prism'?(found.has(s.id)?'Recovered. ':'Prism site. '):'')+s.note;
      button.append(name,text);button.type='button';button.setAttribute('aria-pressed',String(selected===s));
      button.addEventListener('click',()=>{selected=selected===s?null:s;toggle(atlas,false);announce(selected?'Tracking '+s.name+'.':'Waypoint cleared.');});
      elements.legend.append(button);
    }
  }

  function toggle(panel,open=panel.hidden){
    if(panel===atlas){
      if(open&&!help.hidden)toggle(help,false);
      byId('mapButton').setAttribute('aria-expanded',String(open));
      if(open){makeLegend();mapOverlay(chart,true);}
    }else{
      if(open&&!atlas.hidden)toggle(atlas,false);
      byId('helpButton').setAttribute('aria-expanded',String(open));
    }
    if(open){held.clear();jumpQueued=interactQueued=false;}
    panel.hidden=!open;
  }

  function resize(){
    const dpr=Math.min(window.devicePixelRatio||1,1.5);
    view.width=fx.width=Math.max(1,Math.round(view.clientWidth*dpr));
    view.height=fx.height=Math.max(1,Math.round(view.clientHeight*dpr));
  }

  function update(dt){
    state.clock+=dt;state.day=(state.day+dt/340)%1;
    const left=held.has('KeyA'),right=held.has('KeyD');
    const forward=held.has('KeyW')||held.has('ArrowUp'),back=held.has('KeyS')||held.has('ArrowDown');
    state.yaw+=((held.has('KeyR')||held.has('ArrowRight')?1:0)-(held.has('KeyQ')||held.has('ArrowLeft')?1:0))*dt*1.52;
    state.yaw=(state.yaw%TAU+TAU)%TAU;
    const airKey=held.has('ShiftLeft')||held.has('ShiftRight');
    if(jumpQueued&&p.grounded&&p.y>=.2){p.vy=14.7;p.grounded=false;pulse(215,.029,.13);}
    jumpQueued=false;
    p.glide=airKey&&!p.grounded&&p.wind>.035&&p.y>1.4;
    p.running=airKey&&p.grounded;
    let stride=Number(forward)-Number(back),strafe=Number(right)-Number(left);
    if(p.glide)stride=Math.max(stride,.74);
    const len=Math.hypot(stride,strafe);
    p.moving=len>0;
    if(p.moving){
      const speed=p.glide?56:p.y<1?10:p.running?41:25;
      const dx=(Math.sin(state.yaw)*stride+Math.cos(state.yaw)*strafe)/len;
      const dz=(-Math.cos(state.yaw)*stride+Math.sin(state.yaw)*strafe)/len;
      p.x=clamp(p.x+dx*speed*dt,-SIZE+15,SIZE-15);
      p.z=clamp(p.z+dz*speed*dt,-SIZE+15,SIZE-15);
      p.facing=Math.atan2(dx,-dz);
    }
    const base=height(p.x,p.z), ground=Math.max(base,.20);
    if(p.grounded&&ground<p.y-1.9)p.grounded=false;
    if(p.grounded)p.y=ground;
    else{
      const lift=vents.reduce((a,v)=>Math.max(a,1-smooth(13,v.r,Math.hypot(p.x-v.x,p.z-v.z))),0);
      if(p.glide){
        p.vy=mix(p.vy,-4.6+lift*20,1-Math.exp(-dt*2.7));
        p.wind=clamp(p.wind+(lift*.20-.044)*dt,0,1);
      }else p.vy=Math.max(-57,p.vy-33*dt);
      p.y+=p.vy*dt;
      if(p.y<=ground){p.y=ground;p.vy=0;p.grounded=true;p.glide=false;}
      if(p.y>360){p.y=360;p.vy=Math.min(0,p.vy);}
    }
    if(p.grounded&&base>=.2)p.wind=Math.min(1,p.wind+dt*.34);
    if(p.y<1&&base<.2){
      watery+=dt;
      if(watery>=5.5)returnToSite();
    }else watery=0;
    if(interactQueued){
      const near=nearestSite(p.x,p.z);
      if(near.distance<17&&Math.abs(p.y-near.site.y)<7)interact(near.site);
      interactQueued=false;
    }
  }

  function glow(x,y,r,color,strength){
    const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,color+Math.round(strength*255).toString(16).padStart(2,'0'));
    gradient.addColorStop(1,color+'00');
    ctx.fillStyle=gradient;ctx.fillRect(x-r,y-r,r*2,r*2);
  }

  function renderEffects(){
    ctx.clearRect(0,0,fx.width,fx.height);
    const px=fx.width/view.clientWidth;
    for(const s of sites){
      if((s.type==='prism'&&!found.has(s.id))||(s===beacon&&state.lit)){
        const y=s.y+(s===beacon?37:s.id==='ruins'?10.2:6);
        const point=draw.project(s.x,y,s.z);
        if(point&&point.x>0&&point.x<fx.width&&point.y>0&&point.y<fx.height){
          const f=clamp(330/point.dist,.25,2.3), r=14*f*px;
          glow(point.x,point.y,r,s.color,.53);
          if(s===beacon){
            const beam=ctx.createLinearGradient(point.x,point.y,point.x,Math.max(0,point.y-115*px));
            beam.addColorStop(0,'#ffe6b5bd');beam.addColorStop(1,'#ffe6b500');
            ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(point.x-r*.2,point.y);ctx.lineTo(point.x+r*.2,point.y);
            ctx.lineTo(point.x+r*.68,point.y-115*px);ctx.lineTo(point.x-r*.68,point.y-115*px);ctx.fill();
          }
        }
      }
    }
    for(let i=0;i<vents.length;i++) for(let j=0;j<16;j++){
      const v=vents[i], t=(hash(i,j)+state.clock*.12)%1, angle=j*2.399+t*7.3;
      const r=7+t*22, x=v.x+Math.sin(angle)*r,z=v.z+Math.cos(angle)*r;
      const point=draw.project(x,height(v.x,v.z)+2+t*49,z);
      if(point&&point.dist<380){
        const alpha=Math.max(0,(1-t)*.67*(1-point.dist/380));
        ctx.fillStyle='rgba(193,247,204,'+alpha+')';
        ctx.beginPath();ctx.ellipse(point.x,point.y,px*1.3,px*(1.5+t*3.4),-.25,0,TAU);ctx.fill();
      }
    }
    const target=chooseTarget();
    if(!target||distance(target)<17)return;
    const point=draw.project(target.x,target.y+(target===beacon?48:27),target.z);
    if(!point||point.x<260*px||point.x>fx.width-155*px||point.y<98*px||point.y>fx.height-95*px)return;
    const x=point.x,y=point.y;
    ctx.save();ctx.translate(x,y);ctx.scale(px,px);
    ctx.fillStyle='#162e34d9';ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(6,0);ctx.lineTo(0,6);ctx.lineTo(-6,0);ctx.closePath();ctx.fill();
    ctx.strokeStyle=target.color;ctx.lineWidth=1;ctx.stroke();
    ctx.font='600 11px Segoe UI';ctx.textAlign='center';ctx.strokeStyle='#142e31';ctx.lineWidth=3;
    const name=target.name.toUpperCase()+'  '+Math.round(distance(target))+' m';
    ctx.strokeText(name,0,-11);ctx.fillStyle='#fff2d4';ctx.fillText(name,0,-11);ctx.restore();
  }

  function updateUI(){
    const area=nearestSite(p.x,p.z), hours=state.day*24;
    elements.weather.textContent=hours<5||hours>=20?'NIGHT':hours<9?'DAWN':hours<16?'DAYLIGHT':'DUSK';
    const locale=area.distance<105?area.site.name:p.z< -240?'Moonwake Reach':p.x>190?'Copper Ridges':p.x<-175?'Windglass Slopes':'The Long Tide';
    elements.region.textContent=locale;
    elements.time.textContent=timeLabel();
    mini.parentElement.title='Chart position: '+Math.round(p.x)+', '+Math.round(p.z)+' m';
    const heading=Math.round(state.yaw/TAU*8)%8;
    const target=chooseTarget();
    const dir=['N','NE','E','SE','S','SW','W','NW'];
    const degrees=(Math.round(state.yaw/TAU*360)+360)%360;
    const bearing=target?(Math.round(Math.atan2(target.x-p.x,p.z-target.z)/TAU*8)+8)%8:null;
    elements.heading.textContent=dir[heading]+' '+String(degrees).padStart(3,'0')+(bearing===null?'':'  /  WAYPOINT '+dir[bearing]);
    const nearby=area.distance<17&&Math.abs(p.y-area.site.y)<7;
    elements.tip.textContent=nearby?'E · '+(area.site.type==='prism'&&!found.has(area.site.id)?'Recover prism':area.site===beacon&&found.size===3&&!state.lit?'Relight beacon':'Read '+area.site.name):'';
    elements.mode.textContent=p.glide?'SAIL DEPLOYED':watery>0?'SWIMMING':p.running?'RUNNING':'ON FOOT';
    elements.meter.style.width=(p.wind*100).toFixed(1)+'%';
    if(state.clock>=until)elements.notice.textContent='';
    mapOverlay(mini,false);
  }

  const keys=new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyR','KeyE','KeyM','KeyT','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Space','Backspace','Escape','Slash']);
  window.addEventListener('keydown',event=>{
    if(!keys.has(event.code)||event.metaKey||event.ctrlKey||event.altKey)return;
    if(event.code==='Space'&&event.target instanceof HTMLButtonElement)return;
    event.preventDefault();
    if(!event.repeat){
      if(event.code==='KeyM')return toggle(atlas);
      if(event.code==='Slash')return toggle(help);
      if(event.code==='Escape'){if(!atlas.hidden)toggle(atlas,false);if(!help.hidden)toggle(help,false);return;}
      if(event.code==='Backspace'){if(atlas.hidden&&help.hidden)returnToSite();return;}
      if(event.code==='KeyT'&&atlas.hidden&&help.hidden){
        const stops=[.30,.53,.72,.86], next=stops.find(t=>t>state.day+.03);
        state.day=next??stops[0];announce('Rested until '+timeLabel()+'.');return;
      }
      if(event.code==='Space'&&atlas.hidden&&help.hidden)jumpQueued=true;
      if(event.code==='KeyE'&&atlas.hidden&&help.hidden)interactQueued=true;
    }
    if(atlas.hidden&&help.hidden)held.add(event.code);
  });
  window.addEventListener('keyup',event=>held.delete(event.code));
  window.addEventListener('blur',()=>{drag=null;held.clear();});
  view.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    drag=event.pointerId;view.setPointerCapture(drag);
  });
  view.addEventListener('pointermove',event=>{
    if(event.pointerId!==drag)return;
    state.yaw-=event.movementX*.005;
    state.pitch=clamp(state.pitch+event.movementY*.005,-.61,.37);
  });
  view.addEventListener('lostpointercapture',()=>{drag=null;});
  byId('mapButton').addEventListener('click',()=>toggle(atlas));
  byId('helpButton').addEventListener('click',()=>toggle(help));
  byId('closeAtlas').addEventListener('click',()=>{toggle(atlas,false);byId('mapButton').focus();});
  byId('closeHelp').addEventListener('click',()=>{toggle(help,false);byId('helpButton').focus();});
  window.addEventListener('resize',resize);
  resize();updateMission();updateUI();
  function frame(now){
    const dt=clamp((now-prev)/1000,0,.040);prev=now;
    if(atlas.hidden&&help.hidden){
      state.dt=dt;update(dt);draw.drawScene(state);renderEffects();
      uiElapsed+=dt;
      if(uiElapsed>.12){updateUI();uiElapsed=0;}
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
