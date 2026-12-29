'use strict';
(function(){
  const $=id=>document.getElementById(id);
  const {levels,types,clamp,aim,position,shot,guide,groundRange,pullLength}=Siege;
  const hud=$('hud'), scene=$('scene'), ctx=hud.getContext('2d');
  const mix=(a,b,u)=>a+(b-a)*u;
  function smooth(t){t=clamp(t);return t*t*(3-2*t)}
  let world,W,H,S,index=0,targets=[],left,mode='ready',start,drag,prev,hit,elapsed=0,clock=0;
  let frame,last=0,lost=false,muted=false,stretch=0,slow=0,dpr=1.4;
  let scouted=false,tension;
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
  // A sustained wooden creak rises and trembles under load. Stop it on release or cancel.
  function strain(p){
    if(!audioCtx||muted||p<.08){
      if(tension){
        const t=audioCtx.currentTime;
        tension.g.gain.setTargetAtTime(.0001,t,.008);
        tension.o.stop(t+.05);tension=null;
      }
      return;
    }
    if(!tension){
      const o=audioCtx.createOscillator(),g=audioCtx.createGain();
      o.type='triangle';g.gain.value=0;o.connect(g);g.connect(audioCtx.destination);o.start();
      tension={o,g};
    }
    const t=audioCtx.currentTime;
    tension.o.frequency.setTargetAtTime(69+116*p*p+5*p*Math.sin(clock*34),t,.03);
    tension.g.gain.setTargetAtTime(p*p*(.065+.026*Math.sin(clock*17)),t,.025);
  }
  function whoosh(duration){
    if(!audioCtx||muted)return;
    const ac=audioCtx,now=ac.currentTime;
    if(!wind){
      wind=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);
      const samples=wind.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    }
    const source=ac.createBufferSource(), filter=ac.createBiquadFilter(),gain=ac.createGain();
    filter.type='bandpass';filter.Q.value=.64;
    filter.frequency.setValueAtTime(1300,now);filter.frequency.exponentialRampToValueAtTime(245,now+1.12*duration/2);
    filter.frequency.exponentialRampToValueAtTime(670,now+1.91*duration/2);
    gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.24,now+.13*duration/2);
    gain.gain.linearRampToValueAtTime(.06,now+1.1*duration/2);gain.gain.linearRampToValueAtTime(.18,now+1.91*duration/2);gain.gain.linearRampToValueAtTime(0,now+2*duration/2);
    source.buffer=wind;source.playbackRate.value=2/duration;source.connect(filter);filter.connect(gain);gain.connect(ac.destination);source.start();
  }
  function silence(){strain(0);effects.forEach(el=>el.pause());if(audioCtx)audioCtx.suspend().catch(()=>{})}
  function message(s,d=1.8){flash=s;flashUntil=clock+d}
  function status(){
    $('name').textContent='0'+(index+1)+'  '+levels[index].name;
    $('count').textContent='余弹 '+left+'   ·   据点 '+targets.filter(t=>t.down).length+' / '+targets.length;
    const row=$('goals');
    row.textContent='';
    for(const t of targets){
      const tag=document.createElement('span'),type=types[t.spec[3]];
      tag.style.color=t.down?'#d5e4df':type.color;
      tag.textContent=(t.down?'✓ ':'◆ ')+type.name;
      if(t.down)tag.className='done';
      row.appendChild(tag);
    }
  }
  function load(i){
    index=i;left=levels[i].shots;
    scouted=false;targets=levels[i].sites.map(spec=>({spec,down:false,fall:0}));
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
    menu('选择关卡','拉弓越墙，摧毁全部守备建筑',items);
  };
  $('sound').onclick=()=>{muted=!muted;$('sound').textContent=muted?'音效关':'音效开';if(muted)silence();else{unlock();resonance(480,680,.18,.13)}};
  function result(){
    const won=targets.every(t=>t.down),used=levels[index].shots-left;
    const items=[['再攻一次',()=>load(index)]];
    if(won)items.unshift([index===2?'重走三关':'下一关  ·  '+levels[index+1].name,()=>load((index+1)%3)]);
    items.push(['选关',()=>{mode='ready';$('levels').click()}]);
    menu(won?(index===2?'攻克长风关':'破城成功'):'惜败',levels[index].name+'  ·  '+used+' 发  ·  '+(won?'全部目标已摧毁':'还剩 '+targets.filter(t=>!t.down).length+' 座'),items);
  }
  function cancel(){start=drag=null;strain(0);$('pull').pause()}
  function down(x,y,id){
    if(start||mode!=='ready'||lost)return;
    unlock();
    start={x,y,id,tick:0,last:0};drag=aim(0,0,W,H);flashUntil=0;
  }
  function move(x,y,id){
    if(!start||start.id!==id)return;
    drag=aim(x-start.x,y-start.y,S,H);
    const p=drag.power,el=$('pull');
    if(p>.045&&Math.abs(p-start.last)>.012){
      if(el.paused||el.ended)play(el,.61+p*1.1);
      el.playbackRate=.61+p*1.1;
      if('preservesPitch' in el)el.preservesPitch=false;
      start.last=p;start.moved=clock;
    }
    const tick=Math.floor(p*10);
    if(tick>start.tick){
      resonance(140+p*250,100+p*260,.135,.08+p*.08,'triangle');
      if(tick===7||tick===10)platform('vibrateShort',{type:'light'},9500);
    }
    start.tick=tick;
  }
  function up(id){
    if(!start||start.id!==id)return;
    if(drag.power<.09){cancel();message('按住往下拉，再松手');return}
    prev=drag;hit=shot(prev,targets,index);left--;status();cancel();
    mode='fly';elapsed=0;stretch=prev.power;
    play($('release'),.85+prev.power*.29);
    resonance(260+140*prev.power,45,.42,.37,'triangle');
    resonance(126,42,.32,.23);whoosh(flightTime());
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
  function flightTime(){return hit.z<28?.42+hit.z*.043:2.84+hit.z*.009}
  function impact(){
    mode='impact';elapsed=0;
    const ok=hit.id>=0;
    if(ok){hit.hint=types[targets[hit.id].spec[3]].name+' 已摧毁';targets[hit.id].down=true;status();play($('collapse'));platform('vibrateShort',{type:'heavy'},9500)}
    resonance(ok?126:90,36,.44,.36,'triangle');
    particles=[];
    for(let i=0;i<(ok?42:14);i++){
      const a=Math.random()*6.28,s=2+Math.random()*6;
      particles.push([Math.cos(a)*s,2+Math.random()*7,Math.sin(a)*s,.12+Math.random()*.43]);
    }
    if(!ok){
      const distance=t=>Math.hypot(t.spec[0]-hit.point[0],t.spec[1]-hit.z);
      const spec=targets.filter(t=>!t.down).sort((a,b)=>distance(a)-distance(b))[0].spec;
      const g=guide(spec),dx=g.slope-prev.slope,dp=g.power-prev.power;
      hit.hint=hit.wall?'撞上城墙 · 再拉长些':hit.z<28?'没到城墙 · 试着拉到绿区':
        types[spec[3]].name+' · '+(Math.abs(dx)*spec[1]>spec[2]?(dx>0?'往左拉':'往右拉'):dp>0?'再加点力':'收一点力');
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
    const atRest=camera(0,2.8,-5,.045,1+stretch*.1);
    if(mode==='ready'||mode==='menu')return [atRest];
    elapsed+=dt;
    const short=hit.z<28;
    const duration=flightTime();
    const t=mode==='fly'?clamp(elapsed/duration):1;
    if(t===1&&mode==='fly')impact();
    // Slow at the crest. Lift high enough to see the district, then match the descent.
    const u=t+.054*Math.sin(2*Math.PI*t);
    const ball=position(prev,hit.z*u);
    const rise=smooth(t/.32),wide=short?0:smooth((t-.04)/.34)*(1-smooth((t-.58)/.4));
    const dist=mix(5,short?12:16,rise);
    const cx=ball[0]*.94*(1-wide),cz=mix(ball[2]-dist,2,wide);
    const cy=mix(ball[1]+mix(.8,short?6:15,rise),54,wide);
    const pitch=mix(Math.atan2(ball[1]-cy,dist)+mix(.204,.105,rise),-.81,wide);
    const zoom=mix(mix(1,.67,rise),.535,wide);
    let cam=camera(cx,cy,cz,pitch,zoom);
    if(mode==='impact'){
      if(hit.id>=0)targets[hit.id].fall=.96*smooth(elapsed/.86);
      const shake=Math.sin(elapsed*65)*(hit.id>=0?.32:.11)*clamp(1-elapsed*2);
      cam=camera(cx+shake,cy+smooth(elapsed)*1.5,cz,pitch-.12*smooth(elapsed),zoom);
      if(elapsed>(short?.88:1.62)){mode='return';elapsed=0}
    }
    if(mode==='return'){
      cam=atRest;
      if(elapsed>.36){
        $('levels').disabled=false;
        if(targets.every(t=>t.down)||left===0)result();
        else{mode='ready';message(hit.hint,2.35)}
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
    const snap=mode==='fly'?Math.sin(elapsed*49)*Math.exp(-elapsed*14)*prev.power:0;
    const load=p*p,wobble=load*(Math.sin(clock*43)+.6*Math.sin(clock*67))*2.2;
    const y=H*.559+S*(.046*load-.068*snap),center=W*.5;
    const tilt=dx*.69*p+.052*load+.006*wobble-.032*snap;
    const X=center-dx*S*.93+wobble,Y=H*(.602+.288*p)-S*.34*snap;
    const span=S*(.247-.057*load+.023*snap);
    const pivot=y+.39*S;
    const forkX=center+Math.sin(tilt)*.39*S,forkY=pivot-Math.cos(tilt)*.39*S;
    if(mode==='ready'){
      const q=drag||prev||{slope:0,power:.75};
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
    ctx.save();ctx.translate(center,pivot);ctx.rotate(tilt);ctx.translate(0,-.39*S);ctx.scale(S,S);
    // Layered wood grain, copper collars and braided bindings on the fork.
    for(let s of [-1,1]){
      const x=s*span/S;
      const pts=[[0,1.45],[0,.365],[s*.12,.27],[x*.93,.113],[x,0]];
      for(let a of [[.09,'#3e2117',0],[.076,'#89421f',0],[.052,'#bd7032',-.009],[.013,'#f3ae5b',-.024],[.006,'#72331c',.012]])
        line(pts.map(v=>[v[0]+a[2],v[1]]),a[1],a[0]);
      for(let i=0;i<7;i++){
        const b=x*(1-i*.006),h=i*.012-.012;
        line([[b-.043,h],[b+.043,h+.007]],'#42261c',.016);
        line([[b-.043,h-.003],[b+.043,h+.004]],i===6||i===0?'#ffcb61':'#bc8b4d',.008);
      }
    }
    for(let i=0;i<24;i++)line([[-.05,.393+i*.019],[.05,.423+i*.019]],i%2?'#753321':'#492016',.021);
    ctx.restore();
    for(let s of [-1,1]){
      const pts=[[forkX+s*span*Math.cos(tilt),forkY+.02*S+s*span*Math.sin(tilt)],[X+s*S*.056,Y]];
      line(pts,'#39190e',S*(.032-.011*p));line(pts,p>.82?'#ff5522':'#d34421',S*(.022-.009*p));
      line(pts.map(v=>[v[0],v[1]-2]),'#ff9f46',S*.005);
    }
    if(mode!=='fly'||elapsed<.08)rock(X,Y,S*(.065+.014*p));
    line([[X-S*.077,Y],[X-S*.043,Y+S*.048],[X+S*.041,Y+S*.048],[X+S*.077,Y]],'#482318',S*.03);
    line([[X-S*.07,Y],[X-S*.038,Y+S*.039],[X+S*.04,Y+S*.039],[X+S*.07,Y]],'#a95327',S*.012);
    if(mode==='fly')return;
    const gx=W*.926,gy=H*.55,len=H*pullLength;
    const bar=(a,b,c,w)=>line([[gx,gy+len*a],[gx,gy+len*b]],c,w);
    bar(0,1,'#251916dd',12);bar(.69,1,'#517b65',7);
    if(p>.01)bar(0,p,p>.9?'#ff6437':p>.68?'#ffbf3b':'#c6b599',7);
    for(let f of [.25,.5,.69,1])line([[gx-7,gy+len*f],[gx+7,gy+len*f]],'#ffefc6',1.6);
    if(prev)line([[gx-13,gy+len*prev.power],[gx+10,gy+len*prev.power]],'#95eaff',3);
    // Reveal range marks only after seeing the city, except for the first practice shot.
    let aligned;
    for(let i=0;i<targets.length;i++){
      const t=targets[i];if(t.down||(!scouted&&(index||i)))continue;
      const a=guide(t.spec),ty=gy+len*a.power,type=types[t.spec[3]];
      const side=a.slope>.02?1:-1;
      line([[gx+side*15,ty],[gx+side*4,ty]],'#2f1913',7);
      line([[gx+side*15,ty],[gx+side*4,ty]],type.color,4);
      if(drag&&Math.abs(drag.slope-a.slope)*t.spec[1]<t.spec[2]&&Math.abs(drag.power-a.power)<.03){
        circle(gx+side*15,ty,5,type.color);
        aligned=type;
      }
    }
    if(drag){
      const inRange=groundRange(p)>28&&!shot(drag,[],index).wall;
      const state=p<.09?'松手取消':!inRange?'继续下拉':aligned?aligned.name:p>.985?'满弓':'可越墙';
      label(state+'  ·  '+Math.round(p*100)+'%',H*.448,aligned?aligned.color:inRange?'#ffdf89':'#fff6e7');
    }else{
      const hint=scouted?'反向瞄准 · 拉到目标同色刻度':index?'从石球往下拉到绿区':'向下拉到红色刻度 · 先攻军火库';
      label(clock<flashUntil?flash:hint,H*.915);
    }
    if(!prev&&!drag){
      const py=Y+S*.096+(Math.sin(clock*4)+1)*6;
      line([[center-9,py],[center,py+8],[center+9,py]],'#ffe4a1',4);
    }
  }
  function markers(cam){
    const occupied=[];
    const size=Math.max(12,Math.min(16,Math.round(W*.036)));
    ctx.font='bold '+size+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    for(const t of targets){
      if(t.down)continue;
      const spec=t.spec,type=types[spec[3]];
      const pt=project(cam,[spec[0],type.height+1.6,spec[1]]);
      if(pt[0]<4||pt[0]>W-4||pt[1]<H*.2||pt[1]>H*.91||pt[2]>W*.09)continue;
      const half=ctx.measureText(type.name).width/2+9;
      const x=clamp(pt[0],half+5,W-half-5);
      let y=pt[1]-23;
      while(occupied.some(a=>Math.abs(a[0]-x)<a[2]+half+4&&Math.abs(a[1]-y)<29))y-=30;
      if(y<H*.21)continue;
      occupied.push([x,y,half]);
      line([[x,y+10],[pt[0],pt[1]]],'#341816',4);
      line([[x,y+10],[pt[0],pt[1]]],type.color,2);
      line([[x-half+10,y],[x+half-10,y]],type.color,25);
      line([[x-half+10,y],[x+half-10,y]],'#231d1b',22);
      ctx.fillStyle=type.color;ctx.fillText(type.name,x,y);
      circle(pt[0],pt[1],3,type.color);
    }
  }
  function flight(cam,ball){
    if((mode==='fly'||mode==='impact')&&hit.z>=28&&cam.p[1]>13&&ball[2]>11){
      scouted=true;
      markers(cam);
    }
    if(mode==='fly'&&elapsed>.08){
      const p=project(cam,ball);
      const radius=clamp(.42*p[2],W*.024,W*.068);
      for(let j=9;j>0;j--){
        const q=project(cam,position(prev,Math.max(0,ball[2]-j*.46)));
        ctx.globalAlpha=(10-j)*.053;
        circle(q[0],q[1],radius*(1-j*.075),'#ffde94');
      }
      ctx.globalAlpha=1;
      circle(p[0],p[1],radius+1.6,'#ffd97b');rock(p[0],p[1],radius);
      for(let i=0;i<16;i++){
        const angle=i*2.4,d=(clock*1.8+i*.123)%1;
        const x=Math.cos(angle)*W,y=Math.sin(angle)*H;
        line([[W/2+x*(.35+d*.3),H/2+y*(.35+d*.3)],[W/2+x*(.41+d*.3),H/2+y*(.41+d*.3)]],'#fff9dc75',1.5);
      }
    }
    if(mode==='impact'){
      const u=elapsed,point=hit.point;
      const origin=project(cam,point);
      const fire=hit.id>=0&&targets[hit.id].spec[3]==='armory';
      ctx.globalAlpha=clamp(1-u*3.1)*.85;
      circle(origin[0],origin[1],(u+.04)*W*.87,'#ffcf68');
      if(fire){
        ctx.globalAlpha=clamp(1-u)*.86;
        for(let k=0;k<11;k++){
          const radius=W*(.052+.032*Math.cos(k))*Math.sin(Math.PI*clamp(u*1.1));
          circle(origin[0]+Math.cos(7*k)*W*u*.28,origin[1]-u*W*(.08+k*.025),radius,k%2?'#ff6b13':'#ffbf38');
        }
      }
      for(let i=0;i<particles.length;i++){
        const a=particles[i],p=project(cam,[point[0]+a[0]*u,Math.max(.2,point[1]+a[1]*u-10*u*u),point[2]+a[2]*u]);
        const r=Math.min(45,p[2]*a[3]);
        ctx.globalAlpha=clamp(1-u*.85);
        if(i%3===0){ctx.globalAlpha*=.53;circle(p[0],p[1],r*(1+5*u),'#ead5ae')}
        else{ctx.save();ctx.translate(p[0],p[1]);ctx.rotate(i+u*10);ctx.fillStyle=['#ffc54c','#623520','#ae6334','#4f392c'][i%4];ctx.fillRect(-r,-r*.4,r*2,r*.8);ctx.restore()}
      }
      ctx.globalAlpha=1;
      if(u>.19)label(hit.hint,H*.78,hit.id<0?'#ffda83':types[targets[hit.id].spec[3]].color);
    }
  }
  function tick(now){
    if(lost||document.hidden)return;
    const delta=last?(now-last)/1000:0;last=now;
    if(delta>.044&&++slow>22&&dpr>1&&!start){dpr=1;resize()}
    const dt=Math.min(delta,.085);clock+=dt;
    if(start && clock-start.moved>.14)$('pull').pause();
    stretch=mix(stretch,drag?drag.power:0,1-Math.exp(-dt*(drag?24:35)));
    if(drag)strain(drag.power);
    const pair=view(dt),cam=pair[0];
    const won=targets.every(t=>t.down);
    world.render(cam,targets,won&&(mode==='return'||mode==='menu')?mode==='menu'?1:smooth(elapsed/.45):0,clock);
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
    if(drag&&stretch>.58){
      const v=ctx.createRadialGradient(W/2,H*.48,W*.33,W/2,H*.48,H*.56);
      v.addColorStop(0,'rgba(51,10,2,0)');v.addColorStop(1,'rgba(66,9,1,'+((stretch-.58)*(1.34+.21*Math.sin(clock*15)))+')');
      ctx.fillStyle=v;ctx.fillRect(0,0,W,H);
    }
    if(mode==='ready')sling(cam);
    if(mode==='fly'&&elapsed<.22){
      ctx.globalAlpha=1-smooth((elapsed-.09)/.13);
      sling(cam);
      ctx.globalAlpha=1;
    }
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
