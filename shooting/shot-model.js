(function(root){
  'use strict';
  var config={swishWidth:.08,rimMakeWidth:.04,rimMissWidth:.07,maxHoldSeconds:1.60};
  function classify(charge,ideal,frontal){
    var e=charge-ideal,h=config.swishWidth/2,m=h+config.rimMakeWidth,b=m+config.rimMissWidth,eps=1e-9;
    if(charge>=1)return 'overcharge';
    if(Math.abs(e)<=h+eps)return 'swish';
    if(e>=-m-eps&&e<-h)return 'front-in';
    if(e>h&&e<=m+eps)return 'back-in';
    if(frontal&&e>m&&e<=.11+eps)return 'neck-out';
    if(frontal&&e>.11&&e<=.15+eps)return 'bank-in';
    if(Math.abs(e)<=b+eps)return e<0?'front-out':'back-out';
    return e<0?'short':'long';
  }
  function launch(p,hoop,charge){
    var frontal=Math.abs(p.x)<.01,kind=classify(charge,p.ideal,frontal),dx=hoop.x-p.x,dz=hoop.z-p.z,d=Math.sqrt(dx*dx+dz*dz),ux=dx/d,uz=dz/d;
    var start={x:p.x+ux*.36,y:2.02,z:p.z+uz*.36},distance=d-.36,g=9.8,angle=(62-Math.min(d,13)*.55)*Math.PI/180,tan=Math.tan(angle),cos=Math.cos(angle),dy=hoop.y-start.y;
    var idealV2=g*distance*distance/(2*cos*cos*(distance*tan-dy)),idealV=Math.sqrt(idealV2),idealVy=idealV*Math.sin(angle);
    var idealFlight=(idealVy+Math.sqrt(idealVy*idealVy+2*g*start.y))/g,idealRange=idealV*cos*idealFlight;
    var range=idealRange*Math.max(.005,charge)/p.ideal,v2=g*range*range/(2*cos*cos*(start.y+range*tan)),speed=Math.sqrt(v2);
    if(kind==='overcharge'){
      range=distance+10;
      angle=52*Math.PI/180;
      cos=Math.cos(angle);
      tan=Math.tan(angle);
      speed=Math.sqrt(g*range*range/(2*cos*cos*(start.y+range*tan)));
    }
    if(kind==='swish'||kind.indexOf('front-')===0||kind.indexOf('back-')===0){
      var error=charge-p.ideal,amount=Math.abs(error),offset;
      if(kind==='swish')offset=error/.04*.018;
      else if(kind==='front-in'||kind==='back-in')offset=(error<0?-1:1)*(.18+(amount-.04)/.04*.07);
      else offset=(error<0?-1:1)*(.27+(amount-.08)/.07*.07);
      var targetD=distance+offset;
      speed=Math.sqrt(g*targetD*targetD/(2*cos*cos*(targetD*tan-(dy+.035))));
    }
    var vx=ux*speed*cos,vy=speed*Math.sin(angle),vz=uz*speed*cos;
    if(kind==='bank-in'||kind==='neck-out'){
      var targetZ=kind==='bank-in'?-5.335:-5.30,targetY=kind==='bank-in'?3.53:3.14,flight=.88+d*.052;
      vx=(hoop.x-start.x)/flight;vz=(targetZ-start.z)/flight;vy=(targetY-start.y+.5*g*flight*flight)/flight;
    }
    if(charge-p.ideal>.08&&kind!=='overcharge'&&kind!=='bank-in'&&kind!=='neck-out'&&vz<0){
      var boardTime=(-5.335-start.z)/vz,boardX=start.x+vx*boardTime;
      if(boardTime>0&&Math.abs(boardX)<1.0){
        var capped=(3.65-start.y+.5*g*boardTime*boardTime)/boardTime;
        var extreme=d<4.2?Math.max(0,Math.min(1,(charge-p.ideal-.30)/.20)):0;
        vy=Math.min(vy,capped)+(Math.max(vy-capped,0))*extreme;
      }
    }
    return {kind:kind,start:start,vx:vx,vy:vy,vz:vz,ux:ux,uz:uz,groundRange:range,wantsMake:kind==='swish'||kind==='front-in'||kind==='back-in'||kind==='bank-in'};
  }
  var api={config:config,classify:classify,launch:launch};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ShotModel=api;
}(typeof window!=='undefined'?window:this));
