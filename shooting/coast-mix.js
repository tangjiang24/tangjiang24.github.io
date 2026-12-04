(function(root){
  'use strict';

  function create(getContext){
    var routes=new WeakMap();
    var state={shore:1,wind:1,final:false,rareBirds:false,crowd:1,suppressEffects:false,core:false};
    var until=0,last=null;
    function level(media,value){
      value=Math.max(0,Math.min(1,value));
      var route=routes.get(media);
      if(route){
        if(Math.abs(route.value-value)<.003) return;
        route.value=value;
        route.node.gain.setTargetAtTime(value,route.context.currentTime,.027);
      }else{
        media.volume=value;
      }
    }
    function attach(media,value){
      var context=getContext();
      var protocol=root.location && root.location.protocol;
      if(context && (protocol==='http:' || protocol==='https:') &&
         typeof context.createMediaElementSource==='function'){
        try{
          var output=context.createGain();
          output.gain.value=value;
          output.connect(context.destination);
          context.createMediaElementSource(media).connect(output);
          routes.set(media,{node:output,context:context,value:value});
          // Element volume is kept at unity when a compatible gain route is available.
          media.volume=1;
          return;
        }catch(error){
          if(output) output.disconnect();
        }
      }
      level(media,value);
    }
    function update(now,phase,voice,finalPhase){
      var dt=last===null?0:Math.max(0,Math.min(now-last,90));
      last=now;
      var core=phase==='charge'||phase==='release'||now<until;
      var seaTarget=core?.56:voice?.72:phase==='flight'?.83:1;
      var crowdTarget=core?.34:voice?.70:phase==='flight'?.65:1;
      var amount=1-Math.exp(-dt/(core||voice?96:200));
      var finalMix=finalPhase && root.FinalShot.mixes[finalPhase];
      var windTarget=seaTarget;
      if(finalMix){
        seaTarget=finalMix[0];windTarget=finalMix[1];crowdTarget=finalMix[2];
        amount=1-Math.exp(-dt/(root.FinalShot.settings.mixMs/3));
      }
      state.final=!!finalMix;
      state.rareBirds=!!finalMix;
      state.wind+=(windTarget-state.wind)*amount;
      state.shore+=(seaTarget-state.shore)*amount;
      state.crowd+=(crowdTarget-state.crowd)*amount;
      state.suppressEffects=core||voice;
      state.core=core;
      return state;
    }
    return {
      attach:attach,level:level,update:update,
      reserve:function(now,duration){until=Math.max(until,now+duration);},
      reset:function(){last=null;until=0;state.shore=state.wind=1;state.final=state.rareBirds=false;state.crowd=1;state.suppressEffects=false;state.core=false;}
    };
  }
  root.CoastMix={create:create};
}(window));
