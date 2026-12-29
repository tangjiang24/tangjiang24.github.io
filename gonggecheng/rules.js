'use strict';
const Siege = (function () {
  // Each objective has a footprint [centre X, centre Z, half width, type].
  const types={
    armory:{name:'军火库',color:'#ff7454',height:5.4},
    grain:{name:'粮仓',color:'#ffd060',height:6.2},
    camp:{name:'兵营',color:'#67e5ce',height:4.5},
    command:{name:'帅府',color:'#e3a2ff',height:8.2},
    watch:{name:'箭楼',color:'#86caff',height:8.8}
  };
  const levels = [
    {name:'雾溪寨',shots:9,sites:[[0,44,3.7,'armory'],[-9,58,3.6,'grain'],[9,69,3.6,'camp']]},
    {name:'渡口镇',shots:11,sites:[[-7,43,3.3,'camp'],[9,51,3.4,'armory'],[-11,65,3.5,'grain'],[4,74,3.7,'command']]},
    {name:'长风关',shots:13,sites:[[-8,41,3,'watch'],[8,43,3.2,'grain'],[0,55,3.5,'command'],[-12,70,3.4,'armory'],[12,73,3.4,'camp']]}
  ];
  const clamp = (v,a=0,b=1)=> Math.min(b,Math.max(a,v));
  const pullLength=.36, angle=1.36;
  function aim(dx,dy,width,height){
    return {slope:clamp(-dx/(width*.34),-1,1)*.27, power:clamp(dy/(height*pullLength))};
  }
  // Elastic energy is proportional to draw squared. Launch height is 2 m.
  function position(a,z){
    return [a.slope*z,2+angle*z-angle*z*z/(80*a.power*a.power||1e-8),z];
  }
  function groundRange(power){
    const d=80*power*power;
    return (d+Math.sqrt(d*d+8*d/angle))*.5;
  }
  function guide(spec){
    const z=spec[1],y=types[spec[3]].height*.5;
    return {slope:spec[0]/z,power:Math.sqrt(angle*z*z/(80*(2+angle*z-y)))};
  }
  function wallHeight(x,level){
    const h=[6,6.6,7.4][level];
    if(Math.abs(x)<2.95)return h+(level===2?3.5:2.25);
    return h+(Math.abs(Math.abs(x)-5.65)<1.5?2.2:.85);
  }
  function shot(a,targets,level=0){
    let z=groundRange(a.power),id=-1;
    for(let d=22.4;d<=25.61 && d<=z;d+=.1){
      const p=position(a,d);
      if(p[1]<=wallHeight(p[0],level)+.4)return {id,z:d,point:p,wall:true};
    }
    // First intersection of the descending arc with a standing building.
    const k=angle/(80*a.power*a.power||1e-8);
    for(let i=0;i<targets.length;i++){
      const t=targets[i];
      if(t.down)continue;
      const [x,depth,size,kind]=t.spec,half=size+.4;
      const top=(angle+Math.sqrt(Math.max(0,angle*angle-4*k*(types[kind].height-1.6))))/(2*k);
      const edge=(Math.sign(a.slope)*x-half)/(Math.abs(a.slope)||1e-9);
      const entry=Math.max(depth-half,top,edge);
      if(entry<=depth+half && entry<=z && Math.abs(entry*a.slope-x)<=half+1e-7){
        z=entry; id=i;
      }
    }
    return {id,z,point:position(a,z),wall:false};
  }
  return {levels,types,pullLength,aim,position,shot,guide,groundRange,clamp};
})();
if(typeof module!=='undefined') module.exports=Siege;
