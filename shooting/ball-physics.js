(function(root){
  'use strict';
  var board={min:[-.90,2.90,-5.535],max:[.90,3.95,-5.455],bounce:.68,friction:.18};
  var neck={min:[-.045,3.025,-5.465],max:[.045,3.075,-5.275],bounce:.50,friction:.20};
  function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
  function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
  function sweepBox(p,d,r,box){
    var enter=0,leave=1,normal=[0,0,0],inside=true,best=Infinity,insideNormal=[0,0,0];
    for(var i=0;i<3;i++){
      var lo=box.min[i]-r,hi=box.max[i]+r;
      if(p[i]<lo||p[i]>hi)inside=false;
      var lowGap=Math.abs(p[i]-lo),highGap=Math.abs(hi-p[i]);
      if(lowGap<best){best=lowGap;insideNormal=[0,0,0];insideNormal[i]=-1;}
      if(highGap<best){best=highGap;insideNormal=[0,0,0];insideNormal[i]=1;}
      if(Math.abs(d[i])<1e-12){if(p[i]<lo||p[i]>hi)return null;continue;}
      var a=(lo-p[i])/d[i],b=(hi-p[i])/d[i],sign=-1;
      if(a>b){var temp=a;a=b;b=temp;sign=1;}
      if(a>enter){enter=a;normal=[0,0,0];normal[i]=sign;}
      leave=Math.min(leave,b);if(enter>leave)return null;
    }
    if(inside){if(dot(d,insideNormal)>=0)return null;return {t:0,n:insideNormal};}
    if(enter<0||enter>1||dot(d,normal)>=0)return null;
    return {t:enter,n:normal};
  }
  function ringInfo(p,hoop,r){
    var x=p[0]-hoop.x,z=p[2]-hoop.z,h=Math.sqrt(x*x+z*z),ux=h?x/h:1,uz=h?z/h:0;
    var dx=x-ux*hoop.radius,dy=p[1]-hoop.y,dz=z-uz*hoop.radius,len=Math.sqrt(dx*dx+dy*dy+dz*dz);
    return {gap:len-r-.012,n:len>1e-10?[dx/len,dy/len,dz/len]:[0,1,0]};
  }
  function sweepRing(p,d,r,hoop){
    var length=Math.sqrt(dot(d,d)),t=0;if(length<1e-10)return null;
    for(var k=0;k<28&&t<=1;k++){
      var q=[p[0]+d[0]*t,p[1]+d[1]*t,p[2]+d[2]*t],info=ringInfo(q,hoop,r);
      if(info.gap<.00002){if(dot(d,info.n)<-.000001)return {t:t,n:info.n};return null;}
      t+=Math.max(info.gap/length,.000001);
    }
    return null;
  }
  function bounce(ball,n,restitution,friction){
    var v=[ball.vx,ball.vy,ball.vz],vn=dot(v,n);if(vn>=0)return 0;
    var impulse=-(1+restitution)*vn,w=ball.omega||[0,0,0],arm=n.map(function(x){return -ball.radius*x;}),spin=cross(w,arm);
    var slip=v.map(function(x,i){return x-vn*n[i]+spin[i];}),sl=Math.sqrt(dot(slip,slip)),jt=Math.min(friction*impulse,sl/2.5),t=sl>1e-10?slip.map(function(x){return -x/sl*jt;}):[0,0,0];
    for(var i=0;i<3;i++)v[i]+=impulse*n[i]+t[i];
    var torque=cross(arm,t),inertia=2/3*ball.radius*ball.radius;
    ball.omega=w.map(function(x,i){return x+torque[i]/inertia;});ball.vx=v[0];ball.vy=v[1];ball.vz=v[2];return -vn;
  }
  function step(ball,dt,hoop){
    var events=[],previous=[ball.x,ball.y,ball.z],remaining=dt;
    ball.vy-=9.8*dt;
    for(var iteration=0;iteration<6&&remaining>1e-7;iteration++){
      var p=[ball.x,ball.y,ball.z],d=[ball.vx*remaining,ball.vy*remaining,ball.vz*remaining],hit=null;
      [[board,'board'],[neck,'neck']].forEach(function(pair){var h=sweepBox(p,d,ball.radius,pair[0]);if(h&&(!hit||h.t<hit.t)){hit={t:h.t,n:h.n,type:pair[1],bounce:pair[0].bounce,friction:pair[0].friction};}});
      var rim=sweepRing(p,d,ball.radius,hoop);if(rim&&(!hit||rim.t<hit.t))hit={t:rim.t,n:rim.n,type:'rim',bounce:.55,friction:.13};
      if(d[1]<0){var ground=(ball.radius-p[1])/d[1];if(ground>=0&&ground<=1&&(!hit||ground<hit.t))hit={t:ground,n:[0,1,0],type:'ground',bounce:.60,friction:.24};}
      var f=hit?hit.t:1;ball.x+=d[0]*f;ball.y+=d[1]*f;ball.z+=d[2]*f;
      if(!hit)break;
      ball.x+=hit.n[0]*.0001;ball.y+=hit.n[1]*.0001;ball.z+=hit.n[2]*.0001;
      var speed=bounce(ball,hit.n,hit.bounce,hit.friction);
      if(speed>.06)events.push({type:hit.type,speed:speed,normal:hit.n});
      remaining*=Math.max(0,1-f);
    }
    ball.omega=(ball.omega||[0,0,0]).map(function(x){return x*Math.exp(-.04*dt);});
    var scored=false;
    if(previous[1]>hoop.y&&ball.y<=hoop.y&&ball.vy<0){
      var t=(previous[1]-hoop.y)/(previous[1]-ball.y),x=previous[0]+(ball.x-previous[0])*t-hoop.x,z=previous[2]+(ball.z-previous[2])*t-hoop.z;
      scored=x*x+z*z<Math.pow(hoop.radius-.012-ball.radius,2);
    }
    return {events:events,scored:scored};
  }
  var api={step:step,bounce:bounce,sweepBox:sweepBox,ringInfo:ringInfo,board:board,neck:neck};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BallPhysics=api;
}(typeof window!=='undefined'?window:this));
