(function(root){
  'use strict';

  var shorePeriod=6.4;
  var sources={
    sea:'coast-surf',wind:'coast-wind',
    breakers:['coast-break-1','coast-break-2'],
    calls:['coast-gull-1','coast-gull-2','coast-gull-3','coast-gull-4']
  };
  function ease(t){
    t=Math.max(0,Math.min(1,t));
    return t*t*(3-2*t);
  }
  function media(name,loop,volume,mixer){
    var clip=new Audio('assets/audio/'+name+'.mp3');
    clip.loop=loop;
    clip.preload=loop?'none':'metadata';
    if(mixer) mixer.attach(clip,volume);
    else clip.volume=volume;
    return clip;
  }
  function play(clip){
    try {
      var pending=clip.play();
      if(pending && typeof pending.catch==='function') pending.catch(function(){});
    } catch(error){
      // A rejected container media request does not affect the scene clock.
    }
  }

  function create(low,mixer){
    var time=0,last=null,randomState=180207,flight=null,nextBird=3.4;
    var lastBreak=-1,lastCall=-30,callSent=false,airSound=null,loopSea=null,loopWind=null;
    var effects={},audible=false,allowAudio=false,paused=false;
    var previousBreak=0, nextVolumeUpdate=0, seaGain=.68, windGain=.55;
    function setLevel(clip,volume){
      if(mixer) mixer.level(clip,volume);
      else clip.volume=volume;
    }
    var state={
      time:0,shore:0,wind:0,seaFlow:0,nearFlow:0,birdCount:0,
      bird1:new Float32Array(4),bird2:new Float32Array(4),wings:new Float32Array(2)
    };

    function random(){
      randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;
      return randomState/4294967296;
    }
    function silence(){
      audible=false;
      if(loopSea) loopSea.pause();
      if(loopWind) loopWind.pause();
      if(airSound) airSound.pause();
      airSound=null;
    }
    function resumeAudio(allowed){
      allowAudio=allowed;
      if(!allowAudio || paused){silence();return;}
      if(!loopSea) loopSea=media(sources.sea,true,seaGain,mixer);
      if(!loopWind) loopWind=media(sources.wind,true,windGain,mixer);
      audible=true;
      if(loopSea.paused) play(loopSea);
      if(loopWind.paused) play(loopWind);
    }
    function effect(names,volume){
      if(!audible || (airSound && !airSound.paused && !airSound.ended)) return;
      var name=names[Math.floor(random()*names.length)];
      var clip=effects[name] || (effects[name]=media(name,false,volume,mixer));
      clip.currentTime=0;
      setLevel(clip,volume);
      airSound=clip;
      play(clip);
    }
    function flightAt(now){
      var direction=random()<.5?-1:1,depth=-25-random()*11;
      return {at:now,direction:direction,depth:depth,altitude:4.1+random()*2.0,
        duration:12+random()*6,count:!low && random()<.48?2:1,call:random()<.78};
    }
    function placeBird(target,index,age){
      var progress=age/flight.duration;
      var curve=(progress*2-1),direction=flight.direction;
      target[0]=direction*(-22+progress*44)-direction*index*2.75;
      target[1]=flight.altitude+.72*Math.sin(progress*Math.PI)+index*.40+
        .24*Math.sin(age*.83-index*.6);
      target[2]=flight.depth+4.5*curve*curve+index*1.3;
      target[3]=Math.atan2(18*curve,direction*44);
      var flapCycle=(age+index*.63)%6.1;
      var flap=ease(flapCycle/.35)*(1-ease((flapCycle-2.3)/.72));
      state.wings[index]=.10+flap*.52*Math.sin((age*1.1+index*.31)*Math.PI*2);
    }

    function update(now,mix){
      var quiet=mix.suppressEffects;
      if(paused) return state;
      if(last!==null) time+=Math.max(0,Math.min((now-last)/1000,.075));
      last=now;
      state.time=time%3600;
      state.shore=time/shorePeriod%1;
      state.seaFlow=(time/19%1)*Math.PI*2;
      state.nearFlow=(time/6%1)*Math.PI*2;
      state.wind=.59+.16*Math.sin(time*.36)+.12*Math.sin(time*.17+1);
      if(audible && time>=nextVolumeUpdate){
        nextVolumeUpdate=time+.05;
        seaGain+=(.68*mix.shore-seaGain)*.29;
        windGain+=((.35+.30*state.wind)*(mix.wind===undefined?mix.shore:mix.wind)-windGain)*.29;
        setLevel(loopSea,seaGain);
        setLevel(loopWind,windGain);
        if(airSound && !airSound.paused) setLevel(airSound,(quiet?.12:.50)*mix.shore);
      }
      var wave=Math.floor(time/shorePeriod);
      if(previousBreak<.48 && state.shore>=.48 && wave!==lastBreak){
        lastBreak=wave;
        if(!quiet) effect(sources.breakers,.52*mix.shore);
      }
      previousBreak=state.shore;
      if(flight && time-flight.at>=flight.duration){
        flight=null;
        nextBird=time+15+random()*18;
      }
      if(!flight && time>=nextBird){flight=flightAt(time);callSent=false;}
      state.birdCount=flight?flight.count:0;
      if(flight){
        var age=time-flight.at;
        placeBird(state.bird1,0,age);
        if(flight.count>1) placeBird(state.bird2,1,age);
        if(!callSent && age>=flight.duration*.30){
          callSent=true;
          if(flight.call && time-lastCall>=(mix.rareBirds?40:12) && !quiet){
            effect(sources.calls,.50*mix.shore);
            lastCall=time;
          }
        }
      }
      return state;
    }

    return {
      update:update,
      audio:resumeAudio,
      pause:function(){
        paused=true;last=null;
        silence();
      },
      resume:function(){
        paused=false;last=null;
        resumeAudio(allowAudio);
      }
    };
  }
  root.CoastLife={create:create};
}(window));
