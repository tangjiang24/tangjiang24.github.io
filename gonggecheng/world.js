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
      p.x+=fall*p.y*.32; p.y*=1.-fall;
      vec3 v=p+shift-eye;
      float z=v.z*lens.z+v.y*lens.w;
      gl_Position=vec4(v.x*lens.x,(v.y*lens.z-v.z*lens.w)*lens.y, z*1.001-0.21,z);
      float ao=.78+.22*smoothstep(0.,2.,p.y);
      float sun=1.+.075*sin(p.x*.8+p.z*.68)+.12*step(5.,p.y);
      rgb=mix(tint*(p.y<.13?1.:ao)*sun,vec3(.80,.872,.906),smoothstep(24.,124.,z)*.86);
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
  let data=[], seed=1, level, floor, boards, gate;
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
    block(0,-1,22,200,1,165,level===0?0x969349:0xb79b73);
    for(let j=0;j<3;j++)for(let i=-11;i<=11;i++){
      const h=15+rand()*19;
      cone(i*10,0,120-j*18,11+rand()*9,h-j*6,[0x768eaa,0x536f88,0x355c64][j],6);
    }
    for(let i=0;i<75;i++)tree((rand()-.5)*85,62+rand()*7,4+rand()*10);
    // Road and adjoining verge, with wheel ruts and scattered small stones.
    block(0,0,11,7,.035,26,level===1?0xbeb4a1:0xca9f6c);
    if(level===1) {
      for(let s of [-1,1]){
        block(s*9,.032,15,11,.035,12,0x4d979d);
        for(let j=0;j<6;j++){
          block(s*3.35,0,9+j*2.3,.42,1.28,.44,0x9b9183);
          block(s*3.35,1.28,9+j*2.3,.56,.16,.56,0xccc5af);
          block(s*3.35,1.44,9+j*2.3,.39,.2,.39,0xcbc1a8,.19,.19);
        }
        block(s*3.35,.74,14.7,.26,.24,11.8,0xccc1aa);
        
      }
    }
    for(let s of [-1,1]){
      block(s*1.95,.036,11,.19,.015,26,0xb68b5e);
      for(let i=0;i<24;i++) tree(s*(6+rand()*15),rand()*24,3+rand()*10);
      for(let i=0;i<80;i++){
        const x=s*(3.4+rand()*4),z=rand()*23;
        if(level===1 && z>8)continue;
        cone(x,0,z,.08+rand()*.4,.17+rand()*.68,rand()>.5?0x646d34:0xb79c70,4);
      }
    }
    for(let i=0;i<220;i++){
      block((rand()-.5)*7,.045,rand()*23,rand()*.29,.016,rand()*.23,rand()<.5?0xb68d61:0xe2b681);
    }
    // Hide the courtyard until the camera clears the front wall.
    for(let s of [-1,1]){
      block(s*14,0,41,1,7,36,0x8b8373);
      for(let j=0;j<5;j++)house(s*10.5,29+j*5.7,3+rand(),2+rand()*2);
      for(let j=0;j<4;j++)tree(s*8,30+j*7,3+rand()*3);
    }
    block(0,0,59,29,7,1,0x89837c);
    for(let i=-9;i<=9;i++)block(i*1.5,7,59,.85,.8,1,0x998f81);
    for(let s of [-1,1])turret(s*11,58,9,4);
    block(0,0,41,27,.04,34,0xc29869);
    for(let z of [33,41,49])block(0,.042,z,27,.014,.85,0xe0be8e);
    for(let i=-1;i<=1;i++)block(i*5,.04,41,2,.012,34,0xd9b081);
    for(let i=0;i<85;i++){
      const x=(rand()-.5)*16,z=26+rand()*28;
      block(x,.058,z,rand()*.5,.012,rand()*.29,0xae835e);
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
  function tower(t){
    const w=t.spec[2]*1.55;
    block(.58,.065,.46,w+1,.012,w+1,0x866247);
    block(0,0,0,w,.53,w,0x807569);
    for(let s of [-1,1])for(let u of [-1,1]){
      block(s*w*.41,.52,u*w*.41,.35,3.75,.35,wood);
      block(s*w*.41,.58,u*w*.41,.2,2.4,.21,beam,.2,.21,-s*w*.82);
    }
    block(0,3.1,0,w+.3,.36,w+.3,dark);
    block(0,3.45,0,w,.55,w,0xb53720);
    roof(0,4.32,0,w+.64,w+.64,false);
    flag(-.49,5.05,0,1.85,0xeb301c,true);
    block(0,2,-w*.5,1.17,1.5,.12,0xe72e15);
    block(0,2.48,-w*.59,.46,.48,.16,0xffdd9b);
  }
  function build(i,targets){
    for(let m of meshes)gl.deleteBuffer(m[0]);
    meshes.length=0;level=i;seed=400+i;
    background();front();floor=save();door();gate=save();
    boards=targets.map(t=>{tower(t);return save()});
  }
  function draw(m,x=0,y=0,z=0,f=0){
    gl.bindBuffer(gl.ARRAY_BUFFER,m[0]);
    gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);
    gl.vertexAttribPointer(tint,3,gl.FLOAT,false,24,12);
    gl.uniform3f(shift,x,y,z);gl.uniform1f(fall,f);gl.drawArrays(gl.TRIANGLES,0,m[1]);
  }
  function render(cam,targets,open){
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(eye,cam.p);
    gl.uniform4f(lens,cam.f*2/cam.w,cam.f*2/cam.h,cam.c,cam.s);
    draw(floor);draw(gate,0,open*5.3);
    targets.forEach((t,i)=>draw(boards[i],t.spec[0],0,t.spec[1],t.fall));
  }
  return {build,render};
}
