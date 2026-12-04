(function (root) {
  'use strict';

  // World-space geometry for the scenery pass. The court keeps its own renderer.
  var positions, colors, materials, flex, palmRig, birdSlot;
  function mix(a,b,t) { return a+(b-a)*t; }
  function tint(color,scale) { return color.map(function(channel){return Math.min(1,channel*scale);}); }
  function triangle(a,b,c,ca,cb,cc,material) {
    positions.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2]);
    colors.push(ca[0],ca[1],ca[2],cb[0],cb[1],cb[2],cc[0],cc[1],cc[2]);
    materials.push(material,material,material);
    if(palmRig){
      palmFlex(a);palmFlex(b);palmFlex(c);
    }else{
      var slot=material===4?birdSlot:0;
      flex.push(slot,0,0,slot,0,0,slot,0,0);
    }
  }
  function palmFlex(p){
    var height=Math.max(0,Math.min((p[1]-palmRig.y)/palmRig.height,1));
    var tip=Math.min(1,Math.hypot(p[0]-palmRig.x,p[2]-palmRig.z)*.46);
    flex.push(palmRig.phase,height*height, palmRig.crown?tip*tip:0);
  }
  function quad(a,b,c,d,ca,cb,cc,cd,material) {
    triangle(a,b,c,ca,cb,cc,material);
    triangle(a,c,d,ca,cc,cd,material);
  }
  function floor(x0,x1,z0,z1,y,color,material) {
    quad([x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1],color,color,color,color,material);
  }
  function block(x,y,z,w,h,d,color) {
    var a=[x,y,z],b=[x+w,y,z],c=[x+w,y,z+d],e=[x,y,z+d];
    var top=[a,b,c,e].map(function(p){return [p[0],p[1]+h,p[2]];});
    var bottom=[a,b,c,e];
    quad(top[0],top[1],top[2],top[3],color,color,color,color,0);
    for(var i=0;i<4;i+=1){
      var j=(i+1)%4, side=tint(color,[.87,.76,.82,.92][i]);
      quad(bottom[i],bottom[j],top[j],top[i],side,side,side,side,0);
    }
  }
  function coast(x) {
    return -14.4+1.15*Math.sin(x*.095)+Math.min(29,Math.pow(Math.max(0,Math.abs(x)-8),1.3)*.32);
  }
  function beachStrip(start,end,y0,y1,first,last,material) {
    for(var x=-124;x<124;x+=2){
      var next=x+2, z=coast(x), nz=coast(next);
      quad([x,y0,z+start],[next,y0,nz+start],[next,y1,nz+end],[x,y1,z+end],
        first,first,last,last,material);
    }
  }
  function shoreline() {
    beachStrip(-146,-9,-.45,-.41,[.30,.62,.72],[.27,.66,.71],1);
    beachStrip(-9,0,-.41,-.34,[.27,.66,.71],[.56,.81,.74],1);
    beachStrip(0,.17,-.34,-.325,[.62,.82,.73],[.79,.72,.58],2);
    beachStrip(.17,1.55,-.325,-.25,[.79,.70,.55],[.88,.77,.60],2);
    beachStrip(1.55,3.15,-.25,-.11,[.88,.77,.60],[.95,.85,.66],2);
    beachStrip(3.15,160,-.11,-.11,[.95,.85,.66],[.95,.85,.66],2);
  }
  function boardwalk() {
    var timber=[.76,.59,.43], coping=[.88,.78,.60], post=[.49,.34,.25];
    block(-11.35,-.11,-10.45,22.7,.11,2.62,timber);
    floor(-11.35,11.35,-10.45,-7.83,.002,timber,3);
    block(-11.39,-.05,-10.54,22.78,.12,.17,coping);
    block(-11.39,-.05,-7.86,22.78,.095,.17,coping);
    floor(-10.55,-7.53,-7.69,8.3,-.042,[.83,.73,.57],2);
    floor(7.53,10.55,-7.69,8.3,-.042,[.83,.73,.57],2);
    block(-10.59,-.1,-7.69,.15,.11,15.99,coping);
    block(10.44,-.1,-7.69,.15,.11,15.99,coping);
    [-8.20,5.9].forEach(function(x){
      block(x,.02,-9.99,.13,.42,.54,post);
      block(x+1.63,.02,-9.99,.13,.42,.54,post);
      block(x-.09,.42,-10.01,1.94,.09,.57,[.61,.39,.25]);
      block(x-.07,.62,-10.02,1.90,.20,.08,[.72,.49,.31]);
      block(x,.43,-10.01,.09,.39,.09,post);
      block(x+1.66,.43,-10.01,.09,.39,.09,post);
    });
  }
  function palmShadow(x,z,height,y,surface) {
    var offset=height*.78, center=[x+offset*.46,y,z-offset*.20];
    for(var i=0;i<14;i+=1){
      var a=i*Math.PI/7,b=(i+1)*Math.PI/7;
      function edge(t){return [center[0]+Math.cos(t)*offset*.66,y,center[2]+Math.sin(t)*.78-Math.cos(t)*offset*.22];}
      triangle(center,edge(a),edge(b),tint(surface,.79),surface,surface,0);
    }
  }
  function palm(x,z,height,heading,lean,low,base) {
    var rings=low?8:13, sides=7, trunk=[.60,.43,.28];
    var cx=x+Math.cos(heading)*lean,cz=z+Math.sin(heading)*lean;
    palmRig={x:cx,z:cz,y:base,height:height,phase:heading*2.1+x*.38,crown:false};
    function ring(t,a){
      var radius=mix(.22,.125,t)*height/5*(1+.052*Math.cos(t*rings*Math.PI));
      var curvature=Math.pow(t,1.78)*lean;
      return [x+Math.cos(heading)*curvature+Math.cos(a)*radius,
        base+t*height,z+Math.sin(heading)*curvature+Math.sin(a)*radius];
    }
    for(var k=0;k<rings;k+=1){
      for(var j=0;j<sides;j+=1){
        var a=j/sides*Math.PI*2,b=(j+1)/sides*Math.PI*2;
        var shade=.86+.17*Math.cos(a+.6)-.055*(k%2), edge=tint(trunk,shade-.13);
        var color=tint(trunk,shade);
        quad(ring(k/rings,a),ring(k/rings,b),ring((k+1)/rings,b),ring((k+1)/rings,a),
          edge,edge,color,color,0);
      }
    }
    palmRig.crown=true;
    var fronds=low?8:12, segments=low?5:7;
    for(var f=0;f<fronds;f+=1){
      var angle=f*Math.PI*2/fronds+heading+Math.sin(f*2.1)*.22;
      var dx=Math.cos(angle), dz=Math.sin(angle);
      var length=height*(.36+.075*Math.sin(f*5.12)), lift=.52+.46*Math.sin(f*2.37);
      var colorF=tint([.33,.56,.34],.93+.17*Math.cos(angle+.9)+.08*Math.sin(f*2));
      function leaf(t,side){
        var width=side*height*.075*Math.pow(Math.sin(Math.PI*t),.69);
        return [cx+dx*t*length-dz*width,base+height+4*t*(1-t)*lift-t*t*(.59+.52*Math.sin(f*1.7)**2)-Math.abs(width)*.35,
          cz+dz*t*length+dx*width];
      }
      for(var n=0;n<segments;n+=1){
        var t=n/segments,u=(n+1)/segments, crownA=leaf(t,0), crownB=leaf(u,0);
        var left=tint(colorF,1.10),right=tint(colorF,.84);
        // Uneven leaflets form a feathered outline while retaining a broad central plane.
        var tooth=leaf(mix(t,u,.70),1), notch=leaf(u,.59);
        var other=leaf(mix(t,u,.70),-1), otherNotch=leaf(u,-.59);
        quad(crownA,leaf(t,.59),tooth,crownB,colorF,right,right,colorF,0);
        triangle(tooth,notch,crownB,right,colorF,colorF,0);
        quad(crownA,crownB,other,leaf(t,-.59),colorF,colorF,left,left,0);
        triangle(other,crownB,otherNotch,left,colorF,colorF,0);
      }
    }
    palmRig=null;
  }
  function beachPlants(low) {
    var patches=[[-11.65,-10.35],[-8.7,-11.3],[-5.75,-11.23],
      [4.62,-11.29],[7.1,-11.29],[11.8,-10.6],[-10.2,-2.7],[10.25,-2]];
    patches.forEach(function(patch,index){
      var blades=low?9:15;
      for(var i=0;i<blades;i+=1){
        var angle=i*2.39996, spread=.42*i/blades;
        var x=patch[0]+Math.cos(angle)*spread,z=patch[1]+Math.sin(angle)*spread;
        var height=.13+.19*(.5+.5*Math.sin(i*1.37+index));
        var tip=[x+Math.cos(angle)*height*.92,-.11+height,z+Math.sin(angle)*height*.92];
        var dark=[.48,.56,.35], light=[.72,.72,.47];
        triangle([x-.041,-.11,z],[x+.041,-.11,z],tip,dark,dark,light,0);
      }
    });
  }

  function landscape(low){
    var trees=[
      [-9.6,-3.9,4.25,.35,.81], [9.55,-3.65,4.55,2.48,.72],
      [-9.85,2.15,5.7,1.57,.85], [9.85,3.8,5.05,3.62,.72],
      [-5.05,-10.67,5.6,.82,.78], [5.8,-10.78,6.05,2.43,.95],
      [-13.7,-10.1,4.5,2.8,.63], [14.4,-9.35,4.3,1.22,.80]
    ];
    var compactCount;
    trees.slice(0,low?6:8).forEach(function(t,index){
      if(index===6) compactCount=materials.length;
      var back=t[1]<-8;
      // Keep the silhouettes planted; side shadows stay within the scenery pass.
      if(!back) palmShadow(t[0],t[1],t[2],-.039,[.83,.73,.57]);
      palm(t[0],t[1],t[2],t[3],t[4],low,back?-.11:-.042);
    });
    return compactCount || materials.length;
  }

  function gull(slot){
    birdSlot=slot;
    var back=[.92,.93,.88], wing=[.83,.88,.88], dark=[.48,.60,.64], beak=[.77,.67,.42];
    triangle([-.24,.02,0],[.25,.055,-.105],[.25,.055,.105],wing,back,back,4);
    triangle([.25,.055,-.105],[.43,.07,0],[.25,.055,.105],back,beak,back,4);
    for(var sign=-1;sign<=1;sign+=2){
      var root=[.16,.07,.08*sign], rear=[-.16,.035,.09*sign];
      var elbow=[.02,.14,.48*sign],rearElbow=[-.19,.105,.44*sign];
      var tip=[-.25,.09,1.06*sign], breakPoint=[-.09,.11,.83*sign];
      quad(root,elbow,rearElbow,rear,back,wing,wing,back,4);
      triangle(elbow,breakPoint,rearElbow,wing,wing,back,4);
      triangle(rearElbow,breakPoint,tip,back,dark,dark,4);
    }
  }

  function create(gl,shader,low) {
    var vertex=shader(gl.VERTEX_SHADER,[
      'attribute vec3 aCoastPosition;attribute vec3 aCoastColor;attribute float aMaterial;attribute vec3 aFlex;',
      'uniform mat4 uViewProjection;uniform vec3 uWeather;uniform vec4 uBird1;uniform vec4 uBird2;',
      'uniform vec2 uWings;varying vec3 vWorld;varying vec3 vCoastColor;varying float vMaterial;varying float vShore;',
      'void main(){vec3 p=aCoastPosition;vCoastColor=aCoastColor;vMaterial=aMaterial;vShore=100.0;',
      'if(aMaterial>3.5){vec4 bird=aFlex.x<.5?uBird1:uBird2;float flap=aFlex.x<.5?uWings.x:uWings.y;',
      'p.y+=abs(p.z)*flap; p.z*=1.0-abs(flap)*.17;',
      'float s=sin(bird.w),c=cos(bird.w);p=bird.xyz+vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z);}',
      'else if(aFlex.y>0.0){float sway=sin(uWeather.x*1.18+aFlex.x);',
      'float tips=sin(uWeather.x*3.1+aFlex.x+aCoastPosition.z*1.4);',
      'p.x+=uWeather.y*(aFlex.y*(.045+.227*sway)+aFlex.z*tips*.115);',
      'p.z+=uWeather.y*(aFlex.y*.19*sin(uWeather.x*.91+aFlex.x+.74)+aFlex.z*tips*.038);}',
      'else if(aMaterial>.5 && aMaterial<2.5){',
      'float coast=-14.4+1.15*sin(p.x*.095)+min(29.0,pow(max(0.0,abs(p.x)-8.0),1.3)*.32);',
      'vShore=p.z-coast;}',
      'vWorld=p;gl_Position=uViewProjection*vec4(p,1.0);}'
    ].join(''));
    var fragment=shader(gl.FRAGMENT_SHADER,[
      'precision mediump float;varying vec3 vWorld;varying vec3 vCoastColor;varying float vMaterial;varying float vShore;',
      'uniform vec3 uWater;uniform float uFoam;',
      'float foam(float shore,float phase,float curve){',
      'float rise=smoothstep(0.0,.44,phase);float retreat=smoothstep(.53,1.0,phase);',
      'float edge=mix(-1.66,.77,rise)-1.48*retreat+curve;',
      'float width=.10+.28*smoothstep(.25,.54,phase)-.21*retreat;',
      'float distance=abs(shore-edge);float crest=1.0-smoothstep(width*.25,width,distance);',
      'return (crest*.83+.17*(1.0-smoothstep(width*.65,width*2.3,distance)))*smoothstep(0.0,.26,phase)*(1.0-retreat);}',
      'void main(){vec3 color=vCoastColor;vec2 s=vWorld.xz;',
      'if(vMaterial>.5 && vMaterial<1.5){',
      'float a=sin(s.y*2.15+sin(s.x*.52)*1.5+uWater.y);',
      'float b=sin(s.y*3.9-s.x*.23+sin(s.x*1.2)-uWater.z);',
      'float glint=smoothstep(.58,.98,a)*smoothstep(-.47,.99,b);',
      'float near=1.0-smoothstep(1.0,11.0,abs(vShore));',
      'float swell=sin(vShore*.87+uWater.z+s.x*.10)*.022;',
      'color=mix(color,vec3(.76,.89,.79),glint*.13)+swell*near;}',
      'else if(vMaterial>1.5 && vMaterial<2.5){',
      'color+=.02*sin(s.x*1.5+s.y*.9)*sin(s.y*2.2-s.x*.44);}',
      'else if(vMaterial>2.5 && vMaterial<3.5){float joint=smoothstep(.024,.055,abs(fract(s.x*3.5)-.5));',
      'color*=.86+.14*joint+.035*sin(floor(s.x*3.5)*2.1);}',
      'if(uFoam>.5 && vShore>-2.75 && vShore<1.8){',
      'float localPhase=fract(uWater.x+sin(s.x*.19)*.09+sin(s.x*.47)*.05);',
      'float curl=.11*sin(s.x*1.55)+.065*sin(s.x*3.6);',
      low?'float crest=foam(vShore,localPhase,curl);':
        'float crest=foam(vShore,localPhase,curl);if(uFoam>1.5)crest+=.34*foam(vShore+.70,fract(localPhase+.24),-curl);',
      'float lacing=.78+.22*sin(s.x*8.1+vShore*11.0);',
      'float wet=smoothstep(.27,.54,localPhase)*(1.0-smoothstep(.60,1.0,localPhase));',
      'color=mix(color,color*.87,wet*smoothstep(-.07,.18,vShore)*(1.0-smoothstep(.34,.94,vShore))*.65);',
      'color=mix(color,vec3(.94,.96,.87),min(1.0,crest*.84*lacing));}',
      'float haze=smoothstep(16.0,98.0,length(s));',
      'gl_FragColor=vec4(mix(color,vec3(.72,.86,.86),haze*.83),1.0);}'
    ].join(''));
    var program=gl.createProgram();
    gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
    gl.deleteShader(vertex);gl.deleteShader(fragment);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
      var message=gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(message);
    }
    positions=[];colors=[];materials=[];flex=[];
    shoreline();boardwalk();beachPlants(low);
    var compactScenery=landscape(low);
    var scenicCount=materials.length;
    gull(0);
    var birdCount=materials.length-scenicCount;
    if(!low) gull(1);
    var count=materials.length, packed=new Float32Array(count*10);
    for(var i=0;i<count;i+=1){
      var source=i*3, target=i*10;
      for(var channel=0;channel<3;channel+=1){
        packed[target+channel]=positions[source+channel];
        packed[target+channel+3]=colors[source+channel];
        packed[target+channel+7]=flex[source+channel];
      }
      packed[target+6]=materials[i];
    }
    positions=colors=materials=flex=null;
    var buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,packed,gl.STATIC_DRAW);
    var position=gl.getAttribLocation(program,'aCoastPosition');
    var color=gl.getAttribLocation(program,'aCoastColor');
    var material=gl.getAttribLocation(program,'aMaterial');
    var bending=gl.getAttribLocation(program,'aFlex');
    var projection=gl.getUniformLocation(program,'uViewProjection');
    var weather=gl.getUniformLocation(program,'uWeather');
    var water=gl.getUniformLocation(program,'uWater');
    var foamEnabled=gl.getUniformLocation(program,'uFoam');
    var bird1=gl.getUniformLocation(program,'uBird1'),bird2=gl.getUniformLocation(program,'uBird2');
    var wings=gl.getUniformLocation(program,'uWings');
    var matrix=new Float32Array(16);
    return {
      triangles:count/3,
      draw:function(vp,state,options){
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,3,gl.FLOAT,false,40,0);
        gl.enableVertexAttribArray(color);gl.vertexAttribPointer(color,3,gl.FLOAT,false,40,12);
        gl.enableVertexAttribArray(material);gl.vertexAttribPointer(material,1,gl.FLOAT,false,40,24);
        gl.enableVertexAttribArray(bending);gl.vertexAttribPointer(bending,3,gl.FLOAT,false,40,28);
        gl.uniform3f(weather,state.time,options.wind?state.wind:0,0);
        gl.uniform3f(water,state.shore,options.water?state.seaFlow:0,options.water?state.nearFlow:0);
        gl.uniform1f(foamEnabled,options.water?(options.low?1:2):0);
        matrix.set(vp);gl.uniformMatrix4fv(projection,false,matrix);
        gl.disable(gl.CULL_FACE);
        gl.drawArrays(gl.TRIANGLES,0,options.low?compactScenery:scenicCount);
        if(options.birds && state.birdCount){
          gl.uniform4fv(bird1,state.bird1);gl.uniform4fv(bird2,state.bird2);
          gl.uniform2fv(wings,state.wings);
          gl.drawArrays(gl.TRIANGLES,scenicCount,birdCount*(options.low?1:state.birdCount));
        }
        gl.enable(gl.CULL_FACE);
        gl.disableVertexAttribArray(position);
        gl.disableVertexAttribArray(color);
        gl.disableVertexAttribArray(material);
        gl.disableVertexAttribArray(bending);
      }
    };
  }

  root.CoastScene={create:create};
}(window));
