(function(root){
  'use strict';

  var palette={
    salmon:[.78,.37,.30],teal:[.29,.64,.58],cream:[.94,.85,.63],
    denim:[.32,.43,.57],blue:[.37,.55,.71],olive:[.52,.63,.37],
    charcoal:[.29,.32,.37],ivory:[.92,.88,.77],brown:[.42,.29,.21]
  };
  // x, z, seated, height scale, body width, skin, shirt, shorts, hair/hat
  var layout=[
    [-7.91,-9.74,1,.98,1.04,[.80,.57,.41],'teal','denim',0],
    [6.22,-9.73,1,1.01,1.04,[.69,.44,.32],'cream','charcoal',2],
    [-8.47,-4.7,0,1.02,.97,[.65,.41,.30],'blue','cream',1],
    [8.65,-4.62,0,.98,.92,[.91,.71,.54],'salmon','denim',0],
    [-8.69,-.92,0,.92,.89,[.88,.67,.54],'ivory','olive',2],
    [8.62,-.89,0,1.05,1.12,[.56,.36,.29],'teal','charcoal',1],
    [-6.91,-9.73,1,1.02,.93,[.92,.70,.53],'salmon','charcoal',1],
    [7.30,-9.72,1,.91,.92,[.68,.48,.36],'blue','cream',0],
    [-8.71,2.17,0,1.02,1.12,[.59,.39,.29],'olive','charcoal',2],
    [8.60,2.39,0,.94,.88,[.83,.58,.44],'ivory','olive',2],
    [-4.10,-9.15,0,.97,.95,[.90,.68,.49],'olive','denim',0],
    [3.82,-9.65,0,1.08,1.06,[.74,.50,.37],'blue','charcoal',1]
  ];
  var rounded=[
    [.025,.18],[.15,.68],[.34,.94],[.55,1],[.76,.91],[.90,.62],[.985,.15]
  ];
  var slim=[[0,.83],[.14,1],[.78,.86],[1,.68]];
  var topShape=[[0,.79],[.18,.94],[.68,1],[.91,.91],[1,.63]];
  var smallRound=[[0,.36],[.21,.88],[.55,1],[.86,.78],[1,.24]];

  function mix(a,b,t){return a+(b-a)*t;}
  function limit(v,n){return Math.max(-n,Math.min(n,v));}
  function create(gl,shader,low){
    var raw=[],rgb=[],indices=[];
    var spectators=layout.slice(0,low?8:12).map(function(row){
      var actor={
        x:row[0],z:row[1],seat:row[2],scale:row[3],width:row[4],
        yaw:row[2]?Math.atan2(-row[0]*.18,8):Math.atan2(-row[0],-1.2-row[1]),parts:{},firstIndex:indices.length
      };
      function piece(name,profile,sides,color){
        var base=raw.length/3,index=base;
        for(var k=0;k<profile.length;k+=1){
          var ring=profile[k];
          for(var q=0;q<sides;q+=1){
            var theta=q*Math.PI*2/sides, c=Math.cos(theta), s=Math.sin(theta);
            raw.push(ring[1]*c,ring[0],ring[1]*s);
            var light=.84+.15*Math.sin(theta+actor.yaw+.54)+.09*ring[0];
            rgb.push(color[0]*light,color[1]*light,color[2]*light);
            if(k>0){
              var next=base+k*sides+(q+1)%sides;
              indices.push(index-sides,index,next,index-sides,next,next-sides);
            }
            index+=1;
          }
        }
        for(var a=1;a<sides-1;a+=1){
          indices.push(base,base+a+1,base+a);
          var end=index-sides;indices.push(end,end+a,end+a+1);
        }
        actor.parts[name]={start:base*3,end:index*3};
      }
      var skin=row[5],shirt=palette[row[6]],shorts=palette[row[7]],hair=palette.brown;
      piece('hips',smallRound,7,shorts);
      piece('body',topShape,8,shirt);
      piece('neck',slim,6,skin);
      piece('head',low?smallRound:rounded,8,skin);
      piece('hair',smallRound,8,row[8]===2?palette.teal:hair);
      if(row[8]===2) piece('brim',smallRound,6,palette.teal);
      if(row[8]===1) piece('bun',smallRound,6,hair);
      if(!low){
        piece('nose',smallRound,5,skin);
        piece('eyeL',smallRound,5,palette.charcoal);
        piece('eyeR',smallRound,5,palette.charcoal);
      }
      for(var side=0;side<2;side+=1){
        piece('sleeve'+side,slim,6,shirt);
        piece('upper'+side,slim,6,skin);
        piece('fore'+side,slim,6,skin);
        piece('hand'+side,smallRound,6,skin);
        piece('thigh'+side,slim,6,shorts);
        piece('shin'+side,slim,6,skin);
        piece('sock'+side,slim,6,palette.ivory);
        piece('shoe'+side,smallRound,7,palette.charcoal);
        piece('sole'+side,slim,6,palette.ivory);
      }
      actor.lastIndex=indices.length;
      return actor;
    });

    var rest=new Float32Array(raw), positions=new Float32Array(raw.length);
    function pose(actor,anim,tx,tz){
      var cx=actor.x,cz=actor.z,scale=actor.scale,w=actor.width;
      var yaw=actor.yaw,c=Math.cos(yaw),s=Math.sin(yaw),parts=actor.parts;
      var stepForward=actor.seat*anim.rise*.49;
      // Build each joint segment in local space, then rotate into the author's court position.
      function segment(name,ax,ay,az,bx,by,bz,width,depth){
        var part=parts[name];
        if(!part) return;
        var dx=bx-ax,dy=by-ay,dz=bz-az;
        var length=Math.sqrt(dx*dx+dy*dy+dz*dz)||1;
        var ux=dx/length,uy=dy/length,uz=dz/length;
        var across=Math.sqrt(uy*uy+ux*ux);
        var rx=across>.001?uy/across:1,ry=across>.001?-ux/across:0;
        var fx=-uz*ry,fy=uz*rx,fz=ux*ry-uy*rx;
        // Keep the depth radius aligned with the forward half of the local torso for vertical limbs.
        fx=-fx;fy=-fy;fz=-fz;
        for(var i=part.start;i<part.end;i+=3){
          var x=rest[i]*width,y=rest[i+1],z=rest[i+2]*depth;
          var px=ax+dx*y+rx*x+fx*z, py=ay+dy*y+ry*x+fy*z, pz=az+dz*y+fz*z+stepForward;
          positions[i]=cx+(px*c+pz*s)*scale;
          positions[i+1]=py*scale;
          positions[i+2]=cz+(-px*s+pz*c)*scale;
        }
      }
      var look=limit(Math.atan2(tx-cx,tz-cz)-yaw,Math.PI*2);
      look=Math.atan2(Math.sin(look),Math.cos(look));
      var twist=limit(look,.67)*anim.attention+.16*(1-anim.attention)*anim.idle+
        Math.sin(anim.phase+anim.clapBeat*6.28)*anim.shake*.27;
      var seated=actor.seat*(1-anim.rise);
      var hop=anim.hop*(1-seated),hip=mix(.84,.60,seated)+hop;
      var pull=anim.attention*(.055+.06*seated)+(anim.lean||0)*.15,shoulderY=hip+.50-anim.shrug*.045;
      var shoulderZ=pull+anim.raise*.035, headY=shoulderY+.095-.055*anim.shake;
      var headX=Math.sin(twist)*.065,headZ=shoulderZ+.038;
      var noseX=Math.sin(twist)*.106,noseZ=Math.cos(twist)*.11;
      segment('hips',0,hip-.115,0,0,hip+.10,.005,.155*w,.115);
      segment('body',0,hip+.07,.012,0,shoulderY,shoulderZ,.226*w,.134);
      segment('neck',0,shoulderY-.015,shoulderZ,headX,headY+.065,headZ,.058,.055);
      segment('head',headX,headY,headZ,headX,headY+.275,headZ+.004,.113,.105);
      segment('hair',headX,headY+.178,headZ-.022,headX,headY+.288,headZ-.02,.119,.111);
      segment('brim',headX+noseX*.63,headY+.207,headZ+noseZ*.92,
        headX+noseX*.63,headY+.229,headZ+noseZ*.92,.100,.088);
      segment('bun',headX,headY+.204,headZ-.11,headX,headY+.305,headZ-.112,.061,.065);
      segment('nose',headX+noseX,headY+.101,headZ+noseZ,headX+noseX,headY+.155,headZ+noseZ+.012,.024,.024);
      for(var i=0;i<2;i+=1){
        var side=i===0?-1:1;
        var eyeX=headX+noseX*.81+side*.044*Math.cos(twist);
        var eyeZ=headZ+noseZ*.89-side*.043*Math.sin(twist);
        segment(i?'eyeR':'eyeL',eyeX,headY+.150,eyeZ,eyeX,headY+.166,eyeZ,.012,.007);
        var hipX=side*.095*w, ankleX=side*(.107+.025*anim.raise),footZ=.03+seated*.495;
        var kneeY=mix(.47,.51,seated)+hop,kneeZ=.047+seated*.385+anim.rise*.08;
        segment('thigh'+i,hipX,hip-.01,0,ankleX,kneeY,kneeZ,.096*w,.094);
        segment('shin'+i,ankleX,kneeY,kneeZ,ankleX,.125+hop,footZ,.058*w,.059);
        segment('sock'+i,ankleX,.080+hop,footZ,ankleX,.205+hop,footZ-.019,.052,.057);
        segment('sole'+i,ankleX,.013+hop,footZ+.07,ankleX,.049+hop,footZ+.07,.070,.111);
        segment('shoe'+i,ankleX,.040+hop,footZ+.065,ankleX,.126+hop,footZ+.035,.069,.111);
        var sx=side*.205*w,elbowX=side*(.244+.14*anim.shrug+.052*anim.raise);
        var elbowY=shoulderY-.243+anim.raise*(.28+i*.12)+anim.clap*.080;
        var elbowZ=shoulderZ+.041+.17*seated+.086*anim.clap;
        var handX=side*mix(.25+.22*anim.shrug+.05*anim.raise,.033+.14*anim.clapBeat,anim.clap);
        var handY=shoulderY-.454+.26*seated+.29*anim.shrug+.82*anim.raise+
          .36*anim.clap+.025*anim.idle+.045*anim.raise*Math.sin(anim.clapBeat*6.28+i);
        var handZ=shoulderZ+.055+.37*seated+.22*anim.clap+.16*anim.shrug+.021*anim.idle;
        var regret=anim.regret||0;
        handX=mix(handX,headX+side*.13,regret);handY=mix(handY,headY+.19,regret);
        handZ=mix(handZ,headZ+.03,regret);elbowY+=regret*.26;elbowX+=side*regret*.09;
        var armX=mix(sx,elbowX,.33),armY=mix(shoulderY,elbowY,.33),armZ=mix(shoulderZ,elbowZ,.33);
        segment('sleeve'+i,sx,shoulderY,shoulderZ,armX,armY,armZ,.064,.063);
        segment('upper'+i,armX,armY,armZ,elbowX,elbowY,elbowZ,.047,.048);
        segment('fore'+i,elbowX,elbowY,elbowZ,handX,handY,handZ,.041,.047);
        segment('hand'+i,handX,handY-.035,handZ,handX,handY+.06,handZ+.014,.045,.049);
      }
    }

    var vertex=shader(gl.VERTEX_SHADER,'attribute vec3 aCrowd;attribute vec3 aOutfit;uniform mat4 uView;varying vec3 vOutfit;void main(){vOutfit=aOutfit;gl_Position=uView*vec4(aCrowd,1.0);}');
    var fragment=shader(gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 vOutfit;void main(){gl_FragColor=vec4(vOutfit,1.0);}');
    var program=gl.createProgram();
    gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
    gl.deleteShader(vertex);gl.deleteShader(fragment);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
      var message=gl.getProgramInfoLog(program);gl.deleteProgram(program);throw new Error(message);
    }
    function buffer(target,data,usage){
      var out=gl.createBuffer();gl.bindBuffer(target,out);gl.bufferData(target,data,usage);return out;
    }
    var position=gl.getAttribLocation(program,'aCrowd'),color=gl.getAttribLocation(program,'aOutfit');
    var view=gl.getUniformLocation(program,'uView'),matrix=new Float32Array(16);
    var moving=buffer(gl.ARRAY_BUFFER,positions,gl.DYNAMIC_DRAW);
    var colors=buffer(gl.ARRAY_BUFFER,new Float32Array(rgb),gl.STATIC_DRAW);
    var allIndices=new Uint16Array(indices), visibleIndices=new Uint16Array(indices.length);
    var faces=buffer(gl.ELEMENT_ARRAY_BUFFER,visibleIndices,gl.DYNAMIC_DRAW);
    var frame=-Infinity, visibility=-1, visibleCount=0;
    function visible(actor,vp){
      var x=actor.x,y=.87,z=actor.z;
      var w=x*vp[3]+y*vp[7]+z*vp[11]+vp[15];
      var cx=x*vp[0]+y*vp[4]+z*vp[8]+vp[12];
      var cy=x*vp[1]+y*vp[5]+z*vp[9]+vp[13];
      var marginX=1.45*(Math.hypot(vp[0],vp[4],vp[8])+1);
      var marginY=1.45*(Math.hypot(vp[1],vp[5],vp[9])+1);
      return w> -1.45 && Math.abs(cx)<w+marginX && Math.abs(cy)<w+marginY;
    }
    return {
      count:spectators.length,triangles:indices.length/3,
      draw:function(vp,state,tx,tz,limit){
        var mask=0;
        for(var i=0;i<limit;i+=1) if(visible(spectators[i],vp)) mask|=1<<i;
        if(!mask) return;
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER,moving);
        if(mask!==visibility || state.time-frame>=((low||limit<12)?61:43) || state.time<frame){
          for(var j=0;j<limit;j+=1)
            if(mask & (1<<j)) pose(spectators[j],state.actors[j],tx,tz);
          gl.bufferSubData(gl.ARRAY_BUFFER,0,positions);
          frame=state.time;
        }
        gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,3,gl.FLOAT,false,0,0);
        gl.bindBuffer(gl.ARRAY_BUFFER,colors);
        gl.enableVertexAttribArray(color);gl.vertexAttribPointer(color,3,gl.FLOAT,false,0,0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,faces);
        if(mask!==visibility){
          visibleCount=0;
          for(var k=0;k<limit;k+=1){
            if(!(mask & (1<<k))) continue;
            var actor=spectators[k], span=allIndices.subarray(actor.firstIndex,actor.lastIndex);
            visibleIndices.set(span,visibleCount);
            visibleCount+=span.length;
          }
          gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,visibleIndices.subarray(0,visibleCount));
          visibility=mask;
        }
        matrix.set(vp);gl.uniformMatrix4fv(view,false,matrix);
        gl.disable(gl.CULL_FACE);
        gl.drawElements(gl.TRIANGLES,visibleCount,gl.UNSIGNED_SHORT,0);
        gl.enable(gl.CULL_FACE);
        gl.disableVertexAttribArray(position);gl.disableVertexAttribArray(color);
      }
    };
  }

  root.CrowdScene={create:create};
}(window));
