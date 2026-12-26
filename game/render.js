'use strict';

const Landscape = (() => {
  const {TAU,SIZE,SEA,sites,vents,clamp,mix,smooth,hash,height,surface,trackDistance}=World;
  const add=(a,b)=>a.map((v,i)=>v+b[i]);
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=(a)=>{ const n=Math.hypot(...a)||1; return a.map(v=>v/n); };
  const scale=(a,f)=>a.map(v=>v*f);
  const ochre=[0.89,0.52,0.27], brass=[0.78,0.56,0.32], iron=[0.38,0.43,0.41], dark=[0.10,0.20,0.22];
  const shaderCommon=`
    precision highp float;
    uniform vec3 uEye, uForward, uRight, uUp, uSun, uHaze;
    uniform vec2 uSize;
    uniform float uLight, uClock, uLens, uBeacon;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float grain(vec2 p){vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
  `;
  const skyVertex=`
    attribute vec2 aQuad;
    varying vec2 vUv;
    void main(){vUv=aQuad;gl_Position=vec4(aQuad,1.,1.);}
  `;
  const skyFragment=shaderCommon+`
    varying vec2 vUv;
    void main(){
      vec3 ray=normalize(uForward+(uRight*vUv.x*uSize.x/uSize.y+uUp*vUv.y)/uLens);
      float high=max(0.,ray.y), horizon=exp(-high*6.);
      vec3 night=mix(vec3(.045,.085,.18),vec3(.20,.30,.41),horizon);
      vec3 day=mix(vec3(.18,.48,.58),uHaze,horizon);
      vec3 col=mix(night,day,uLight);
      float d=max(dot(ray,uSun),0.);
      float solar=smoothstep(.99928,.99943,d);
      float glow=pow(d,14.)*.26+pow(d,116.)*.33;
      col+=vec3(1.,.58,.32)*(glow+.72*solar)*uLight;
      float moon=smoothstep(.99935,.99965,dot(ray,normalize(vec3(.28,.39,-.86))));
      col+=vec3(.53,.70,.89)*moon*(1.-uLight);
      vec2 starGrid=(ray.xz/max(.14,ray.y+.43))*254.;
      float spark=1.-smoothstep(.04,.13,length(fract(starGrid)-.5));
      col+=spark*step(.967,hash(floor(starGrid)))*(1.-uLight)*smoothstep(.02,.17,ray.y)*.78;
      vec2 clouds=ray.xz/(max(.04,ray.y+.095))*2.6+vec2(uClock*.009,0.);
      float f=grain(clouds*.71)*.6+grain(clouds*1.8)*.27+grain(clouds*4.2)*.13;
      float mist=smoothstep(.48,.76,f)*smoothstep(.03,.20,ray.y)*(1.-smoothstep(.38,.73,ray.y));
      col=mix(col,mix(vec3(.20,.27,.39),vec3(1.,.83,.65),uLight),mist*.52);
      gl_FragColor=vec4(col,1.);
    }
  `;
  const meshVertex=shaderCommon+`
    attribute vec3 aPosition, aColor;
    attribute float aMaterial;
    varying vec3 vWorld,vColor;
    varying float vMaterial,vDepth;
    void main(){
      vec3 d=aPosition-uEye;
      float z=dot(d,uForward);
      gl_Position=vec4(dot(d,uRight)*uLens*uSize.y/uSize.x,dot(d,uUp)*uLens,z-.7,z);
      vDepth=z;vWorld=aPosition;vColor=aColor;vMaterial=aMaterial;
    }
  `;
  const meshFragment=shaderCommon+`
    varying vec3 vWorld,vColor;
    varying float vMaterial,vDepth;
    void main(){
      float fog=1.-exp(-max(vDepth,0.)*.00089);
      vec3 atmosphere=mix(vec3(.085,.132,.235),uHaze,uLight);
      vec3 shade=mix(vec3(.33,.46,.72),vec3(1.18,1.10,.94),uLight);
      vec3 col=vColor*shade;
      if(vMaterial<.5){
        float fleck=grain(vWorld.xz*1.22+vWorld.y*.17);
        float band=grain(vWorld.xz*.073+vWorld.y*.15);
        col*=.90+fleck*.14+band*.10;
        if(vWorld.y<0.) col*=vec3(.47,.72,.74);
        col=mix(col,vec3(.63,.89,.78), (1.-smoothstep(.16,1.25,abs(vWorld.y)))*.7);
      }else if(vMaterial<1.5){
        vec2 p=vWorld.xz;
        float wave=sin(p.x*.108+p.y*.178+uClock*2.1)+sin(p.x*.31-p.y*.21-uClock*1.7)*.47;
        float second=sin(p.x*.037+p.y*.22+uClock*1.29)*.48;
        float foam=smoothstep(1.22,1.72,wave+second)*.30;
        vec3 ray=normalize(vWorld-uEye);
        float glitter=pow(max(0.,dot(normalize(vec3(ray.x,abs(ray.y),ray.z)+vec3(wave*.023,.0,second*.068)),uSun)),36.);
        float crest=smoothstep(.66,.87,grain(p*.047+uClock*.024))*.16;
        col=mix(vec3(.042,.13,.23),vec3(.105,.45,.49),uLight);
        col+=foam*mix(vec3(.13,.20,.30),vec3(.39,.64,.55),uLight);
        col+=crest*vec3(.21,.41,.40)+glitter*vec3(.74,.44,.23)*uLight;
        vec3 horizonColor=mix(vec3(.20,.30,.41),uHaze,uLight);
        gl_FragColor=vec4(mix(col,horizonColor,smoothstep(0.,2400.,vDepth)),1.);
        return;
      }else if(vMaterial>2.5){
        col=vColor*(1.05+.10*sin(uClock*4.+vWorld.y*.15));
        fog*=.43;
      }
      float beaconGlow=1.-smoothstep(1.,48.,length(vWorld.xz-vec2(76.,-91.)));
      col+=vec3(.42,.26,.10)*beaconGlow*uBeacon;
      gl_FragColor=vec4(mix(col,atmosphere,fog),1.);
    }
  `;

  class Geometry {
    constructor(){this.data=[];}
    vertex(point,color,kind){this.data.push(...point,...color,kind);}
    triangle(a,b,c,color,kind=2){
      const normal=norm(cross(sub(b,a),sub(c,a)));
      const lit=kind===1||kind===3?1:.63+.37*Math.abs(dot(normal,[.41,.83,-.38]));
      const tint=scale(color,lit);
      this.vertex(a,tint,kind); this.vertex(b,tint,kind); this.vertex(c,tint,kind);
    }
    quad(a,b,c,d,color,kind=2){this.triangle(a,b,c,color,kind);this.triangle(a,c,d,color,kind);}
    pillar(x,y,z,r0,r1,h,color,sides=8,turn=0,kind=2){
      const top=[x,y+h,z];
      for(let i=0;i<sides;i++){
        const a=i*TAU/sides+turn,b=(i+1)*TAU/sides+turn;
        const va=[Math.cos(a),0,Math.sin(a)], vb=[Math.cos(b),0,Math.sin(b)];
        const base=[x,y,z];
        const p=add(base,scale(va,r0)), q=add(base,scale(vb,r0));
        const s=add(top,scale(va,r1)), t=add(top,scale(vb,r1));
        const tint=scale(color,.80+.20*hash(i,sides));
        if(r1>0){this.quad(p,q,t,s,tint,kind);this.triangle(top,s,t,tint,kind);}
        else this.triangle(p,q,top,tint,kind);
      }
    }
    box(x,y,z,w,h,d,color,turn=0,kind=2){
      const cos=Math.cos(turn),sin=Math.sin(turn);
      const at=(px,py,pz)=>[x+px*cos+pz*sin,y+py,z+pz*cos-px*sin];
      const a=at(-w/2,0,-d/2),b=at(w/2,0,-d/2),c=at(w/2,0,d/2),e=at(-w/2,0,d/2);
      const up=p=>[p[0],p[1]+h,p[2]];
      this.quad(a,b,up(b),up(a),color,kind);this.quad(b,c,up(c),up(b),color,kind);
      this.quad(c,e,up(e),up(c),color,kind);this.quad(e,a,up(a),up(e),color,kind);
      this.quad(up(a),up(b),up(c),up(e),color,kind);
    }
    beam(a,b,w,color,kind=2){
      const along=norm(sub(b,a));
      const side=scale(norm(cross(along,Math.abs(along[1])>.92?[0,0,1]:[0,1,0])),w/2);
      const rim=scale(norm(cross(side,along)),w/2);
      const offsets=[add(side,rim),sub(side,rim),scale(add(side,rim),-1),sub(rim,side)];
      for(let i=0;i<4;i++){
        const p=offsets[i],q=offsets[(i+1)%4];
        this.quad(add(a,p),add(a,q),add(b,q),add(b,p),color,kind);
      }
    }
    ring(x,y,z,r,w,color,tilt=0,spin=0,kind=2){
      const at=a=>{
        const u=Math.cos(a)*r,v=Math.sin(a)*r;
        return [x+u*Math.cos(spin)+v*Math.sin(tilt)*Math.sin(spin),y+v*Math.cos(tilt),z-u*Math.sin(spin)+v*Math.sin(tilt)*Math.cos(spin)];
      };
      for(let i=0;i<28;i++) this.beam(at(TAU*i/28),at(TAU*(i+1)/28),w,color,kind);
    }
    jewel(x,y,z,r,h,color,spin){
      for(let i=0;i<5;i++){
        const a=i*TAU/5+spin,b=(i+1)*TAU/5+spin;
        const p=[x+r*Math.cos(a),y,z+r*Math.sin(a)],q=[x+r*Math.cos(b),y,z+r*Math.sin(b)];
        this.triangle([x,y+h,z],p,q,scale(color,1-i*.083),3);
        this.triangle([x,y-h*.64,z],q,p,scale(color,.48+i*.06),3);
      }
    }
  }

  function terrain(){
    const geo=new Geometry(), step=8, width=SIZE*2/step+1;
    const points=new Array(width*width), colors=new Array(width*width);
    for(let row=0;row<width;row++) for(let col=0;col<width;col++){
      const x=col*step-SIZE,z=row*step-SIZE,y=height(x,z), idx=row*width+col;
      const dx=(height(x+2,z)-height(x-2,z))/4,dz=(height(x,z+2)-height(x,z-2))/4;
      const slope=Math.hypot(dx,dz);
      const light=clamp((.83-dx*.41+dz*.38)/Math.hypot(1,slope),0,1);
      colors[idx]=scale(surface(x,z,y,slope),.56+.45*light+hash(col,row)*.075);
      points[idx]=[x,y,z];
    }
    function face(a,b,c){geo.vertex(points[a],colors[a],0);geo.vertex(points[b],colors[b],0);geo.vertex(points[c],colors[c],0);}
    for(let row=0;row<width-1;row++) for(let col=0;col<width-1;col++){
      const a=row*width+col,b=a+1,c=a+width,d=c+1;
      if((row+col)%2){face(a,b,c);face(b,d,c);}else{face(a,b,d);face(a,d,c);}
    }
    return geo;
  }

  function grove(geo,x,y,z,h,variant){
    geo.pillar(x,y-.8,z,h*.057,h*.031,h*.49,[.28,.22,.16],5);
    const green=variant>.64?[.29,.47,.31]:[.13,.34,.28];
    geo.pillar(x,y+h*.28,z,h*.27,h*.024,h*.52,green,6,variant*TAU);
    geo.pillar(x+h*.031,y+h*.51,z,h*.21,0,h*.49,scale(green,1.13),6,variant*TAU+.3);
  }

  function islandDetails(){
    const geo=new Geometry();
    for(let i=0;i<6500;i++){
      const x=(hash(i,1)-.5)*1500, z=(hash(i,2)-.5)*1480;
      const y=height(x,z);
      if(y<8||sites.some(s=>Math.hypot(x-s.x,z-s.z)<22)) continue;
      const slope=Math.hypot(height(x+2,z)-y,height(x,z+2)-y)/2;
      const r=hash(i,3), road=trackDistance(x,z)<8, meadow=World.noise(x/82,z/82);
      if(!road && y>22 && y<237 && slope<.64 && r<.26 && meadow>.42){
        grove(geo,x,y,z,5+hash(i,4)*12,r*4);
      }else if(!road && r>.83){
        const s=1+hash(i,4)*5;
        geo.pillar(x,y-1,z,s,s*.28,s*.9,[.48,.44,.36],5,r*TAU);
      }else if(!road && slope<.62 && r<.8){
        const h=1+hash(i,7)*2.8;
        const tint=r>.57?[.78,.60,.33]:[.40,.57,.30];
        for(let blade=0;blade<3;blade++){
          const a=(r+blade/3)*TAU,d=Math.cos(a),e=Math.sin(a);
          geo.triangle([x-d*.21,y-.28,z-e*.21],[x+d*.21,y-.28,z+e*.21],[x+d*h*.42,y+h,z+e*h*.42],tint);
        }
      }
    }
    for(const route of World.routes) for(let j=1;j<route.length;j++){
      const [a,b]=route[j-1],[c,d]=route[j];
      const x=mix(a,c,.66)+7,z=mix(b,d,.66)+5,y=height(x,z);
      geo.pillar(x,y-.4,z,.7,.45,3.1,iron,5);
      geo.pillar(x,y+2.6,z,.52,.36,.45,[.92,.68,.32],5,0,3);
    }
    for(const site of sites){
      const {id,x,y,z}=site;
      if(id==='camp'){
        geo.box(x-14,y-.4,z-15,15,1.6,11,dark,.08);
        const a=[x-20,y+1,z-19],b=[x-7,y+1,z-19],c=[x-20,y+1,z-8],d=[x-7,y+1,z-8];
        const ridgeA=[x-13.5,y+7,z-19],ridgeB=[x-13.5,y+7,z-8];
        geo.quad(a,c,ridgeB,ridgeA,ochre);geo.quad(b,d,ridgeB,ridgeA,brass);
        geo.triangle(a,b,ridgeA,dark);geo.beam(ridgeB,[x-13.5,y+.4,z-8],.58,iron);
        geo.box(x-3,y-.1,z-17,3,2.1,3,brass,.1);
        geo.pillar(x-11,y-.12,z+2,2.7,2.1,1,iron,10);
        geo.pillar(x-11,y+.8,z+2,1.5,0,2.4,[1,.39,.14],6,0,3);
        geo.beam([x+10,y,z-12],[x+10,y+12,z-12],.48,iron);
        geo.triangle([x+10,y+11.6,z-12],[x+10,y+8,z-12],[x+17,y+10.4,z-10],[.95,.62,.27]);
        continue;
      }
      geo.pillar(x,y-.7,z,11.6,11.6,1.7,dark,12,Math.PI/12);
      geo.pillar(x,y+.85,z,9.9,9.9,.56,brass,12,Math.PI/12);
      if(id==='garden'){
        for(let g=0;g<3;g++){
          const oz=z+(g-1)*13,ox=x+(g-1)*11;
          for(let i=0;i<10;i++){
            const a=Math.PI*i/10,b=Math.PI*(i+1)/10;
            const rock=g===1?iron:scale(iron,.77);
            geo.beam([ox+Math.cos(a)*12,y+2+Math.sin(a)*14,oz],[ox+Math.cos(b)*12,y+2+Math.sin(b)*14,oz],2.7,rock);
          }
          geo.box(ox-12,y-.6,oz,4,3.5,4,iron);geo.box(ox+12,y-.6,oz,4,3.5,4,iron);
        }
      }else if(id==='ruins'){
        geo.pillar(x,y+1.35,z,4.2,2.9,5.3,dark,10);
        geo.ring(x,y+13,z,10,.88,brass,.46,-.35);
        geo.ring(x,y+13,z,13,1.25,ochre,-.70,.86);
        geo.ring(x,y+13,z,8,.62,iron,1.5,.3);
        for(let i=0;i<6;i++){
          const a=i*TAU/6;
          geo.box(x+Math.cos(a)*15,y-.5,z+Math.sin(a)*15,2.8,6+(i%3)*1.6,3.7,iron,a);
        }
      }else if(id==='gate'){
        geo.pillar(x-10,y-.3,z,3.5,1.7,18,iron,5,.4);
        geo.pillar(x+10,y-.3,z,3.5,1.7,18,iron,5,.4);
        geo.beam([x-11,y+17,z],[x+11,y+17,z],3.1,iron);
        for(let i of [-1,1]){
          geo.beam([x+i*10,y+3,z+2.1],[x+i*10,y+14,z+1.5],.33,[.30,.61,.92],3);
          geo.ring(x+i*15,y+7,z,4.5,.62,brass,.12,-.4);
        }
      }else{
        for(let i=0;i<4;i++){
          const a=i*TAU/4+Math.PI/4;
          const p=[x+Math.cos(a)*9,y+1.4,z+Math.sin(a)*9];
          const q=[x+Math.cos(a)*2.5,y+38,z+Math.sin(a)*2.5];
          geo.beam(p,q,1.3,iron);
          geo.beam(p,[x-Math.cos(a)*1.8,y+31,z-Math.sin(a)*1.8],.64,brass);
        }
        geo.pillar(x,y+30,z,5.5,4.6,2.6,iron,8);
        geo.pillar(x,y+32.6,z,4.7,3.4,5.6,dark,8);
        geo.pillar(x,y+39,z,4.3,.3,5.1,brass,8);
        geo.ring(x,y+35.8,z,6.5,.58,brass,1.57);
      }
      if(site.type==='prism') geo.pillar(x,y+1.4,z,2.4,1.23,2.3,iron,6);
    }
    for(const vent of vents){
      const y=height(vent.x,vent.z);
      for(let i=0;i<9;i++){
        const a=i*TAU/9,h=1.5+hash(i,19)*3.1;
        const x=vent.x+Math.cos(a)*6,z=vent.z+Math.sin(a)*6;
        geo.pillar(x,height(x,z)-.5,z,1.4,.3,h,iron,5);
      }
      geo.pillar(vent.x,y-.25,vent.z,3.7,3.1,1.03,[.38,.72,.58],10,0,3);
    }
    return geo;
  }

  function playerModel(p,clock,cameraYaw){
    const geo=new Geometry(), phase=clock*(p.running?14:10);
    const turn=p.moving?p.facing:cameraYaw;
    const at=(x,y,z)=>[p.x+Math.cos(turn)*x-Math.sin(turn)*z,p.y+y,p.z+Math.sin(turn)*x+Math.cos(turn)*z];
    const rocking=p.grounded&&p.moving?Math.sin(phase):0;
    const bob=Math.abs(rocking)*.16;
    const navy=[.12,.24,.28], canvas=[.97,.75,.42], red=[.88,.35,.20];
    geo.box(p.x,p.y+1.42+bob,p.z,1.10,1.42,.72,red,-turn);
    geo.box(p.x,p.y+2.8+bob,p.z,.62,.60,.66,[.80,.61,.42],-turn);
    geo.pillar(p.x,p.y+3.34+bob,p.z,.56,.24,.42,canvas,8);
    const backpack=at(0,1.66+bob,.51);
    geo.box(...backpack,.79,.98,.46,navy,-turn);
    for(const sign of [-1,1]){
      const sway=rocking*sign;
      geo.beam(at(sign*.30,1.53+bob,0),at(sign*.36,p.glide?.30:.22,-sway*.57+(p.glide?.28:0)),.33,navy);
      geo.beam(at(sign*.57,2.61+bob,0),at(sign*(p.glide?1.03:.71),p.glide?3.18:1.54,sway*.39),.25,canvas);
    }
    if(p.glide){
      const center=at(0,5.9,-.65), tail=at(0,5.68,2.60);
      for(const sign of [-1,1]){
        const wing=at(sign*5.7,5.23,1.85),edge=at(sign*3.4,5.55,-.26);
        geo.triangle(center,edge,tail,sign===1?canvas:red);
        geo.triangle(edge,wing,tail,sign===1?red:canvas);
        geo.beam(tail,wing,.11,navy);geo.beam(at(sign*1.02,3.12,0),edge,.065,canvas);
      }
    }else{
      geo.triangle(at(.29,2.65,.43),at(-.31,2.54,.43),at(.03,2.08,1.33+rocking*.17),canvas);
    }
    return geo;
  }

  function movingDetails(p,state){
    const geo=playerModel(p,state.clock,state.yaw);
    for(let i=0;i<sites.length;i++){
      const site=sites[i],{x,y,z}=site;
      if(site.type==='prism'&&!state.found.has(site.id)){
        const tint=[site.color.slice(1,3),site.color.slice(3,5),site.color.slice(5)].map(s=>parseInt(s,16)/255);
        const level=y+(site.id==='ruins'?10.2:5.8)+Math.sin(state.clock*2+i)*.52;
        geo.jewel(x,level,z,1.45,2.4,tint,state.clock*.73+i);
      }
      if(site.type==='beacon'){
        const tint=state.lit?[1,.90,.58]:[.49,.40,.27];
        geo.jewel(x,y+36.2,z,state.lit?3.12:1.7,3.4,tint,state.clock);
      }
    }
    // Sea terns fly in small flocks and bank independently.
    for(let i=0;i<13;i++){
      const a=state.clock*.105+i*.28,x=-160+Math.cos(a)*242,z=-12+Math.sin(a)*247;
      const y=height(x,z)+40+17*hash(i,93);
      const spread=3.6, flap=Math.sin(state.clock*6+i)*1.33;
      const body=[x,y,z], tail=[x-Math.sin(a)*1.6,y-.12,z+Math.cos(a)*1.6];
      for(const s of [-1,1]) geo.triangle(body,tail,[x+Math.cos(a)*spread*s,y+flap,z+Math.sin(a)*spread*s],[.89,.86,.75]);
    }
    return geo;
  }

  function create(canvas) {
    const gl=canvas.getContext('webgl',{antialias:true,alpha:false,powerPreference:'high-performance'});
    if(!gl) throw Error('WebGL is unavailable. Enable graphics acceleration and reopen Glasswake.');
    function shader(type,source){
      const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      return s;
    }
    function pipeline(v,f,attrs){
      const pr=gl.createProgram(), vs=shader(gl.VERTEX_SHADER,v),fs=shader(gl.FRAGMENT_SHADER,f);
      gl.attachShader(pr,vs);gl.attachShader(pr,fs);gl.linkProgram(pr);
      if(!gl.getProgramParameter(pr,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pr));
      gl.deleteShader(vs);gl.deleteShader(fs);
      const uniforms={};for(const name of ['Eye','Forward','Right','Up','Sun','Haze','Size','Light','Clock','Lens','Beacon']) uniforms[name]=gl.getUniformLocation(pr,'u'+name);
      return {pr,uniforms,attrs:attrs.map(name=>gl.getAttribLocation(pr,name))};
    }
    const sky=pipeline(skyVertex,skyFragment,['aQuad']);
    const mesh=pipeline(meshVertex,meshFragment,['aPosition','aColor','aMaterial']);
    function upload(data,step,usage=gl.STATIC_DRAW,buffer=gl.createBuffer()){
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),usage);
      return {buffer,count:data.length/step};
    }
    const skyQuad=upload([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1],2);
    const landData=upload(terrain().data,7), detailData=upload(islandDetails().data,7);
    const seaGeo=new Geometry(),o=4000;
    seaGeo.quad([-o,SEA,-o],[o,SEA,-o],[o,SEA,o],[-o,SEA,o],[.1,.4,.48],1);
    const seaData=upload(seaGeo.data,7), dynamic=gl.createBuffer();
    let eye=null, camera=null;
    function drawScene(state){
      const {p,yaw,pitch,clock,day}=state;
      const w=canvas.width,h=canvas.height;
      const wanted=[p.x-Math.sin(yaw)*25,p.y+15,p.z+Math.cos(yaw)*25];
      wanted[1]=Math.max(wanted[1],height(wanted[0],wanted[2])+5);
      eye=eye?eye.map((v,i)=>mix(v,wanted[i],state.dt>0?1-Math.exp(-state.dt*10):1)):wanted;
      const forward=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];
      const right=[Math.cos(yaw),0,Math.sin(yaw)],up=cross(right,forward);
      const solar=(day-.25)*TAU;
      const light=smooth(-.21,.35,Math.sin(solar));
      const sun=norm([-.68*Math.cos(solar),Math.sin(solar)*.89,-.69]);
      const dawn=1-smooth(.09,.72,Math.abs(sun[1]));
      const haze=[mix(.64,.91,dawn),mix(.77,.67,dawn),mix(.73,.51,dawn)];
      const lens=1.54;
      camera={eye,forward,right,up,lens,w,h};
      gl.viewport(0,0,w,h);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      function bind(pipe){
        gl.useProgram(pipe.pr);
        const u=pipe.uniforms;
        gl.uniform3fv(u.Eye,eye);gl.uniform3fv(u.Forward,forward);gl.uniform3fv(u.Right,right);gl.uniform3fv(u.Up,up);
        gl.uniform3fv(u.Sun,sun);gl.uniform3fv(u.Haze,haze);gl.uniform2f(u.Size,w,h);
        gl.uniform1f(u.Light,light);gl.uniform1f(u.Clock,clock);gl.uniform1f(u.Lens,lens);gl.uniform1f(u.Beacon,state.lit?1:0);
      }
      gl.disable(gl.DEPTH_TEST);bind(sky);gl.bindBuffer(gl.ARRAY_BUFFER,skyQuad.buffer);
      const a=sky.attrs[0];gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
      gl.drawArrays(gl.TRIANGLES,0,skyQuad.count);gl.disableVertexAttribArray(a);
      gl.enable(gl.DEPTH_TEST);bind(mesh);
      for(const attr of mesh.attrs) gl.enableVertexAttribArray(attr);
      function meshDraw({buffer,count}){
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        const [pos,color,mat]=mesh.attrs;
        gl.vertexAttribPointer(pos,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(color,3,gl.FLOAT,false,28,12);
        gl.vertexAttribPointer(mat,1,gl.FLOAT,false,28,24);gl.drawArrays(gl.TRIANGLES,0,count);
      }
      meshDraw(landData);meshDraw(detailData);
      meshDraw(upload(movingDetails(p,state).data,7,gl.DYNAMIC_DRAW,dynamic));
      meshDraw(seaData);
      for(const attr of mesh.attrs) gl.disableVertexAttribArray(attr);
    }
    function project(x,y,z){
      if(!camera)return null;
      const {eye,forward,right,up,lens,w,h}=camera,d=sub([x,y,z],eye);
      const dist=dot(d,forward);
      if(dist<1)return null;
      return {x:w/2+dot(d,right)*lens*h/(2*dist),y:h/2-dot(d,up)*lens*h/(2*dist),dist};
    }
    return {drawScene,project,resetCamera(){eye=null;}};
  }
  return {create};
})();
