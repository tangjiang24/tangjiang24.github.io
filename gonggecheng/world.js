'use strict';
// Coordinates in metres: +z into the fortress, +y up. Each mesh uses a single draw.
function createWorld(canvas) {
  const gl=canvas.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:false});
  if(!gl) throw new Error('WebGL');
  const program=gl.createProgram();
  function shader(type,src){
    const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);gl.deleteShader(s);
  }
  shader(gl.VERTEX_SHADER,`
    attribute vec3 pos, tint;
    uniform vec3 eye,shift;
    uniform vec4 lens;
    uniform float fall;
    varying vec3 rgb;
    void main(){
      vec3 p=pos;
      // Tilt and break upper storeys outward before settling into rubble.
      p.x+=fall*p.y*(.28+.18*sign(p.x));
      p.z+=fall*p.y*.17*sign(p.z);
      p.y*=1.-fall;
      vec3 v=p+shift-eye;
      float z=v.z*lens.z+v.y*lens.w;
      gl_Position=vec4(v.x*lens.x,(v.y*lens.z-v.z*lens.w)*lens.y, z*1.001-0.21,z);
      float ao=.78+.22*smoothstep(0.,2.,p.y);
      float sun=1.+.075*sin(p.x*.8+p.z*.68)+.12*step(5.,p.y);
      rgb=mix(tint*(p.y<.13?1.:ao)*sun,vec3(.80,.872,.906),smoothstep(42.,146.,z)*.79);
    }`);
  shader(gl.FRAGMENT_SHADER,`
    precision mediump float; varying vec3 rgb;
    void main(){gl_FragColor=vec4(rgb,1.);}`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('shader link');
  gl.useProgram(program);
  const loc=n=>gl.getUniformLocation(program,n), eye=loc('eye'),lens=loc('lens'),shift=loc('shift'),fall=loc('fall');
  const pos=gl.getAttribLocation(program,'pos'), tint=gl.getAttribLocation(program,'tint');
  gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(tint);gl.enable(gl.DEPTH_TEST);
  const meshes=[];
  let data=[], seed=1, level, floor, boards, gate, patrol, city, rubble;
  function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
  function save(){
    const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    const m=[b,data.length/6];meshes.push(m);data=[];return m;
  }
  function tri(a,b,c,color,s=1){
    const r=(color>>16)*s/255,g=((color>>8)&255)*s/255,v=(color&255)*s/255;
    for(const p of [a,b,c])data.push(p[0],p[1],p[2],r,g,v);
  }
  function face(a,b,c,d,color,s){
    tri(a,b,c,color,s);tri(c,d,a,color,s);
  }
  function ring(x,y,z,w,d){
    return [[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2]];
  }
  function block(x,y,z,w,h,d,col,tw=w,td=d,dx=0,dz=0,shade=1){
    const a=ring(x,y,z,w,d),b=ring(x+dx,y+h,z+dz,tw,td);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      face(a[i],a[j],b[j],b[i],col,[.88,.65,.75,1.03][i]*shade);
    }
    face(b[0],b[1],b[2],b[3],col,1.16*shade);
    face(a[0],a[1],a[2],a[3],col,.5*shade);
  }
  function cone(x,y,z,r,h,col,n=7){
    for(let i=0;i<n;i++){
      const p=j=>[x+r*Math.sin(6.2832*j/n),y,z+r*Math.cos(6.2832*j/n)];
      tri(p(i),p(i+1),[x,y+h,z],col,.87+.16*Math.sin(i*6.28/n));
    }
  }
  const wood=0x925029, dark=0x4a2c21,beam=0xb06738,gold=0xe6ac4c,slate=0x3c4b55;
  function roof(x,y,z,w,d,straw){
    const c=straw?0xb78948:slate;
    block(x,y-.18,z,w,.25,d,dark);
    block(x,y,z,w,.15,d,c);
    block(x,y+.15,z,w,.32*w,d,c,w*.66,.18);
    block(x,y+.15+w*.32,z,.78*w,.18,.27,straw?0x896132:0x526575);
    for(let i=-6;i<=6;i++){
      block(x+i*w/14,y+.01,z-d/2,.075,.13,.15,straw?0xe7b75f:0x71818a);
      block(x+i*w/14,y+.15,z-d/2,.047,.32*w,.05,straw?0xc3944e:0x53636b,.047,.05,-i*w/43,d/2-.08);
    }
    if(!straw)for(let s of [-1,1]){
      block(x+s*(w*.5-.25),y+.12,z,.55,.35,d,slate,.13,d,s*.25);
    }
  }
  function tree(x,z,h){
    block(x,0,z,h*.075,h*.6,h*.075,dark);
    const c=level===1?0xcd832c:0x386049;
    for(let i=0;i<3;i++)cone(x,h*(.22+i*.18),z,h*(.29-.046*i),h*.48,c+i*0x080903);
  }
  function flag(x,y,z,size,col,mark){
    block(x,y,z,.10,size*1.68,.1,dark);
    cone(x,y+size*1.68,z,.115,.27,gold);
    const a=y+1.58*size;
    const p=(u,v)=>[x+u*size,a-(v+u*.09)*size,z+.14*Math.sin(u*6)];
    face(p(0,0),p(.67,0),p(.67,.74),p(0,.74),col,1.05);
    face(p(.67,0),p(.92,0),p(.92,.74),p(.67,.74),col,.88);
    for(let j of [0,.74])tri(p(.92,j),p(1.35,j-.08),p(.92,.37),col);
    if(mark){
      const q=(u,v)=>[x+u*size,a-(v+u*.09)*size,z-.18];
      face(q(.42,.1),q(.63,.37),q(.42,.64),q(.21,.37),0xffefc6);
    }
  }
  function house(x,z,w,h){
    block(x,0,z,w,h,3,level===0?0xbb844e:0xedd5ae);
    for(let i=-1;i<=1;i++){
      block(x+i*w*.32,h*.36,z-1.51,w*.18,h*.42,.09,dark);
      block(x+i*w*.32,h*.36,z-1.59,.1,h*.42,.09,wood);
    }
    roof(x,h,z,w+.8,4,!level);
  }
  function turret(x,z,h,w){
    block(x,0,z,w,h-.9,w,level?0x91887c:wood,w*.87,w*.87);
    block(x,h-.93,z,w,.28,w,dark);
    for(let s of [-1,1])for(let t of [-1,1])
      block(x+s*w*.35,h-.8,z+t*w*.35,.19,1.25,.19,beam);
    roof(x,h+.45,z,w+.66,w+.66,!level);
  }
  function background(){
    block(0,-1,22,330,1,255,level===0?0x969349:0xb79b73);
    for(let j=0;j<3;j++)for(let i=-11;i<=11;i++){
      const h=15+rand()*19;
      cone(i*10,0,153-j*17,11+rand()*9,h-j*6,[0x768eaa,0x536f88,0x355c64][j],6);
    }
    for(let i=0;i<75;i++)tree((rand()-.5)*85,95+rand()*11,4+rand()*10);
    // Road and adjoining verge, with wheel ruts and scattered small stones.
    block(0,0,1,7,.035,46,level===1?0xbeb4a1:0xca9f6c);
    if(level===1) {
      for(let s of [-1,1]){
        block(s*16,.032,15,25,.035,12,0x4d979d);
        for(let j=0;j<27;j++)block(s*(4+rand()*11),.07,10+rand()*10,.4+rand(),.01,.09,0x8fc9bf);
        for(let j=0;j<6;j++){
          block(s*3.35,0,9+j*2.3,.42,1.28,.44,0x9b9183);
          block(s*3.35,1.28,9+j*2.3,.56,.16,.56,0xccc5af);
          block(s*3.35,1.44,9+j*2.3,.39,.2,.39,0xcbc1a8,.19,.19);
        }
        block(s*3.35,.74,14.7,.26,.24,11.8,0xccc1aa);
        
      }
    }
    for(let s of [-1,1]){
      block(s*1.95,.036,1,.19,.015,46,0xb68b5e);
      for(let i=0;i<24;i++){
        const z=rand()*24,bank=level===1&&z>8&&z<22;
        tree(s*(bank?30+rand()*6:6+rand()*15),z,3+rand()*10);
      }
      for(let i=0;i<80;i++){
        const x=s*(3.4+rand()*4),z=rand()*23;
        if(level===1 && z>8)continue;
        cone(x,0,z,.08+rand()*.4,.17+rand()*.68,rand()>.5?0x646d34:0xb79c70,4);
      }
    }
    // Continue the valley past the ramparts for the high shot.
    for(let s of [-1,1]){
      for(let j=0;j<42;j++){
        const x=s*(31+rand()*19),z=18+rand()*78;
        tree(x,z,4+rand()*8);
      }
      for(let j=0;j<16;j++)tree(s*(6+rand()*20),-1-rand()*20,3+rand()*9);
      for(let z of [27,47,67,87])cone(s*(52+rand()*8),0,z,20,13+rand()*15,0x567260);
    }
    for(let i=0;i<220;i++){
      block((rand()-.5)*7,.045,rand()*23,rand()*.29,.016,rand()*.23,rand()<.5?0xb68d61:0xe2b681);
    }
  }
  function shadow(x,z,w,d){
    const a=ring(x+.54,.091,z+.72,w,d);
    face(a[0],a[1],a[2],a[3],level===1?0x998775:0x9c7955);
  }
  // A patrol shares a moving mesh, with separate guards stationed at the gate.
  function guard(x,y,z){
    const armor=level===2?0x303952:0x38495d,red=0xb9271d;
    for(let s of [-1,1])block(x+s*.16,y,z,.22,.59,.32,0x372c33);
    block(x,y+.48,z,.76,.73,.49,armor,.56,.49);
    block(x,y+.77,z,.73,.12,.51,red);
    block(x,y+1.14,z,.46,.5,.45,0xefaf72);
    block(x,y+1.39,z-.24,.36,.07,.04,0x2c1e21);
    block(x,y+1.53,z,.69,.13,.62,0x262733);
    cone(x,y+1.66,z,.36,.33,armor);
    cone(x,y+1.94,z,.13,.35,red);
    block(x-.32,y+.46,z-.26,.49,.86,.15,red);
    block(x-.32,y+.7,z-.36,.22,.29,.08,gold);
    block(x+.43,y+.06,z,.075,2.42,.075,wood);
    cone(x+.43,y+2.48,z,.14,.49,0xd1e6f1,4);
    block(x+.43,y+2.22,z,.1,.23,.11,red,.37,.1,.19);
  }
  function market(x,z){
    shadow(x,z,4,2.4);
    for(let s of [-1,1])block(x+s*1.65,.09,z,.16,2.4,.16,wood);
    block(x,.1,z,3.6,1,1.24,beam);
    for(let j=-2;j<=2;j++){
      block(x+j*.8,2.1,z-1.2,.8,.68,.13,j%2?0xfadeac:0xb14124,.8,.13,0,2.3);
      cone(x+j*.7,1.1,z,.36,.48,j%2?0xf1a52e:0x87a249);
    }
  }
  function courtyard(targets){
    const stone=level===0?0x93633e:level===1?0xb7a78b:0x828185;
    block(0,0,57,54,.04,66,level===1?0xc2ab89:0xc99d6b);
    for(let z of [30,38,49,61,78,85])block(0,.042,z,53,.021,2,0xe4c292);
    for(let x of [-16,0,16])block(x,.065,56,x?2.3:4,.012,63,0xe7c493);
    for(let i=0;i<220;i++){
      block((rand()-.5)*51,.078,26+rand()*61,rand()*.65,.01,rand()*.38,0xb08b60);
    }
    for(let s of [-1,1]){
      block(s*27,0,57,1.8,7,66,stone);
      block(s*20,0,24,13,6.4,1.6,stone);
      for(let j=0;j<32;j++)block(s*27,7,25+j*2,1.8,.88,1.16,stone);
      for(let j=0;j<6;j++)block(s*(15+j*2),6.4,24,1.2,.9,1.6,stone);
      for(let z of [25,56,89]){
        turret(s*26,z,9,4);
        flag(s*25,10,z,1.8,0xb62818,true);
      }
      for(let j=0;j<9;j++){
        const x=s*(20+rand()*1.7),z=32+j*6.35,w=4.3+rand()*1.5;
        shadow(x,z,w+1,4.7);house(x,z,w,2.6+rand()*2.1);
        tree(s*(18+rand()*3),z+3,3+rand()*3);
      }
      for(let z of [32,45,59,72,84])guard(s*26.8,7,z);
      for(let x of [6,13,20]){house(x*s,84,5,4);tree((x-3)*s,82,5)}
      for(let z of [34,52,67,80])flag(s*15,0,z,2.2,0xac3826,true);
    }
    block(0,0,90,55,7,1.8,stone);
    for(let i=-13;i<=13;i++)block(i*2,7,90,1.2,.95,1.8,stone);
    turret(0,88,10,6);flag(-1.4,11,88,2.4,0xb41f26,true);
    // Leave streets around every objective, varying the inner districts by layout.
    for(let x of [-12,-5,5,12])for(let z of [34,42,51,59,68,76]){
      if(targets.some(t=>Math.abs(x-t.spec[0])<7 && Math.abs(z-t.spec[1])<7))continue;
      if(z===34 || rand()<.22)market(x,z);
      else if(rand()<.37){
        block(x,.08,z,5,.02,4,0x8c9e4f);
        tree(x-1,z,4);tree(x+1,z+1,3);
        for(let k=0;k<3;k++)block(x+k-1,.1,z-2,.92,.89,.88,wood);
      }else{shadow(x,z,5,4.5);house(x,z,4.1,2.5+rand())}
    }
    // Drill ground and supply wagons along the gate road.
    for(let s of [-1,1]){
      for(let i=0;i<4;i++)guard(s*(3+i*1.7),.09,28.5);
      for(let z of [40,56,71]){
        const x=s*23.8;
        block(x,.35,z,1.6,.35,3,wood);
        for(let k=0;k<3;k++)block(x,.7,z-1+k,1.2,.83,.89,k%2?gold:beam);
        for(let side of [-1,1])block(x+side*.89,.1,z,.17,1.14,1.14,dark);
      }
    }
  }
  function front(){
    const H=level===0?6:level===1?6.6:7.4;
    for(let s of [-1,1]){
      const c=level===1?0xe7d6b4:0x8e8b84;
      if(level===2) {
        for(let j=0;j<3;j++){
          const x=s*(3.45+j*2.85);
          block(x,4.72,22.81,.71,2.68,.1,0x982921);
          block(x,4.81,22.73,.71,.1,.05,gold);
          block(x,7.4,22.76,.98,.12,.15,0x513522);
        }
      }
      if(!level){
        for(let j=0;j<27;j++){
          const x=s*(2.4+j*.46),h=5.3+rand()*.75;
          const color=[0x986337,0x85512f,0xa97545,0x976333][j%4];
          block(x,0,24,.47,h,.8,color);
          cone(x,h,24,.34,.76,0xd4a161,5);
          block(x-.16,.2,23.58,.04,h-.45,.06,0xb98554);
        }
        for(let y of [1.4,4.4])block(8.1*s,y,23.48,11.9,.25,.21,dark);
      }else{
        block(8*s,0,24,12,H,1.8,c);
        for(let j=0;j<(level===1?3:10);j++)for(let i=0;i<8;i++)
          block(s*(2.6+1.54*i+(j%2)*.52),.02+j*.73,23.08,1.52,.7,.12,level===1?0x8c867b:c,1.52,.12,0,0,.84+rand()*.18);
        block(8*s,H-.36,24,12.3,.4,2.4,level===1?slate:c);
        if(level===2)for(let j=0;j<8;j++)block(s*(2.6+j*1.53),H,24,.91,.77,1.9,c);
      }
      turret(s*5.65,24,H+.48,2.15);
      guard(s*1.86,.08,21.25);guard(s*5.6,H-.42,23.36);
      flag(s*4.25,H+.14,23,1.49,s===1?0xffbb24:0x194684,false);
      if(!level){
        for(let y of [1.45,4.45]){
          for(let i=0;i<3;i++)block(s*3.25,y-.18+i*.14,23.26,.58,.11,.18,0xd6a969);
        }
        for(let i=0;i<2;i++)block(s*2.7,1.1+i*1.8,23.3,.24,1.82,.2,0x754122,.24,.2,s*1.74);
      }
      block(s*2.15,0,23.52,.44,H,1.38,dark);
      block(s*2.15,0,23.45,.63,.75,1.5,0x75675b);
      if(level===1){
        block(s*1.78,4.33,22.65,.58,.8,.52,0xe73a19);
        block(s*1.78,4.11,22.65,.16,.25,.12,gold);
      }
    }
    block(0,5.22,24,4.7,H-5+.15,1.9,wood);
    for(let s of [-1,1]){
      block(s*2.15,4.8,22.81,.74,.25,.71,beam);
      block(s*2.15,5.04,22.81,.96,.23,.76,wood);
    }
    block(0,5.13,23,5.35,.38,.4,dark);
    if(level===2){
      block(0,H,24,4.5,1.3,1.8,0x9a4227);
      for(let i=-2;i<=2;i++)block(.82*i,H+.14,23,.53,.85,.12,dark);
    }
    if(level===2)roof(0,H-.2,24,5.7,3.32,false);
    roof(0,level===2?H+1.37:H+.12,24,5.8,3.6,!level);
  }
  function door(){
    for(let i=-5;i<5;i++)block(i*.4+.2,0,24,.395,5.22,.55,i%2?0x884322:0x79391f);
    for(let y of [.53,2.1,4.35]){
      block(0,y,23.64,4,.28,.19,0x433337);
      for(let i=-4;i<=4;i++)block(i*.46,y+.06,23.47,.12,.13,.16,gold);
    }
    for(let s of [-1,1])for(let i=0;i<3;i++)for(let j=0;j<3;j++)
      block(s*(.5+i*.55),3+j*.48,23.53,.092,.098,.18,gold);
    block(0,0,23.57,.05,5.18,.08,0x321b17);
    for(let s of [-1,1])block(s*.35,2.48,23.38,.25,.44,.3,0xd69339);
  }
  function drum(x,y,z,r,h,col,n=10){
    function point(i,a){return [x+r*Math.sin(i*2*Math.PI/n),a,z+r*Math.cos(i*2*Math.PI/n)]}
    for(let i=0;i<n;i++){
      face(point(i,y),point(i+1,y),point(i+1,y+h),point(i,y+h),col,.9+.18*Math.sin(i*6.28/n));
      tri(point(i,y+h),point(i+1,y+h),[x,y+h,z],col,1.1);
    }
  }
  function objective(t){
    const w=t.spec[2]*1.82,kind=t.spec[3],red=0xcb3722;
    shadow(0,0,w+.5,w+.5);
    block(0,.1,0,w,.38,w,0x88705b);
    if(kind==='grain'){
      for(let s of [-1,1]){
        const x=s*w*.23;
        drum(x,.48,.45,w*.22,3.86,0xe7a744);
        for(let y of [.54,2.8,4.14])drum(x,y,.45,w*.226,.17,wood);
        cone(x,4.3,.45,w*.27,2.1,0xffc552,12);
        cone(x,5.95,.45,.48,.72,0xba6a27);
      }
      for(let j=-2;j<=2;j++)for(let i=0;i<(j%2?2:1);i++)
        block(j*.95,i*.6+.49,-2,.93,.62,1,0xffdc8c,.69,.8);
    }else if(kind==='armory'){
      block(0,.48,.55,w*.88,3.03,w*.65,0xb92b1d);
      roof(0,3.48,.55,w,w*.74,false);
      block(0,3.64,.55,w,.32*w,w*.74,red,w*.67,.22);
      for(let i=-2;i<=2;i++){
        const x=i*.98;
        drum(x,.5,-w*.38,.46,1.46,red,8);
        for(let y of [.68,1.62])drum(x,y,-w*.38,.49,.16,0x372c32,8);
        cone(x,1.96,-w*.38,.18,.37,0xffab32);
      }
      for(let s of [-1,1])block(s*1.22,2.25,-w*.25,.28,1.14,.24,0xffde89,.28,.24,-s*2.44);
    }else if(kind==='camp'){
      for(let j of [-1,0,1]){
        const x=j*w*.29,z=j?-1.18:1.3,r=w*(j?.22:.32);
        drum(x,.5,z,r,1.6,0xeddaac,8);
        for(let i=0;i<8;i++){
          const p=k=>[x+r*1.21*Math.cos(k*.7854),2.05,z+r*1.21*Math.sin(k*.7854)];
          tri(p(i),p(i+1),[x,4.85-Math.abs(j),z],i%2?0x147f77:0x76c2a5);
        }
        block(x,.52,z-r,.85,1.38,.15,dark);
      }
    }else if(kind==='command'){
      for(let j=0;j<2;j++){
        const size=w-j*1.95,y=.5+j*3.18;
        block(0,y,0,size-.7,2.56,size-.7,0xb74728);
        for(let i=-1;i<=1;i++)block(i*size*.25,y, .32-size/2,.93,2.05,.16,dark);
        roof(0,y+2.52,0,size+.65,size+.65,false);
        block(0,y+2.59,0,size+.74,.13,size+.74,gold);
      }
    }else{
      turret(0,0,7,w*.73);
      for(let s of [-1,1])block(s*w*.19,2,-w*.37,.74,4,.2,0x205ea1);
    }
    const type=Siege.types[kind];
    flag(-1,type.height-.7,.1,2.05,parseInt(type.color.slice(1),16),true);
  }
  function build(i,targets){
    for(let m of meshes)gl.deleteBuffer(m[0]);
    meshes.length=0;level=i;seed=400+i;
    background();front();floor=save();door();gate=save();
    courtyard(targets);city=save();
    for(let s of [-1,1])for(let z of [35,46,58,69,78])for(let j=0;j<3;j++)guard(s*16,.09,z+j*1.57);
    patrol=save();
    boards=targets.map(t=>{objective(t);return save()});
    rubble=targets.map(t=>{
      const size=t.spec[2],accent=parseInt(Siege.types[t.spec[3]].color.slice(1),16);
      block(0,.1,0,size*1.86,.15,size*1.84,0x594637);
      for(let k=0;k<39;k++){
        const x=(rand()-.5)*size*2.25,z=(rand()-.5)*size*2;
        const h=.22+rand()*1.25*(1-Math.abs(x)/size*.7);
        block(x,.13,z,.4+rand(),h,.5+rand(),[0x52352a,0x7c6352,accent,slate,dark][k%5],.44,.42,rand()-.5);
      }
      for(let k=-1;k<=1;k++)block(k*1.37,.3,k*.7,.38,1+rand(),.42,wood,.28,.31,k*1.4,1.9);
      return save();
    });
  }
  function draw(m,x=0,y=0,z=0,f=0){
    gl.bindBuffer(gl.ARRAY_BUFFER,m[0]);
    gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);
    gl.vertexAttribPointer(tint,3,gl.FLOAT,false,24,12);
    gl.uniform3f(shift,x,y,z);gl.uniform1f(fall,f);gl.drawArrays(gl.TRIANGLES,0,m[1]);
  }
  function render(cam,targets,open,time){
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(eye,cam.p);
    gl.uniform4f(lens,cam.f*2/cam.w,cam.f*2/cam.h,cam.c,cam.s);
    draw(floor);draw(gate,0,open*5.3);
    if(cam.p[1]<5 && open===0)return;
    draw(city);
    draw(patrol,0,Math.abs(Math.sin(time*6))*.09,1.85*Math.sin(time*.72));
    targets.forEach((t,i)=>{
      const x=t.spec[0],z=t.spec[1];
      if(t.fall<.93)draw(boards[i],x,0,z,t.fall);
      if(t.fall>.4)draw(rubble[i],x,0,z);
    });
  }
  return {build,render};
}
