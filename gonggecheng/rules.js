'use strict';
const Siege = (function () {
  const levels = [
    {name:'雾溪寨', shots:4, towers:[[0,38,2.8]], hint:'瞄准寨门 · 下拉到金色刻度'},
    {name:'渡口镇', shots:4, towers:[[3.8,45,2.1]], hint:'黄旗下方 · 试着往左下拉'},
    {name:'长风关', shots:5, towers:[[-4,37,1.9],[4,46,1.9]], hint:'左右各一座 · 先近后远'}
  ];
  const clamp = (v,a=0,b=1)=> Math.min(b,Math.max(a,v));
  function aim(dx,dy,width,height){
    return {slope:clamp(-dx/(width*.31),-1,1)*.172, power:clamp(dy/(height*.217))};
  }
  function position(a,z){
    const r=33+23*a.power;
    return [a.slope*z,2+1.55*z-(2+1.55*r)*z*z/(r*r),z];
  }
  // Intersect the descending parabola with the expanded square tower volume.
  function shot(a,towers){
    const r=33+23*a.power, k=(2+1.55*r)/(r*r);
    let z=r, id=-1;
    towers.forEach((t,i)=>{
      if (t.down) return;
      const [x,depth,size]=t.spec, half=size+.34;
      const top=(1.55+Math.sqrt(1.55*1.55-4*k*3.4))/(2*k);
      const entry=Math.max(depth-half,top,(Math.sign(a.slope)*x-half)/(Math.abs(a.slope)||1e-9));
      if(entry<=depth+half && entry<=z && Math.abs(entry*a.slope-x)<=half+1e-7){
        z=entry; id=i;
      }
    });
    return {id,z,point:position(a,z)};
  }
  return {levels,aim,position,shot,clamp};
})();
if(typeof module!=='undefined') module.exports=Siege;
