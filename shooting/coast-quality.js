(function(root){
  'use strict';

  function create(initialLow){
    var last=0, start=0, slow=0, frames=0, windows=0, autoLow=initialLow, setting='auto';
    function clear(){
      last=0;start=0;slow=0;frames=0;windows=0;
    }
    function sample(now,active){
      if(!active || setting!=='auto' || autoLow){clear();return;}
      if(!last){last=now;start=now;return;}
      var interval=now-last;
      last=now;
      if(interval<=0 || interval>400){clear();return;}
      frames+=1;
      if(interval>27) slow+=1;
      if(now-start<1200) return;
      windows=slow/frames>.64?windows+1:0;
      if(windows>=3) autoLow=true;
      start=now;slow=0;frames=0;
    }
    return {
      sample:sample,clear:clear,
      mode:function(){return setting;},
      low:function(){return setting==='low'||(setting==='auto' && autoLow);},
      set:function(value){setting=value;clear();}
    };
  }

  root.CoastQuality={create:create};
}(window));
