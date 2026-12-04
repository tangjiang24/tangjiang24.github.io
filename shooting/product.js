(function(root){
  'use strict';

  var defaults={ball:true,coast:true,crowd:true,voice:true,vibration:true,quality:'auto',guided:false};
  var platformBuild = false;
  var storagePrefix='coast-court.v6.';
  var ruleVersion='coast-13-v5';

  function storage(env){
    var xhs=env.xhs,api=xhs && xhs.miniTool;
    var browserDev=env.location && /^(localhost|127\.0\.0\.1)$/.test(env.location.hostname);
    var browserStorage=!platformBuild && !xhs && browserDev;
    return {
      read:async function(name){
        var key=storagePrefix+name;
        if(browserStorage)return JSON.parse(env.localStorage.getItem(key));
        if(!api || typeof api.getStorage!=='function')throw new Error('Storage unavailable');
        var result=await api.getStorage({key:key});
        if(!result || result.errMsg!=='getStorage:ok')throw new Error('Storage read failed');
        return result.data?JSON.parse(result.data):null;
      },
      write:async function(name,value){
        var key=storagePrefix+name,data=JSON.stringify(value);
        if(browserStorage){env.localStorage.setItem(key,data);return;}
        if(!api || typeof api.setStorage!=='function')throw new Error('Storage unavailable');
        var result=await api.setStorage({key:key,data:data});
        if(!result || result.errMsg!=='setStorage:ok')throw new Error('Storage write failed');
      }
    };
  }

  function versionedStore(io,key,initial,normalize,onChange){
    var value=initial,status='loading',canWrite=false;
    var pending=Promise.resolve().then(function(){return io.read(key);}).then(function(saved){
      if(saved){
        if(saved.version!==1)throw new Error('Unsupported data version');
        value=normalize(saved.value);
      }
      canWrite=true;
      status='ready';
      onChange(value,status);
    }).catch(function(){status='unavailable';onChange(value,status);});
    return {
      get:function(){return value;},
      status:function(){return status;},
      update:function(change){
        pending=pending.then(async function(){
          var next=change(value);
          if(next===value)return;
          value=next;
          if(canWrite){
            try{await io.write(key,{version:1,value:value});status='ready';}
            catch(error){status='unsaved';}
          }
          onChange(value,status);
        });
        return pending;
      }
    };
  }

  function normalizeSettings(saved){
    var result=Object.assign({},defaults);
    Object.keys(defaults).forEach(function(key){
      if(typeof defaults[key]==='boolean' && typeof saved[key]==='boolean')result[key]=saved[key];
    });
    if(['auto','standard','low'].indexOf(saved.quality)>=0)result.quality=saved.quality;
    return result;
  }

  function validRecord(item){
    return item && typeof item.id==='string' && Number.isSafeInteger(item.shots) &&
      item.shots>=13 && item.hits===13 && item.points===13 && Number.isFinite(item.at);
  }

  function normalizeRecords(saved){
    if(!saved || !Array.isArray(saved.recent))throw new Error('Invalid records');
    var recent=saved.recent.filter(validRecord).slice(0,10);
    return {recent:recent,count:Math.max(recent.length,Number.isSafeInteger(saved.count)?saved.count:0),
      best:validRecord(saved.best)?saved.best:recent.reduce(function(best,item){
        return !best || item.shots<best.shots?item:best;
      },null)};
  }

  function fitContainer(){
    var xhs=root.xhs,api=xhs && xhs.miniTool;
    if(!xhs)return;
    var launch=xhs.launchOptions && xhs.launchOptions.miniToolEnv;
    function apply(info){
      if(!info || !info.safeArea || !Number.isFinite(info.windowHeight))return;
      var safe=info.safeArea,menu=info.menuButtons || {};
      function visible(rect){return rect && rect.width>0 && rect.height>0 && Number.isFinite(rect.bottom);}
      var buttons=visible(menu.capsule)?[menu.capsule]:[menu.back,menu.me,menu.share].filter(visible);
      var top=buttons.reduce(function(edge,rect){return Math.max(edge,rect.bottom);},safe.top);
      var right=info.windowWidth-safe.right,bottom=info.windowHeight-safe.bottom;
      var gesture=info.gestureArea;
      var left=gesture && gesture.width>0?Math.max(safe.left,gesture.right):safe.left;
      var style=document.documentElement.style;
      [['top',top,14],['bottom',bottom,16],['left',left,18],['right',right,18]].forEach(function(edge){
        if(Number.isFinite(edge[1]))style.setProperty('--edge-'+edge[0],(Math.max(0,edge[1])+edge[2])+'px');
      });
    }
    async function refresh(){
      if(!api || typeof api.getWindowInfo!=='function')return;
      try{apply(await api.getWindowInfo());}catch(error){}
    }
    apply(launch && launch.windowInfo);
    root.requestAnimationFrame(refresh);
    root.addEventListener('resize',refresh);
    root.addEventListener('pageshow',refresh);
  }

  function mount(actions){
    fitContainer();
    function byId(id){return document.getElementById(id);}
    var app=byId('app'),intro=byId('intro'),hud=byId('session-hud'),play=byId('play-ui');
    var pauseButton=byId('pause-button'),spotButton=byId('spot-button'),meterButton=byId('meter-button');
    var previous=byId('prev-spot'),next=byId('next-spot'),tip=byId('first-shot-tip');
    var panel=byId('product-panel'),title=byId('panel-title'),body=byId('panel-body'),closeButton=byId('panel-close');
    var resultBest=byId('result-best');
    var meterPanel=byId('practice-meter'),fill=byId('charge-fill'),needle=byId('charge-needle');
    var dots=byId('challenge-dots');
    actions.points.forEach(function(){dots.appendChild(document.createElement('i'));});
    var zone=byId('charge-zone'),windowStart=0,windowEnd=0,inside=false;
    var mode=null,pointIndex=0,page=null,paused=false,focusBeforePanel=null;
    var firstShot= false,recordPending=null,recordSession=null,resultVisible=false;
    var statusNode=null,settingInputs={};
    var io=storage(root);
    var checkpointKey='active-round';
    var checkpointWrite=Promise.resolve(),interactionStarted=false;
    var webHistory=!platformBuild && root.history && typeof root.history.pushState==='function';

    function guardBrowserBack(){
      if(webHistory && !(root.history.state && root.history.state.coastRound)){
        root.history.pushState({coastRound:true},'');
      }
    }

    function handleBack(){
      if(page==='pause')return true;
      if(page){dismiss();return true;}
      if(mode && !resultVisible){actions.pause();return true;}
      return false;
    }

    function saveCheckpoint(value){
      interactionStarted=true;
      checkpointWrite=checkpointWrite.then(function(){
        return io.write(checkpointKey,{version:1,value:value});
      }).catch(function(){});
    }

    Promise.resolve().then(function(){return io.read(checkpointKey);}).then(function(envelope){
      if(!interactionStarted && envelope && envelope.version===1 && envelope.value)
        actions.restore(envelope.value);
    }).catch(function(){});
    if(webHistory)root.addEventListener('popstate',function(){
      if(handleBack())guardBrowserBack();
    });
    var settings=versionedStore(io,'settings',Object.assign({},defaults),normalizeSettings,onSettings);
    var records=versionedStore(io,'records',{count:0,best:null,recent:[]},normalizeRecords,function(){
      if(page==='records')showRecords();
    });

    function node(tag,text,className){
      var el=document.createElement(tag);
      if(text)el.textContent=text;
      if(className)el.className=className;
      return el;
    }

    function button(text,onClick,kind){
      var el=node('button',text,'coast-button '+(kind||''));
      el.type='button';
      el.addEventListener('click',onClick);
      return el;
    }

    function message(text){body.appendChild(node('p',text));}

    function storageMessage(status){
      if(status==='loading')return '正在读取本地数据…';
      if(status==='unavailable')return '本地存储暂不可用，本次数据仅在当前页面保留。';
      if(status==='unsaved')return '本次变更暂未保存，当前页面仍可使用。';
      return '';
    }

    function onSettings(value,status){
      actions.options(value);
      if(mode && !firstShot)tip.hidden=value.guided;
      if(page==='settings'){
        Object.keys(settingInputs).forEach(function(key){
          var input=settingInputs[key];
          if(key==='quality'){
            input.value=value[key];
            var picks=input.parentNode.querySelectorAll('[data-choice]');
            Array.prototype.forEach.call(picks,function(pick){
              pick.setAttribute('aria-pressed',String(pick.getAttribute('data-choice')===input.value));
            });
          }else input.checked=value[key];
        });
        if(statusNode)statusNode.textContent=storageMessage(status);
      }
    }

    function clearPanel(){
      page=null;
      panel.hidden=true;
      body.textContent='';
      statusNode=null;
      settingInputs={};
    }

    function open(name,heading){
      if(!page)focusBeforePanel=document.activeElement;
      interactionStarted=true;
      guardBrowserBack();
      page=name;
      panel.setAttribute('data-page',name);
      title.textContent=heading;
      body.textContent='';
      panel.hidden=false;
      closeButton.focus();
    }

    function dismiss(){
      if(paused && page!=='pause'){showPause();return;}
      if(paused){actions.resume();return;}
      clearPanel();
      if(focusBeforePanel && !focusBeforePanel.disabled)focusBeforePanel.focus();
    }

    function showPause(){
      var challenge=mode==='challenge';
      open('pause',challenge?'闯关投已暂停':'随心投已暂停');
      body.appendChild(button(challenge?'继续闯关':'继续随心投',actions.resume,'gold'));
      if(challenge)body.appendChild(button('重新闯关',function(){confirmExit(true);}));
      body.appendChild(button('设置',showSettings));
      body.appendChild(button('返回首页',challenge?function(){confirmExit(false);}:actions.home));
    }

    function confirmExit(restart){
      open('confirm',restart?'重新闯关？':'返回首页？');
      message('确认放弃本次闯关？本局进度将清除。');
      body.appendChild(button('继续本局',actions.resume,'gold'));
      body.appendChild(button(restart?'重新闯关':'退出闯关',restart?actions.restart:actions.home));
    }

    function showSettings(){
      open('settings','设置');
      settingInputs={};
      var api=root.xhs && root.xhs.miniTool;
      var icons={ball:'◖',coast:'❧',voice:'♪',crowd:'♟',quality:'⚙',vibration:'▣'};
      var names={ball:'篮球音效',coast:'环境音效',voice:'街头篮球语音',crowd:'观众音效',quality:'画质'};
      if(api && typeof api.vibrateShort==='function')names.vibration='震动反馈';
      Object.keys(names).forEach(function(key){
        var row=node('label','','setting-row'),input;
        var mark=node('i',icons[key],'setting-icon');
        mark.setAttribute('aria-hidden','true');
        row.appendChild(mark);
        row.appendChild(node('span',names[key],'setting-name'));
        if(key==='quality'){
          input=node('select');
          [['auto','自动'],['standard','标准'],['low','流畅']].forEach(function(item){
            var option=node('option',item[1]);option.value=item[0];input.appendChild(option);
          });
        }else{
          input=node('input');input.type='checkbox';
        }
        settingInputs[key]=input;
        input.addEventListener('change',function(){
          var selected=key==='quality'?input.value:input.checked;
          var current=Object.assign({},settings.get());
          Object.keys(settingInputs).forEach(function(field){
            var control=settingInputs[field];
            current[field]=field==='quality'?control.value:control.checked;
          });
          actions.options(current);
          settings.update(function(value){
            var patch={};patch[key]=selected;
            return Object.assign({},value,patch);
          });
        });
        row.appendChild(input);
        if(key==='quality'){
          input.hidden=true;
          var choices=node('div','','quality-picks');
          Array.prototype.forEach.call(input.options,function(option){
            var pick=button(option.textContent,function(){
              input.value=option.value;
              input.dispatchEvent(new Event('change'));
            });
            pick.setAttribute('data-choice',option.value);
            choices.appendChild(pick);
          });
          row.appendChild(choices);
          row.classList.add('quality-row');
        }else{
          var switchFace=node('span','','switch-face');
          switchFace.setAttribute('aria-hidden','true');
          row.appendChild(switchFace);
        }
        body.appendChild(row);
      });
      statusNode=node('p','','storage-status');
      body.appendChild(statusNode);
      onSettings(settings.get(),settings.status());
    }

    function rate(item){return (100*item.hits/item.shots).toFixed(1)+'%';}

    function showRecords(){
      open('records','我的纪录');
      var data=records.get(),latest=data.recent[0];
      if(records.status()==='loading'){
        message(storageMessage('loading'));return;
      }
      if(!latest && records.status()==='ready')body.appendChild(node('span','🏆','record-trophy empty-trophy'));
      if(!latest && records.status()==='ready')message('还没有挑战纪录。完成一次闯关投，留下你的第一个成绩。');
      if(latest){
        var hero=node('div','','record-hero');
        var trophy=node('span','🏆','record-trophy');trophy.setAttribute('aria-hidden','true');hero.appendChild(trophy);
        hero.appendChild(node('b','最佳出手','record-ribbon'));
        hero.appendChild(node('strong',data.best.shots+' 次'));
        hero.appendChild(node('small',data.best.points+' / '+actions.points.length+' 点位全部通关'));
        body.appendChild(hero);
        var list=node('dl','','record-grid');
        [['最近命中率',rate(latest)],['累计通关',data.count+' 次'],['最近成绩',latest.shots+' 次']].forEach(function(item){
          var tile=node('div','','record-tile');
          tile.appendChild(node('dt',item[0]));
          tile.appendChild(node('dd',item[1]));
          list.appendChild(tile);
        });
        body.appendChild(list);
      }
      if(records.status()!=='ready')body.appendChild(node('p',storageMessage(records.status()),'storage-status'));
    }

    function showHelp(){
      open('help','怎么玩');
      body.appendChild(node('p','长按蓄力，松手投篮。'));
      message('随心投可以切换点位和力度条。闯关投依靠手感，每投进一球前往下一点，依次完成 13 个点位。');
    }

    function showSpots(){
      if(spotButton.disabled)return;
      open('spots','选择投篮点位');
      var map=node('div','','court-map');
      map.setAttribute('aria-hidden','true');
      var svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 100 100');
      svg.setAttribute('preserveAspectRatio','none');
      var path=document.createElementNS('http://www.w3.org/2000/svg','path');
      path.setAttribute('d','M7 6H93V94H7ZM31 6V41H69V6M44 9H56M18 6V22Q18 66 50 66T82 22V6');
      path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','.55');
      svg.appendChild(path);map.appendChild(svg);
      var grid=node('div','','spot-grid');
      actions.points.forEach(function(point,index){
        var dot=node('span',String(point.id),'map-dot'+(index===pointIndex?' active':''));
        dot.style.left=(50+point.x*7)+'%';
        dot.style.top=(17+(point.z+4.8)*5.6)+'%';
        function choose(){
          dismiss();
          actions.spot(index);
        }
        dot.addEventListener('click',choose);
        map.appendChild(dot);
        var option=button(String(point.id),choose,'cream');
        option.setAttribute('aria-label',point.id+' · '+point.name);
        option.setAttribute('aria-pressed',String(index===pointIndex));
        grid.appendChild(option);
      });
      body.appendChild(map);body.appendChild(grid);
    }

    function meter(enabled){
      var visible=mode==='practice' && enabled;
      meterPanel.hidden=!visible;
      meterButton.textContent='力度提示';
      if(!visible)showCharge(0,false);
      meterButton.setAttribute('aria-pressed',String(visible));
    }

    function showCharge(charge,holding){
      var percent=charge*100;
      fill.style.width=percent+'%';
      needle.style.left=percent+'%';
      var target=!meterPanel.hidden && holding && charge>=windowStart && charge<=windowEnd;
      if(target===inside)return;
      inside=target;
      if(inside)meterPanel.classList.add('in-zone');else meterPanel.classList.remove('in-zone');
    }

    byId('practice-button').addEventListener('click',function(){actions.start('practice');});
    byId('start-button').disabled=false;
    byId('practice-button').disabled=false;
    pauseButton.addEventListener('click',actions.pause);
    spotButton.addEventListener('click',showSpots);
    meterButton.addEventListener('click',actions.meter);
    previous.addEventListener('click',function(){actions.spot(pointIndex-1);});
    next.addEventListener('click',function(){actions.spot(pointIndex+1);});
    closeButton.addEventListener('click',dismiss);
    intro.querySelector('[data-panel="settings"]').addEventListener('click',showSettings);
    intro.querySelector('[data-panel="records"]').addEventListener('click',showRecords);
    intro.querySelector('[data-panel="together"]').addEventListener('click',function(){
      open('together','一起投');
      body.appendChild(node('p','敬请期待','together-copy'));
    });
    intro.querySelector('[data-panel="help"]').addEventListener('click',showHelp);
    document.addEventListener('keydown',function(event){
      if(event.key==='Escape'){if(handleBack())event.preventDefault();return;}
      if(!page)return;
      if(event.key!=='Tab')return;
      var targets=panel.querySelectorAll('button,input,select:not([hidden])');
      if(event.shiftKey && document.activeElement===targets[0]){
        event.preventDefault();targets[targets.length-1].focus();
      }else if(!event.shiftKey && document.activeElement===targets[targets.length-1]){
        event.preventDefault();targets[0].focus();
      }
    });

    return {
      blocksInput:function(){return !!page;},
      checkpoint:saveCheckpoint,
      home:function(){
        mode=null;paused=false;resultVisible=false;recordPending=null;recordSession=null;
        clearPanel();
        app.classList.remove('challenge-session');
        intro.hidden=false;hud.hidden=true;play.hidden=true;
        meter(false);
      },
      game:function(session){
        var resumed=paused;
        mode=session.mode;paused=false;resultVisible=false;
        if(!resumed){firstShot=false;recordPending=null;recordSession=null;}
        clearPanel();
        var practice=!!session.rules.manualSpots;
        var challenge=!practice;
        if(challenge)app.classList.add('challenge-session');else app.classList.remove('challenge-session');
        intro.hidden=true;play.hidden=false;hud.hidden=false;
        dots.hidden=practice;
        byId('challenge-point').hidden=practice;byId('challenge-attempts').hidden=practice;
        spotButton.hidden=challenge;meterButton.hidden=challenge;previous.hidden=challenge;next.hidden=challenge;
        pauseButton.disabled=false;pauseButton.setAttribute('aria-label','暂停');
        interactionStarted=true;
        guardBrowserBack();
        meter(session.meter);
        tip.hidden=firstShot || settings.get().guided;
        if(resumed)pauseButton.focus();
      },
      waiting:function(value){
        pauseButton.disabled=value;
        pauseButton.setAttribute('aria-label',value?'暂停中':'暂停');
      },
      pause:function(currentMode){mode=currentMode;paused=true;showPause();},
      point:function(index,distance){
        pointIndex=index;
        var text=('0'+(index+1)).slice(-2)+' / '+actions.points.length;
        spotButton.textContent=text+' ▾';
        byId('challenge-point').textContent=text;
        if(mode==='challenge')Array.prototype.forEach.call(dots.children,function(dot,i){
          dot.className=i<index?'complete':i===index?'current':'';
        });
        byId('spot-distance').textContent=distance+' 米';
        if(mode==='practice'){
          var range=root.PracticeWindows[index];
          windowStart=range[0]/(actions.holdSeconds*1000);
          windowEnd=range[1]/(actions.holdSeconds*1000);
          meterPanel.style.setProperty('--ideal-center',(windowStart+windowEnd)*50+'%');
          zone.style.left=windowStart*100+'%';
          zone.style.width=(windowEnd-windowStart)*100+'%';
        }
      },
      controls:function(ready,index){
        spotButton.disabled=!ready;
        previous.disabled=!ready || index===0;
        next.disabled=!ready || index===actions.points.length-1;
      },
      meter:meter,
      charge:showCharge,
      firstShot:function(){
        if(firstShot)return;
        firstShot=true;tip.hidden=true;
        settings.update(function(value){
          return value.guided?value:Object.assign({},value,{guided:true});
        });
      },
      record:function(id,stats){
        if(recordSession===id)return;
        recordSession=id;
        var entry=Object.freeze({id:id,rule:ruleVersion,shots:stats.shots,hits:stats.hits,
          points:stats.points,at:Date.now()});
        var personalBest=false;
        recordPending=records.update(function(data){
          if(data.recent.some(function(item){return item.id===id;}))return data;
          personalBest=!data.best || entry.shots<data.best.shots;
          return {recent:[entry].concat(data.recent).slice(0,10),count:data.count+1,
            best:personalBest?entry:data.best};
        }).then(function(){
          var data=records.get();
          return (personalBest?'个人最佳已刷新 · ':'个人最佳 · ')+data.best.shots+' 次'+
            (records.status()==='ready'?'':' · 本次暂未保存');
        });
      },
      result:function(stats,preview){
        play.hidden=true;hud.hidden=true;resultVisible=true;
        resultBest.hidden=true;
        var current=recordSession;
        if(!preview && recordPending)recordPending.then(function(copy){
          if(resultVisible && current===recordSession){
            resultBest.textContent=copy;resultBest.hidden=false;
          }
        });
      }
    };
  }

  root.CoastProduct={mount:mount};
}(window));
