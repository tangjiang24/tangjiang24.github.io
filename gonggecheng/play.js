'use strict';
(function(){
  const $=id=>document.getElementById(id);
  const {levels,clamp,aim,position,shot}=Siege;
  const hud=$('hud'), scene=$('scene'), ctx=hud.getContext('2d');
  const mix=(a,b,u)=>a+(b-a)*u;
  function smooth(t){t=clamp(t);return t*t*(3-2*t)}
  let world,W,H,S,index=0,targets=[],left,mode='ready',start,drag,prev,hit,elapsed=0,clock=0;
  let frame,last=0,lost=false,muted=false,stretch=0,slow=0,dpr=1.4;
  let audioCtx,wind,particles=[],flash='',flashUntil=0;
  const effects=['pull','release','collapse'].map($);
  const api=window.xhs && window.xhs.miniTool;
  const env=window.xhs && window.xhs.launchOptions && window.xhs.launchOptions.miniToolEnv;
  const version=Math.floor(Number(env && env.buildVersion)/1000)||0;
  function platform(method,params,min){
    if(version<min||!api||typeof api[method]!=='function')return;
    try{api[method](Object.assign({success:function(){},fail:function(){}},params))}catch(e){}
  }
  function resize(){
    W=hud.clientWidth;H=hud.clientHeight;
    if(!W||!H)return;
    S=Math.min(W, H*.58);
    const ratio=Math.min(window.devicePixelRatio||1,dpr,Math.sqrt(1600000/(W*H)));
    for(let el of [hud,scene]){el.width=Math.round(W*ratio);el.height=Math.round(H*ratio)}
    ctx.setTransform(hud.width/W,0,0,hud.height/H,0,0);
    if(start)cancel();
    platform('getWindowInfo',{success:function(info){
      const buttons=info.menuButtons||{},rect=buttons.capsule||buttons.back;
      if(rect && rect.bottom>0)$('bar').style.top=(rect.bottom+8)+'px';
    }},9490);
  }
  // Prime media on the first gesture. A short oscillator adds a live spring resonance.
  function unlock(){
    if(muted)return;
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(Audio&&!audioCtx)audioCtx=new Audio();
      if(audioCtx && audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});
    }catch(e){}
    for(let el of effects)if(!el.started&&!el.used){
      el.muted=true;
      const p=el.play();
      if(p)p.then(()=>{if(!el.used)el.pause();el.muted=false;el.started=true}).catch(()=>{el.muted=false});
    }
  }
  function play(el,rate=1){
    if(muted)return;
    el.used=true;el.muted=false;
    try{el.currentTime=0;el.playbackRate=rate;const p=el.play();if(p)p.catch(()=>{})}catch(e){}
  }
  function resonance(f,end,duration,volume,wave='sine'){
    if(!audioCtx||muted)return;
    const t=audioCtx.currentTime,o=audioCtx.createOscillator(),g=audioCtx.createGain();
    o.type=wave;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+duration);
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(volume,t+.012);
    g.gain.exponentialRampToValueAtTime(.0001,t+duration);
    o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(t+duration+.02);
  }
  function whoosh(){
    if(!audioCtx||muted)return;
    const ac=audioCtx,now=ac.currentTime;
    if(!wind){
      wind=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);
      const samples=wind.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    }
    const source=ac.createBufferSource(), filter=ac.createBiquadFilter(),gain=ac.createGain();
    filter.type='bandpass';filter.Q.value=.64;
    filter.frequency.setValueAtTime(1300,now);filter.frequency.exponentialRampToValueAtTime(245,now+1.12);
    filter.frequency.exponentialRampToValueAtTime(670,now+1.91);
    gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.24,now+.13);
    gain.gain.linearRampToValueAtTime(.06,now+1.1);gain.gain.linearRampToValueAtTime(.18,now+1.91);gain.gain.linearRampToValueAtTime(0,now+2);
    source.buffer=wind;source.connect(filter);filter.connect(gain);gain.connect(ac.destination);source.start();
  }
  function silence(){effects.forEach(el=>el.pause());if(audioCtx)audioCtx.suspend().catch(()=>{})}
  function message(s,d=1.8){flash=s;flashUntil=clock+d}
  function status(){
    $('name').textContent='0'+(index+1)+'  '+levels[index].name;
    $('count').textContent='余弹 '+left+'   ·   据点 '+targets.filter(t=>t.down).length+' / '+targets.length;
  }
  function load(i){
    index=i;left=levels[i].shots;
    targets=levels[i].towers.map(spec=>({spec,down:false,fall:0}));
    world.build(i,targets);
    start=drag=prev=hit=null;particles=[];elapsed=stretch=0;flashUntil=0;
    mode='ready';$('menu').hidden=true;$('bar').hidden=false;$('boot').hidden=true;status();
  }
  function menu(title,sub,items){
    cancel();mode='menu';$('bar').hidden=true;
    const box=$('menu');box.textContent='';
    for(let pair of [['small','攻 个 城'],['h2',title],['p',sub]]){
      const el=document.createElement(pair[0]);el.textContent=pair[1];box.appendChild(el);
    }
    for(let pair of items){
      const b=document.createElement('button');b.textContent=pair[0];b.onclick=pair[1];box.appendChild(b);
    }
    box.hidden=false;
  }
  $('levels').onclick=()=>{
    if(mode!=='ready')return;
    const items=levels.map((l,i)=>['0'+(i+1)+'　'+l.name,()=>load(i)]);
    items.push(['继续本关',()=>{mode='ready';$('menu').hidden=true;$('bar').hidden=false}]);
    menu('选择关卡','拉弓越墙，击倒红旗塔',items);
  };
  $('sound').onclick=()=>{muted=!muted;$('sound').textContent=muted?'音效关':'音效开';if(muted)silence();else{unlock();resonance(480,680,.18,.13)}};
  function result(){
    const won=targets.every(t=>t.down),used=levels[index].shots-left;
    const items=[['再攻一次',()=>load(index)]];
    if(won)items.unshift([index===2?'重走三关':'下一关  ·  '+levels[index+1].name,()=>load((index+1)%3)]);
    items.push(['选关',()=>{mode='ready';$('levels').click()}]);
    menu(won?(index===2?'攻克长风关':'破城成功'):'惜败',levels[index].name+'  ·  '+used+' 发  ·  '+(won?'守备旗已落':'还剩 '+targets.filter(t=>!t.down).length+' 座'),items);
  }
  function cancel(){start=drag=null;$('pull').pause()}
  function down(x,y,id){
    if(start||mode!=='ready'||lost)return;
    unlock();
    start={x,y,id,tick:0,last:0};drag=aim(0,0,W,H);flashUntil=0;
  }
  function move(x,y,id){
    if(!start||start.id!==id)return;
    const height=Math.min(H,Math.max(H*.18,(H-start.y-9)/.217));
    drag=aim(x-start.x,y-start.y,S,height);
    const p=drag.power,el=$('pull');
    if(p>.045&&Math.abs(p-start.last)>.012){
      if(el.paused||el.ended)play(el,.74+p*.76);
      el.playbackRate=.74+p*.76;
      if('preservesPitch' in el)el.preservesPitch=false;
      start.last=p;start.moved=clock;
    }
    const tick=Math.floor(p*6);
    if(tick>start.tick){
      resonance(140+p*250,100+p*260,.135,.08+p*.08,'triangle');
      if(tick===6)platform('vibrateShort',{type:'light'},9500);
    }
    start.tick=tick;
  }
  function up(id){
    if(!start||start.id!==id)return;
    if(drag.power<.09){cancel();message('按住往下拉，再松手');return}
    prev=drag;hit=shot(prev,targets);left--;status();cancel();
    mode='fly';elapsed=0;stretch=prev.power;
    play($('release'),.85+prev.power*.29);
    resonance(260+140*prev.power,45,.42,.37,'triangle');
    resonance(126,42,.32,.23);whoosh();
    platform('vibrateShort',{type:'medium'},9500);
    $('levels').disabled=true;
  }
  if(window.PointerEvent){
    hud.onpointerdown=e=>{if(e.isPrimary){hud.setPointerCapture(e.pointerId);down(e.clientX,e.clientY,e.pointerId)}};
    hud.onpointermove=e=>move(e.clientX,e.clientY,e.pointerId);
    hud.onpointerup=e=>up(e.pointerId);
    hud.onlostpointercapture=hud.onpointercancel=e=>{if(start&&start.id===e.pointerId)cancel()};
  }else{
    hud.ontouchstart=e=>{const t=e.changedTouches[0];down(t.clientX,t.clientY,t.identifier)};
    hud.ontouchmove=e=>{const t=e.changedTouches[0];move(t.clientX,t.clientY,t.identifier)};
    hud.ontouchend=e=>up(e.changedTouches[0].identifier);hud.ontouchcancel=cancel;
    hud.onmousedown=e=>down(e.clientX,e.clientY,0);
    window.onmousemove=e=>move(e.clientX,e.clientY,0);window.onmouseup=()=>up(0);
  }
  function impact(){
    mode='impact';elapsed=0;
    const ok=hit.id>=0;
    if(ok){targets[hit.id].down=true;status();play($('collapse'));platform('vibrateShort',{type:'heavy'},9500)}
    resonance(ok?126:90,36,.44,.36,'triangle');
    particles=[];
    for(let i=0;i<(ok?42:14);i++){
      const a=Math.random()*6.28,s=2+Math.random()*6;
      particles.push([Math.cos(a)*s,2+Math.random()*7,Math.sin(a)*s,.12+Math.random()*.43]);
    }
    if(!ok){
      const t=targets.filter(t=>!t.down).sort((a,b)=>Math.abs(a.spec[0]-hit.point[0])-Math.abs(b.spec[0]-hit.point[0]))[0].spec;
      const dx=t[0]-hit.point[0],dz=t[1]+4-hit.z;
      hit.hint=[Math.abs(dx)>t[2]?(dx>0?'往右瞄':'往左瞄'):'',Math.abs(dz)>2?(dz>0?'再拉远些':'收一点力'):''].filter(Boolean).join(' · ')||'再微调一点';
    }
  }
  function camera(x,y,z,pitch,zoom){
    return {p:[x,y,z],w:W,h:H,f:Math.min(H*.91,W*1.72)*zoom,c:Math.cos(pitch),s:Math.sin(pitch)};
  }
  function project(cam,p){
    const x=p[0]-cam.p[0],y=p[1]-cam.p[1],z=p[2]-cam.p[2];
    const k=cam.f/Math.max(.01,z*cam.c+y*cam.s);
    return [W*.5+x*k,H*.5-(y*cam.c-z*cam.s)*k,k];
  }
  function view(dt){
    const atRest=camera(0,2.8,-5,.045,1+stretch*.066);
    if(mode==='ready'||mode==='menu')return [atRest];
    elapsed+=dt;
    let z=hit.z;
    if(mode==='fly'){
      z=elapsed<.94?elapsed*24/.94:24+(hit.z-24)*(elapsed-.94)/1.24;
      if(z>=hit.z){z=hit.z;impact()}
    }
    const ball=position(prev,z);
    const rise=smooth(z/8),over=smooth((z-14)/15);
    const dist=mix(5,11-3.6*smooth((39-z)/5),over);
    const cx=ball[0]*.8,cy=mix(2.8,ball[1]+mix(-1.55,11.8,over),rise);
    const cz=z-dist;
    const pitch=Math.atan2(ball[1]-cy,dist)+.08;
    let cam=camera(cx,cy,cz,pitch,mix(1,.73,over));
    if(mode==='impact'){
      if(hit.id>=0)targets[hit.id].fall=.95*smooth(elapsed/.68);
      const shake=Math.sin(elapsed*65)*.18*Math.max(0,1-elapsed*2);
      cam=camera(cx+shake,cy+smooth(elapsed)*1.5,cz,pitch-.15*smooth(elapsed),.78);
      if(elapsed>1.36){mode='return';elapsed=0}
    }
    if(mode==='return'){
      cam=atRest;
      if(elapsed>(targets.every(t=>t.down)?1.05:.53)){
        $('levels').disabled=false;
        if(targets.every(t=>t.down)||left===0)result();
        else{mode='ready';message(hit.id>=0?'拿下！再攻下一座':hit.hint,2.6)}
      }
    }
    return [cam,ball];
  }
  function circle(x,y,r,c){
    ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  function line(points,c,w){
    ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
    ctx.stroke();
  }
  function rock(x,y,r){
    const g=ctx.createRadialGradient(x-r*.35,y-r*.48,1,x,y,r);
    g.addColorStop(0,'#c0b6a1');g.addColorStop(.33,'#807e75');g.addColorStop(.8,'#484542');g.addColorStop(1,'#252228');
    circle(x,y,r,g);
    for(let i=0;i<22;i++)circle(x+Math.cos(i*8)*r*.76,y+Math.sin(i*12)*r*.51,r*(.018+.017*(i%3)),i%2?'#100c132f':'#fff4cf24');
  }
  function label(s,y,tone='#fff4d5'){
    ctx.font='bold '+Math.round(Math.max(14,S*.04))+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    const w=ctx.measureText(s).width+12;
    line([[W/2-w/2,y],[W/2+w/2,y]],'rgba(24,25,26,.78)',36);
    ctx.fillStyle=tone;ctx.fillText(s,W/2,y);
  }
  function sling(cam){
    const p=stretch,dx=drag?drag.slope:mode==='fly'?prev.slope:0;
    const snap=mode==='fly'?Math.sin(elapsed*67)*Math.exp(-elapsed*23):0;
    const wobble=p>.82?Math.sin(clock*53)*1.7*p:0;
    const y=H*.67,center=W*.5;
    const X=center-dx*S*1.02+wobble,Y=y+S*(.09+.38*p-.36*snap);
    const span=S*(.245-.031*p+.03*snap);
    if(mode==='ready'){
      const q=drag||prev||{slope:0,power:.43};
      const m=project(cam,[q.slope*24,7.6,24]);
      const sy=Math.max(H*.24,m[1]-(index===2?.104:.055)*H);
      if(prev){
        const a=project(cam,[prev.slope*24,6.5,24]);
        line([[a[0]-6,a[1]],[a[0]+6,a[1]]],'#ffefb8',3);
      }
      ctx.setLineDash([2,9]);
      line([[center,y-10],[m[0],sy+15]],'#fff3bcaa',2.4);ctx.setLineDash([]);
      ctx.shadowColor='#301900';ctx.shadowBlur=5;
      line([[m[0]-9,sy-4],[m[0],sy+5],[m[0]+9,sy-4]],'#ffdb73',4);ctx.shadowBlur=0;
    }
    ctx.save();ctx.translate(center,y);ctx.scale(S,S);
    // Layered wood grain, copper collars and braided bindings on the fork.
    for(let s of [-1,1]){
      const x=s*span/S;
      const pts=[[0,.84],[0,.365],[s*.12,.27],[x*.93,.113],[x,0]];
      for(let a of [[.09,'#3e2117',0],[.076,'#89421f',0],[.052,'#bd7032',-.009],[.013,'#f3ae5b',-.024],[.006,'#72331c',.012]])
        line(pts.map(v=>[v[0]+a[2],v[1]]),a[1],a[0]);
      for(let i=0;i<7;i++){
        const b=x*(1-i*.006),h=i*.012-.012;
        line([[b-.043,h],[b+.043,h+.007]],'#42261c',.016);
        line([[b-.043,h-.003],[b+.043,h+.004]],i===6||i===0?'#ffcb61':'#bc8b4d',.008);
      }
    }
    for(let i=0;i<13;i++)line([[-.05,.393+i*.019],[.05,.423+i*.019]],i%2?'#753321':'#492016',.021);
    ctx.restore();
    for(let s of [-1,1]){
      const pts=[[center+s*span,y+.02*S],[X+s*S*.056,Y]];
      line(pts,'#39190e',S*(.032-.011*p));line(pts,'#d34421',S*(.022-.009*p));
      line(pts.map(v=>[v[0],v[1]-2]),'#ff9f46',S*.005);
    }
    if(mode!=='fly')rock(X,Y,S*(.065+.014*p));
    line([[X-S*.077,Y],[X-S*.043,Y+S*.048],[X+S*.041,Y+S*.048],[X+S*.077,Y]],'#482318',S*.03);
    line([[X-S*.07,Y],[X-S*.038,Y+S*.039],[X+S*.04,Y+S*.039],[X+S*.07,Y]],'#a95327',S*.012);
    if(mode==='fly')return;
    const gx=W*.91,gy=H*.635,len=H*.215;
    line([[gx,gy],[gx,gy+len]],'#30241dd9',10);
    if(p>.01)line([[gx,gy],[gx,gy+len*p]],p>.85?'#ff713f':'#ffc755',6);
    for(let f of [.23,.5,.78])line([[gx-7,gy+len*f],[gx+7,gy+len*f]],'#ffefc6',2);
    if(prev)line([[gx-11,gy+len*prev.power],[gx+11,gy+len*prev.power]],'#90eaff',3);
    if(!index){line([[gx-9,gy+len*.39],[gx+9,gy+len*.39]],'#ffbf2f',5);circle(gx,gy+len*.39,4,'#ffe68a')}
    if(drag)label(drag.power<.09?'松手取消':(p>.98?'满弓  ·  ':'力度  ')+Math.round(drag.power*100)+'%',H*.56,'#ffdf89');
    else label(clock<flashUntil?flash:prev?'参考上一发刻度，调整方向和力度':levels[index].hint,H*.888);
    if(!prev&&!drag){
      const py=Y+S*.096+(Math.sin(clock*4)+1)*6;
      line([[center-9,py],[center,py+8],[center+9,py]],'#ffe4a1',4);
    }
  }
  function flight(cam,ball){
    if(mode==='fly'&&elapsed>.08){
      const p=project(cam,ball);
      rock(p[0],p[1],clamp(.38*p[2],8,W*.077));
      for(let i=0;i<16;i++){
        const angle=i*2.4,d=(clock*1.8+i*.123)%1;
        const x=Math.cos(angle)*W,y=Math.sin(angle)*H;
        line([[W/2+x*(.35+d*.3),H/2+y*(.35+d*.3)],[W/2+x*(.41+d*.3),H/2+y*(.41+d*.3)]],'#fff9dc75',1.5);
      }
    }
    if((mode==='impact'||mode==='fly')&&ball[2]>24){
      for(const t of targets)if(!t.down){
        const p=project(cam,[t.spec[0],8.6,t.spec[1]]);
        const x=clamp(p[0],20,W-20),y=clamp(p[1],H*.18,H*.83);
        line([[x-8,y],[x,y+8],[x+8,y]],'#812410',7);line([[x-8,y],[x,y+8],[x+8,y]],'#ffdb69',3);
      }
    }
    if(mode==='impact'){
      const u=elapsed,point=hit.point;
      const origin=project(cam,point);
      ctx.globalAlpha=clamp(1-u*3.1)*.85;
      circle(origin[0],origin[1],(u+.04)*W*.87,'#ffcf68');
      for(let i=0;i<particles.length;i++){
        const a=particles[i],p=project(cam,[point[0]+a[0]*u,Math.max(.2,point[1]+a[1]*u-10*u*u),point[2]+a[2]*u]);
        const r=Math.min(45,p[2]*a[3]);
        ctx.globalAlpha=clamp(1-u*.85);
        if(i%3===0){ctx.globalAlpha*=.53;circle(p[0],p[1],r*(1+5*u),'#ead5ae')}
        else{ctx.save();ctx.translate(p[0],p[1]);ctx.rotate(i+u*10);ctx.fillStyle=['#ffc54c','#623520','#ae6334','#4f392c'][i%4];ctx.fillRect(-r,-r*.4,r*2,r*.8);ctx.restore()}
      }
      ctx.globalAlpha=1;
      if(u>.35)label(hit.id<0?hit.hint:'攻下据点！',H*.78,'#ffda83');
    }
  }
  function tick(now){
    if(lost||document.hidden)return;
    const delta=last?(now-last)/1000:0;last=now;
    if(delta>.044&&++slow>22&&dpr>1&&!start){dpr=1;resize()}
    const dt=Math.min(delta,.085);clock+=dt;
    if(start && clock-start.moved>.14)$('pull').pause();
    stretch=mix(stretch,drag?drag.power:0,1-Math.exp(-dt*(drag?24:35)));
    const pair=view(dt),cam=pair[0];
    const won=targets.every(t=>t.down);
    world.render(cam,targets,won&&(mode==='return'||mode==='menu')?mode==='menu'?1:smooth(elapsed/.45):0);
    ctx.clearRect(0,0,W,H);ctx.lineCap=ctx.lineJoin='round';
    const gradient=ctx.createLinearGradient(0,H*.57,0,H);
    gradient.addColorStop(0,'#100e0600');gradient.addColorStop(1,'#160e06b0');ctx.fillStyle=gradient;ctx.fillRect(0,H*.57,W,H*.43);
    if(mode==='ready'){
      for(let i=0;i<5;i++){
        const x=(clock*11+i*21)%(W+140)-62,y=H*(.25+.014*Math.sin(i*13+clock*.9));
        const flap=3*Math.cos(clock*5+i);
        line([[x-5,y+flap],[x,y],[x+5,y+flap]],'#314460',1.4);
      }
    }
    if(mode==='ready'||(mode==='fly'&&elapsed<.12))sling(cam);
    if(pair[1])flight(cam,pair[1]);
    if(mode==='return'){ctx.globalAlpha=clamp(1-elapsed*4);ctx.fillStyle='#dbb585';ctx.fillRect(0,0,W,H);ctx.globalAlpha=1}
    frame=requestAnimationFrame(tick);
  }
  function suspend(){cancelAnimationFrame(frame);cancel();silence();last=0}
  function failure(){lost=true;suspend();$('bar').hidden=true;$('menu').hidden=true;$('boot').hidden=false;$('loading').textContent='画面暂不可用，请重试';$('retry').hidden=false}
  $('retry').onclick=()=>location.reload();
  document.addEventListener('visibilitychange',()=>{suspend();if(!document.hidden&&!lost)frame=requestAnimationFrame(tick)});
  window.addEventListener('resize',resize);
  scene.addEventListener('webglcontextlost',e=>{e.preventDefault();failure()});
  scene.addEventListener('webglcontextrestored',()=>{
    try{world=createWorld(scene);world.build(index,targets);lost=false;$('boot').hidden=true;$('menu').hidden=mode!=='menu';$('bar').hidden=mode==='menu';frame=requestAnimationFrame(tick)}catch(e){failure()}
  });
  try{resize();world=createWorld(scene);load(0);frame=requestAnimationFrame(tick)}catch(e){failure();console.error(e)}
})();
