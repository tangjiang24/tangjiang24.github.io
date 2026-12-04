(function(root){
  'use strict';

  var profiles={
    miss:{strength:.10,style:'shake',length:850},
    near:{strength:.35,style:'shrug',length:1060,sounds:['near']},
    made:{strength:.45,style:'clap',length:1110,sounds:['clap','clap-alt']},
    swish:{strength:.65,style:'clap',length:1340,sounds:['cheer','cheer-alt']},
    streak:{strength:.80,style:'raise',length:1480,sounds:['cheer','cheer-alt']},
    deep:{strength:.90,style:'raise',length:1700,sounds:['hype','cheer-alt']},
    finalNear:{strength:.42,style:'shrug',length:1120},
    finalMulti:{strength:.58,style:'regret',length:1450},
    finalEncourage:{strength:.35,style:'clap',length:1200},
    victory:{strength:1,style:'victory',length:3700,sounds:['final']},
    complete:{strength:1,style:'raise',length:2220,sounds:['hype','final']}
  };

  function classify(hit,perfect,rim,streak,point,total){
    if(!hit) return rim?'near':'miss';
    if(point===total-1) return 'complete';
    if(point>=total-2) return 'deep';
    if(perfect && streak>=3) return 'streak';
    return perfect?'swish':'made';
  }

  function clamp(value){return Math.max(0,Math.min(1,value));}
  function smooth(value){var t=clamp(value);return t*t*(3-2*t);}
  function replay(media){
    try{
      var pending=media.play();
      if(pending && typeof pending.catch==='function') pending.catch(function(){});
    }catch(error){}
  }

  function create(count,mixer){
    var actors=[],seed=44821,last=null,time=0,lastShot=0,lastSound='',reaction=null;
    var finalAt=null;
    var soundEnabled=false,suspended=false,chatter=null,playing=null,media={};
    var debug=false, debugUntil=0, debugState='relaxed', duckUntil=0, chatterGain=.27, reactionGain=0;
    function setLevel(clip,volume){
      if(mixer) mixer.level(clip,volume);
      else clip.volume=volume;
    }
    var state={time:0,mode:'relaxed',strength:0,activeCount:0,actors:actors};

    function random(){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    }

    for(var i=0;i<count;i+=1) actors.push({
      phase:random()*6.28,pace:.85+random()*.35,attention:0,raise:0,clap:0,shrug:0,
      shake:0,rise:0,hop:0,delay:0,chosen:false,score:0
    });

    function clip(name,volume,loop){
      var audio=new Audio('assets/audio/crowd-'+name+'.mp3');
      if(mixer) mixer.attach(audio,volume);
      else audio.volume=volume;
      audio.loop=loop;
      return audio;
    }
    function stopSound(){
      if(chatter) chatter.pause();
      if(playing) playing.pause();
      playing=null;
    }
    function audio(enabled){
      soundEnabled=enabled;
      if(!enabled || suspended){stopSound();return;}
      if(!chatter) chatter=clip('idle',.27,true);
      if(chatter.paused) replay(chatter);
    }
    function trigger(kind,shotId,manual){
      var profile=profiles[kind];
      if(!profile || (!manual && (!shotId || shotId<=lastShot))) return false;
      if(!manual) lastShot=shotId;
      if(playing) playing.pause();
      playing=null;
      var selected=actors.map(function(a){a.score=random();return a;});
      selected.sort(function(a,b){return a.score-b.score;});
      var active=Math.max(1,Math.round(profile.strength*count));
      for(var j=0;j<count;j+=1){
        selected[j].chosen=j<active;
        selected[j].delay=100+random()*400;
      }
      reaction={profile:profile,kind:kind,start:time,soundAt:time+(kind==='victory'?240:260+random()*150),played:false};
      state.activeCount=active;
      return true;
    }
    function reset(){
      reaction=null;finalAt=null;lastShot=0;debug=false;duckUntil=0;state.strength=0;state.activeCount=0;
      if(playing){playing.pause();playing=null;}
      actors.forEach(function(a){a.attention=a.raise=a.clap=a.shrug=a.shake=a.rise=a.hop=0;a.chosen=false;});
    }
    function playResult(profile,mix){
      if(!soundEnabled || suspended || !profile.sounds) return;
      var list=profile.sounds.filter(function(name){return name!==lastSound;});
      if(!list.length) list=profile.sounds;
      var next=list[Math.floor(random()*list.length)];
      lastSound=next;
      var volume=profile===profiles.victory?root.FinalShot.settings.cheerVolume:.24+profile.strength*.24;
      playing=media[next] || (media[next]=clip(next,volume,false));
      playing.currentTime=0;
      reactionGain=volume*(profile===profiles.victory?1:mix.crowd);
      setLevel(playing,reactionGain);
      replay(playing);
    }
    function update(now,mode,progress,mix){
      if(suspended) return state;
      var elapsed=last===null?0:Math.max(0,Math.min(80,now-last));
      last=now;time+=elapsed;state.time=time;
      if(debug && time>=debugUntil) debug=false;
      if(debug) mode=debugState;
      if(mode==='charge') duckUntil=time+160;
      var profile=reaction && reaction.profile,age=reaction?time-reaction.start:0;
      if(reaction && !reaction.played && time>=reaction.soundAt){
        if(mode==='charge' || time-reaction.soundAt>=(reaction.kind==='victory'?650:270)){
          reaction.played=true;
        }else if(!mix.core){
          reaction.played=true;
          playResult(profile,mix);
        }
      }
      if(reaction && age>=profile.length+500){
        reaction=null;profile=null;state.activeCount=0;
      }
      state.mode=profile?(age<profile.length?'reaction':'recover'):mode;
      state.strength=profile?profile.strength:0;
      var focusBase=.18+.52*clamp(progress);
      var smoothing=1-Math.exp(-elapsed/140);
      for(var i=0;i<count;i+=1){
        var a=actors[i];
        var finalFocus=finalAt!==null && mode!=='result';
        var focus=finalFocus?smooth((time-finalAt-a.finalDelay)/420):0;
        var gaze=mode==='flight'?.88:mode==='charge'?.64:focusBase;
        gaze=clamp(gaze+(1-gaze)*focus+.15*(1-focus)*Math.sin(time*.00066+a.phase));
        a.attention+=(gaze-a.attention)*smoothing;
        var local=age-a.delay;
        var envelope=profile && a.chosen?smooth(local/230)*(1-smooth((local-profile.length*.62)/390)):0;
        var motion=profile?profile.style:'';
        if(motion==='victory') motion=i%5===0 || i%5===3?'clap':'raise';
        var oscillation=(time*.001*a.pace+a.phase);
        a.clap+=( (motion==='clap'?envelope:0)-a.clap)*smoothing;
        a.raise+=( (motion==='raise'?envelope:0)-a.raise)*smoothing;
        a.shrug+=( (motion==='shrug'||motion==='regret'?envelope:0)-a.shrug)*smoothing;
        a.shake+=( (motion==='shake' || motion==='shrug' || motion==='regret'?envelope:0)-a.shake)*smoothing;
        var stand=focus*(a.finalStand?1:0);
        var rise=profile && profile.strength>=.80 && i%2===0?a.raise:0;
        a.rise+=(Math.max(stand,rise)-a.rise)*smoothing;
        a.regret=motion==='regret'?envelope:0;
        a.lean=focus*(i%3===0?.6:0);
        var impulse=local>=0 && profile && profile.strength>=.90 && i%3===0?
          Math.max(0,Math.sin(Math.PI*clamp((local-360)/530))):0;
        a.hop=.17*impulse*a.raise;
        a.clapBeat=.5+.5*Math.sin(oscillation*17);
        a.idle=Math.sin(oscillation*.93)*(1-.90*focus);
      }
      if(chatter && !chatter.paused){
        var bed=mix.final?.27:mode==='charge'||mode==='flight'?.10:profile?.13:.27;
        chatterGain+=(bed*mix.crowd-chatterGain)*smoothing;
        setLevel(chatter,chatterGain);
      }
      if(playing && !playing.paused){
        var resultGain=profile?.24+profile.strength*.24:.13;
        if(time<duckUntil) resultGain*=.34;
        if(profile===profiles.victory) resultGain=root.FinalShot.settings.cheerVolume;
        else resultGain*=mix.crowd;
        reactionGain+=(resultGain-reactionGain)*smoothing;
        setLevel(playing,reactionGain);
      }
      return state;
    }
    return {
      enterFinal:function(){
        if(finalAt!==null) return;
        finalAt=time;
        var settings=root.FinalShot.settings;
        actors.forEach(function(a){
          a.finalDelay=settings.standMin+random()*Math.max(0,settings.standMax-settings.standMin);
          a.finalStand=random()<settings.standRatio;
        });
      },
      trigger:trigger,update:update,reset:reset,audio:audio,state:state,
      preview:function(kind){
        debug=true;debugUntil=time+2600;
        debugState=kind==='charge'||kind==='flight'?kind:'relaxed';
        if(debugState==='relaxed') trigger(kind,0,true);
      },
      pause:function(){
        suspended=true;last=null;stopSound();
        if(reaction) reaction.played=true;
      },
      resume:function(){
        suspended=false;last=null;audio(soundEnabled);
      }
    };
  }

  root.CrowdDirector={create:create,classify:classify,profiles:profiles};
}(window));
