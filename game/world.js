'use strict';

const World = (() => {
  const TAU = Math.PI * 2;
  const SIZE = 920;
  const SEA = 0;
  const START = { x: 5, z: 465, yaw: -0.06 };
  const sites = [
    { id:'camp', x:5, z:465, name:'Ternhead Camp', type:'camp', color:'#f4d799', note:'A courier camp above the strand. Run and jump, then hold Shift to open your sail.' },
    { id:'garden', x:-348, z:160, name:'Windglass Garden', type:'prism', color:'#aaf1b6', note:'Stone arches channel the warm updraft. This prism holds the color of living things.' },
    { id:'ruins', x:300, z:91, name:'Copper Orrery', type:'prism', color:'#ffb56d', note:'A broken machine for reading the tides. This prism holds the color of embers.' },
    { id:'gate', x:-122, z:-444, name:'Moonwake Gate', type:'prism', color:'#a6caff', note:'Twin standing stones look out over the northern sea. This prism holds the color of rain.' },
    { id:'beacon', x:76, z:-91, name:'Needle Beacon', type:'beacon', color:'#ffe2a0', note:'Seat the three prisms here and wake the old sea-light.' }
  ];
  const routes = [
    [[5,465],[-52,393],[-133,359],[-207,327],[-257,258],[-348,160],[-286,80],[-191,35],[-80,26],[9,-18],[76,-91]],
    [[5,465],[117,420],[184,355],[210,277],[247,216],[300,91],[265,3],[205,-58],[144,-94],[76,-91]],
    [[76,-91],[61,-187],[14,-261],[-39,-306],[-82,-355],[-122,-444]]
  ];
  const vents = [{ x:-267,z:222,r:82 },{ x:231,z:256,r:87 },{ x:32,z:-250,r:82 },{ x:113,z:29,r:65 }];
  const peaks = [[65,-105,177,230,210],[-292,140,104,195,190],[319,95,118,190,235],[-124,-405,113,195,170],
    [260,-437,155,153,186],[-413,-208,119,150,175],[-1,460,50,185,210],[169,377,37,150,180],[-450,307,88,120,134]];
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const mix = (a,b,t) => a+(b-a)*t;
  const smooth = (a,b,t) => { const f=clamp((t-a)/(b-a),0,1); return f*f*(3-2*f); };

  function hash(x,z) {
    let h = Math.imul(x ^ 51453, 374761393) + Math.imul(z ^ 28179, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function noise(x,z) {
    const ix=Math.floor(x), iz=Math.floor(z);
    const u=smooth(0,1,x-ix), v=smooth(0,1,z-iz);
    return mix(mix(hash(ix,iz),hash(ix+1,iz),u),mix(hash(ix,iz+1),hash(ix+1,iz+1),u),v);
  }

  function rawHeight(x,z) {
    const angle=Math.atan2(z,x);
    const shore=628+96*Math.sin(angle*3+0.5)+63*Math.cos(angle*5-0.7)+37*Math.sin(angle*9);
    const interior=1-Math.hypot(x*1.04,z*0.93)/shore;
    let y=clamp(interior*137-12,-37,64);
    for(const [px,pz,h,sx,sz] of peaks){
      const d=((x-px)/sx)**2+((z-pz)/sz)**2;
      if(d<8) y+=h*Math.exp(-d*1.32);
    }
    const detail=(noise(x/89,z/89)-0.48)*34+(noise(x/32,z/32)-0.5)*13+(noise(x/13,z/13)-0.5)*4;
    // Detached stacks stand above the bay and break up the coast silhouette.
    for(const [ix,iz,r,h] of [[-751,-319,101,97],[682,294,85,83],[235,-761,106,102],[-710,-389,52,61]]){
      const d=((x-ix)**2+(z-iz)**2)/(r*r);
      y=Math.max(y,-25+h*Math.exp(-d*1.65));
    }
    return y+detail*smooth(-28,42,y);
  }

  for(const site of sites) site.y=rawHeight(site.x,site.z);

  function height(x,z) {
    let y=rawHeight(x,z);
    for(const site of sites){
      const d=Math.hypot(x-site.x,z-site.z);
      if(d<41) y=mix(site.y,y,smooth(16,41,d));
    }
    return y;
  }

  function trackDistance(x,z) {
    let d=1e9;
    for(const route of routes) for(let i=1;i<route.length;i++){
      const [ax,az]=route[i-1],[bx,bz]=route[i], dx=bx-ax,dz=bz-az;
      const t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
      d=Math.min(d,(x-ax-t*dx)**2+(z-az-t*dz)**2);
    }
    return Math.sqrt(d);
  }

  function surface(x,z,y,slope) {
    const wet=noise(x/134+11,z/134-20);
    const sand=[0.67,0.48,0.30], moss=[0.29,0.53,0.32], jade=[0.115,0.39,0.35];
    const clay=[0.59,0.35,0.24], slate=[0.33,0.45,0.46], ridge=[0.66,0.57,0.45];
    const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
    if(y<10) return blend([0.12,0.28,0.28],sand,smooth(-13,10,y));
    const rock=smooth(0.33,0.94,slope);
    const strata=smooth(-0.75,0.85,Math.sin(y*0.29+x*0.013-z*0.009));
    let grass=blend(moss,jade,smooth(0.29,0.68,wet));
    grass=blend(grass,ridge,smooth(162,248,y)*0.86);
    let result=blend(grass,blend(clay,slate,strata),rock);
    const road=1-smooth(3.5,9.4,trackDistance(x,z)+(wet-0.5)*4);
    result=blend(result,[0.68,0.51,0.32],road*0.82);
    return result;
  }

  function nearestSite(x,z) {
    let best=sites[0], distance=Infinity;
    for(const site of sites){
      const d=Math.hypot(x-site.x,z-site.z);
      if(d<distance){best=site;distance=d;}
    }
    return {site:best,distance};
  }

  function makeChart() {
    const canvas=document.createElement('canvas'); canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d');
    const image=ctx.createImageData(512,512);
    const low=-760, span=1520;
    const world=(pixel)=>low+pixel/512*span;
    for(let row=0;row<512;row++) for(let col=0;col<512;col++){
      const x=world(col), z=world(row), y=height(x,z);
      const light=clamp((height(x-4,z-5)-y)*4,-21,22);
      const line=y>=6 && y%20<2.1 ? -15 : 0;
      let color;
      if(y<0){
        const blue=smooth(-35,0,y);
        color=[mix(19,52,blue),mix(47,109,blue),mix(62,114,blue)];
      } else if(y<6) color=[191,160,111];
      else color=[69+y*0.44+light+line,108+y*0.25+light+line,91+y*0.21+light+line];
      const p=(row*512+col)*4;
      image.data[p]=color[0]; image.data[p+1]=color[1]; image.data[p+2]=color[2]; image.data[p+3]=255;
    }
    ctx.putImageData(image,0,0);
    const map=(v)=>(v-low)*512/span;
    ctx.strokeStyle='#c7e3cc27';ctx.lineWidth=1;
    for(let a=32;a<512;a+=64){ctx.beginPath();ctx.moveTo(a,0);ctx.lineTo(a,512);ctx.moveTo(0,a);ctx.lineTo(512,a);ctx.stroke();}
    ctx.strokeStyle='#f6d39cbd';ctx.lineWidth=1.4;ctx.setLineDash([3,3]);
    for(const route of routes){
      ctx.beginPath();
      route.forEach(([x,z],i)=>i===0?ctx.moveTo(map(x),map(z)):ctx.lineTo(map(x),map(z)));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    return {canvas,map};
  }

  return {TAU,SIZE,SEA,START,sites,routes,vents,clamp,mix,smooth,hash,noise,height,surface,trackDistance,nearestSite,makeChart};
})();
