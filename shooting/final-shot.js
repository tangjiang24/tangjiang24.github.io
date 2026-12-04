(function(root){
  'use strict';

  var settings={
    bannerMs:2000, standRatio:.72, standMin:100, standMax:800,
    mixMs:260, missChance:.15, closeChance:.40, encourageAfter:3, encourageCooldown:11000,
    victoryMs:4600, cheerVolume:.60, voiceVolume:.42,
    cameraDistance:5.9, cameraHeight:2.75, cameraAngle:.46, cameraMs:2900, resultMs:650
  };
  var mixes={
    ready:[1,.8,.4], charge:[.65,.4,.1], flight:[.5,.3,.05],
    miss:[.85,.7,.65], victory:[.75,.6,.18], result:[.75,.6,.65]
  };
  // Add licensed, packaged paths here when the dedicated recordings are available.
  var voices={entry:[], victory:[], encourage:[], closeAgain:[], multi:[]};

  var modes=Object.freeze({
    challenge:Object.freeze({advance:true,settlement:true,records:true}),
    practice:Object.freeze({manualSpots:true,powerMeter:true}),
    multiplayer:Object.freeze({advance:true,requiresTurnOwnership:true})
  });
  var sessionSequence=0;

  function session(mode,total){
    if(mode!=='challenge' && mode!=='practice') return null;
    return {
      id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+(++sessionSequence),
      playerId:'local', mode:mode, rules:modes[mode], meter:!!modes[mode].powerMeter,
      shots:create(total,mode==='practice')
    };
  }

  function create(total,practice){
    var shots=0,hits=0,lastId=0,pending=0,result=null,preview=false;
    function reset(test){
      shots=0;hits=0;lastId=0;pending=0;result=null;preview=!!test;
    }
    function restore(attempts,completed){
      if(practice || !Number.isSafeInteger(attempts) || !Number.isSafeInteger(completed) ||
        completed<0 || completed>=total || attempts<completed)return false;
      reset(false);shots=attempts;hits=completed;
      return true;
    }
    function release(id){
      if(result || pending || !Number.isSafeInteger(id) || id<=lastId) return false;
      pending=lastId=id;
      if(!preview && !practice) shots+=1;
      return true;
    }
    function resolve(id,hit,point){
      if(!id || id!==pending || result) return false;
      pending=0;
      if(hit && !preview && !practice){
        hits+=1;
        if(point===total-1 && hits===total){
          result=Object.freeze({shots:shots,hits:hits,points:total,rate:(100*hits/shots).toFixed(1)});
        }
      }
      return true;
    }
    return {reset:reset,restore:restore,release:release,resolve:resolve,shots:function(){return shots;},
      result:function(){return result;}};
  }

  root.FinalShot={create:create,session:session,modes:modes,settings:settings,mixes:mixes,voices:voices};
}(typeof window==='undefined'?module.exports:window));
