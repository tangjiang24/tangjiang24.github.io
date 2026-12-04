(function () {
  'use strict';

  var chargeDebug = false;
  var chargeSettings = ChargeFeel.settings;
  var chargeLook = null;

  var canvas = document.getElementById('game');
  var fallback = document.getElementById('fallback');
  var intro = document.getElementById('intro');
  var result = document.getElementById('result');
  var playUI = document.getElementById('play-ui');
  var shootButton = document.getElementById('shoot-button');
  var startButton = document.getElementById('start-button');
  var retryButton = document.getElementById('retry-button');
  var soundButton = document.getElementById('sound-toggle');
  var coastSoundButton = document.getElementById('coast-sound-toggle');
  var crowdSoundButton = document.getElementById('crowd-sound-toggle');
  var attemptsEl = document.getElementById('attempts');
  var distanceTransition = document.getElementById('distance-transition');
  var distanceTransitionCopy = document.getElementById('distance-transition-copy');
  var feedbackEl = document.getElementById('feedback');
  var statusEl = document.getElementById('status');
  var fpsLabel = document.getElementById('fps-label');
  var qualityLabel = document.getElementById('quality-mode');
  var finalScoreEl = document.getElementById('final-score');
  var resultStats = document.getElementById('result-stats');
  var finalBanner = document.getElementById('final-banner');
  var menuButton = document.getElementById('menu-button');
  var app = document.getElementById('app');

  var POINTS = [
    { id: 1, name: '左侧第一站位', x: -2.75, z: -4.80, ideal: 0.47, hint: '短按蓄力' },
    { id: 2, name: '左侧第二站位', x: -2.75, z: -3.90, ideal: 0.49, hint: '短按蓄力' },
    { id: 3, name: '左侧第三站位', x: -2.75, z: -3.00, ideal: 0.52, hint: '短按蓄力' },
    { id: 4, name: '左侧第四站位', x: -2.75, z: -2.10, ideal: 0.56, hint: '中短蓄力' },
    { id: 5, name: '左侧罚球线拐角', x: -2.75, z: -0.50, ideal: 0.64, hint: '中段蓄力' },
    { id: 6, name: '罚球线正面', x: 0, z: -0.35, ideal: 0.61, hint: '中短蓄力' },
    { id: 7, name: '右侧罚球线拐角', x: 2.75, z: -0.50, ideal: 0.64, hint: '中段蓄力' },
    { id: 8, name: '右侧第四站位', x: 2.75, z: -2.10, ideal: 0.56, hint: '中短蓄力' },
    { id: 9, name: '右侧第三站位', x: 2.75, z: -3.00, ideal: 0.52, hint: '短按蓄力' },
    { id: 10, name: '右侧第二站位', x: 2.75, z: -3.90, ideal: 0.49, hint: '短按蓄力' },
    { id: 11, name: '右侧第一站位', x: 2.75, z: -4.80, ideal: 0.47, hint: '短按蓄力' },
    { id: 12, name: '三分弧顶', x: 0, z: 2.15, ideal: 0.73, hint: '较长蓄力' },
    { id: 13, name: '中圈超远投', x: 0, z: 7.40, ideal: 0.84, hint: '长按蓄力' }
  ];
  var HOOP = { x: 0, y: 3.05, z: -5.05, radius: 0.225 };
  var GRAVITY = 9.8;
  var gl = null;
  var program = null;
  var locations = null;
  var meshes = {};
  var textures = {};
  var contextFailed = false;
  var running = true;
  var qualityLow = false;
  var coastScene = null;
  var showCoast = true;
  var coastLife = null;
  var coastMix = null, coastQuality = null;
  var coastSound = true;
  var crowdSound = true;
  var showCrowd = true;
  var crowdScene = null, crowdDirector = null;
  var coastOptions = {water:true,wind:true,birds:true,low:false};
  var lastTime = 0;
  var fpsFrames = [];
  var gameStarted = false;
  var transitioning = false;
  var pointIndex = 0;
  var score = 0;
  var streak = 0;
  var attempts = 0;
  var outcomes = [];
  var pressing = false;
  var pressStart = 0;
  var activePointer = null;
  var crouchAtlas = {columns: 5, rows: 6, lastFrame: 24, windupRow: 5};
  var chargePoseReady = false, victoryPoseReady = false;
  var charge = 0;
  var chargeDirection = 1;
  var aim = 0;
  var resolveAt = 0;
  var scoredThisShot = false;
  var rimTouched = false;
  var boardTouched = false;
  var lastRimContact = 0;
  var audio = null;
  var soundOn = true;
  var chargeVoice = null;
  var shotPresentation = null;
  var presentation = {
    takeoffMs: 155,
    airMs: 405,
    landingMs: 140,
    jumpHeight: .19,
    chargeFade: .03
  };
  var shotStartedAt = 0;
  var camera = { eye: [0, 6.3, 1.8], target: [0, 1.4, -3.3], fromEye: [0, 6.3, 1.8], fromTarget: [0, 1.4, -3.3], toEye: [0, 6.3, 1.8], toTarget: [0, 1.4, -3.3], start: 0, duration: 1 };
  var player = { x: POINTS[0].x, z: POINTS[0].z };
  var transitionState = null;
  var resolvedHit = false;
  var rimFinish = false;
  var rimGuided = false;
  var missReason = 'short';
  var missCounts = {short:0,long:0,rim:0,board:0,neck:0};
  var samplePool = {};
  var releaseAt = 0;
  var shotProfile = null;
  var rimContactCount = 0;
  var rimMotion = null;
  var lastHollowRimSound = 0;
  var neckTouched = false;
  var rimMotionAt = -10000;
  var netMotionAt = -10000;
  var followTarget = null;
  var runPhase = 0;
  var feedbackDefaults = {
    legacy: false, hitHold: 1050, missHold: 2300, recovery: 320,
    stepSpeed: 1.8, jogSpeed: 2.8, runSpeed: 3.8, sprintSpeed: 4.6,
    dribbleHz: 2.5, cameraLift: 1, voice: true, volume: .38, text: true,
    streakThreshold: 3, comebackThreshold: 3,
    swishChance: .75, hitChance: .35, rimChance: .5, missChance: .15,
    closeChance: .4, nextChance: .4
  };
  var feedbackSettings = Object.assign({},feedbackDefaults);
  var shotTrace = null, traceHistory = [], shotSequence = 0, transitionSequence = 0;
  var pointMisses = 0, swishStreak = 0, recentVoice = [], voiceMedia = {}, activeVoice = null;
  var pausedAt = 0, frameRequest = 0;
  var finalSettings=FinalShot.settings, round=FinalShot.create(POINTS.length);
  var finalEntry=null, victory=null, previewRound=false;
  var session=null, pauseRequested=false, scenePaused=false, product=null;
  var vibrationOn=true, preferredQuality='auto';
  function rules(){return session ? session.rules : FinalShot.modes.challenge;}
  function canShoot(){
    return gameStarted && !pauseRequested && !scenePaused && !document.hidden &&
      !victory && !transitioning && !ball.flying && !releaseAt && !resolveAt && !pressing &&
      !(product && product.blocksInput());
  }
  var lastFinalVoice='', lastEncourage=-Infinity, closeMisses=0;
  var extraVoices={};
  var voiceLines = {
    swish: 'Oh, perfect!', money: 'Wow, excellent!', nice_shot: 'Yeah, nice!', oh_yeah: "It's in!",
    so_close: 'So close!', come_on: 'Come on, come on!', on_fire: 'On fire!',
    finally: 'There it is!', next_up: "Let's go!", from_downtown: 'Excellent!',
    rim_in: "Oh, it's in!", rim_out: 'Oh, so close!',
    penultimate: 'What a shot! One more!', champion: "Yes! That's game!"
  };

  function trace(name, now) {
    if (shotTrace && shotTrace[name] === undefined) shotTrace[name] = now;
  }

  function smooth(t) { return t * t * (3 - 2 * t); }
  function turnBetween(from,to,t) {
    return from + Math.atan2(Math.sin(to-from),Math.cos(to-from))*t;
  }
  function facingHoop(p) { return Math.atan2(HOOP.x-p.x,HOOP.z-p.z); }
  var ball = { x: 0, y: 2.10, z: -1.6, vx: 0, vy: 0, vz: 0, radius: 0.12, flying: false, spin: 0, previousY: 2.10, trail: [], trailTick: 0 };

  function mark(name) {
    if (window.performance && typeof window.performance.mark === 'function') window.performance.mark('tool:' + name);
  }

  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function setStatus(text) { statusEl.textContent = text; }

  function updateHeight() { document.documentElement.style.setProperty('--app-height', window.innerHeight + 'px'); }

  function vec3Normalize(v) {
    var length = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
  }
  function vec3Cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function vec3Dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  function mat4Identity() { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
  function mat4Multiply(a, b) {
    var out = new Array(16);
    for (var c = 0; c < 4; c += 1) for (var r = 0; r < 4; r += 1) out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return out;
  }
  function mat4Translate(x, y, z) { var m = mat4Identity(); m[12] = x; m[13] = y; m[14] = z; return m; }
  function mat4Scale(x, y, z) { var m = mat4Identity(); m[0] = x; m[5] = y; m[10] = z; return m; }
  function mat4RotateX(a) { var c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; }
  function mat4RotateY(a) { var c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; }
  function mat4RotateZ(a) { var c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
  function mat4Perspective(fov, aspect, near, far) {
    var f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function mat4LookAt(eye, center, up) {
    var z = vec3Normalize([eye[0] - center[0], eye[1] - center[1], eye[2] - center[2]]);
    var x = vec3Normalize(vec3Cross(up, z));
    var y = vec3Cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -vec3Dot(x, eye), -vec3Dot(y, eye), -vec3Dot(z, eye), 1];
  }

  function createShader(type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  function createProgram() {
    var vertex = createShader(gl.VERTEX_SHADER, 'attribute vec3 aPosition;attribute vec3 aNormal;attribute vec2 aUV;uniform mat4 uMVP;uniform mat4 uModel;uniform vec4 uUVRect;uniform vec4 uBodyMotion;varying vec3 vNormal;varying vec3 vWorld;varying vec2 vUV;void main(){vec3 pose=aPosition;float hips=smoothstep(.13,.53,aUV.y);float shoulders=smoothstep(.43,.81,aUV.y);pose.x+=uBodyMotion.x*hips+uBodyMotion.y*shoulders;pose.y+=uBodyMotion.z*shoulders*aPosition.x-uBodyMotion.w*shoulders;vec4 world=uModel*vec4(pose,1.0);vWorld=world.xyz;vNormal=mat3(uModel)*aNormal;vUV=uUVRect.xy+aUV*uUVRect.zw;gl_Position=uMVP*vec4(pose,1.0);}');
    var fragment = createShader(gl.FRAGMENT_SHADER, 'precision mediump float;uniform vec4 uColor;uniform sampler2D uTexture;uniform float uUseTexture;uniform float uUnlit;uniform vec3 uFrameBlend;uniform vec3 uReleaseBlend;varying vec3 vNormal;varying vec3 vWorld;varying vec2 vUV;vec4 mixSprite(vec4 a,vec4 b,float t){float alpha=mix(a.a,b.a,t);return vec4(mix(a.rgb*a.a,b.rgb*b.a,t)/max(alpha,.001),alpha);}void main(){vec4 texel=texture2D(uTexture,vUV);if(uFrameBlend.z>0.0){texel=mixSprite(texel,texture2D(uTexture,vUV+uFrameBlend.xy),uFrameBlend.z);}if(uReleaseBlend.z>0.0){texel=mixSprite(texel,texture2D(uTexture,vUV+uReleaseBlend.xy),uReleaseBlend.z);}vec4 base=mix(uColor,texel*uColor,uUseTexture);if(base.a<.035)discard;vec3 n=normalize(vNormal);float lit=.42+max(dot(n,normalize(vec3(-.35,.9,.28))),0.0)*.58;lit=mix(lit,1.0,uUnlit);float fog=clamp((length(vWorld.xz)-13.0)/18.0,0.0,.46);vec3 color=mix(base.rgb*lit,vec3(.43,.76,.84),fog);gl_FragColor=vec4(color,base.a);}');
    var p = gl.createProgram();
    gl.attachShader(p, vertex); gl.attachShader(p, fragment); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  function createMesh(data, mode) {
    var mesh = { mode: mode || gl.TRIANGLES, count: data.indices.length };
    mesh.position = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, mesh.position); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.positions), gl.STATIC_DRAW);
    mesh.normal = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normal); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.normals), gl.STATIC_DRAW);
    mesh.uv = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uv); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.uvs), gl.STATIC_DRAW);
    mesh.index = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data.indices), gl.STATIC_DRAW);
    return mesh;
  }
  function boxData() {
    var p = [], n = [], u = [], ind = [], faces = [
      [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1],[0,0,1]], [[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1],[0,0,-1]],
      [[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1],[0,1,0]], [[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1],[0,-1,0]],
      [[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1],[1,0,0]], [[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1],[-1,0,0]]
    ];
    faces.forEach(function (f, j) { var base = j * 4; for (var i = 0; i < 4; i += 1) { p.push(f[i][0], f[i][1], f[i][2]); n.push(f[4][0], f[4][1], f[4][2]); u.push(i === 1 || i === 2 ? 1 : 0, i >= 2 ? 1 : 0); } ind.push(base,base+1,base+2,base,base+2,base+3); });
    return { positions:p,normals:n,uvs:u,indices:ind };
  }
  function planeData() { return { positions:[-1,0,-1,1,0,-1,1,0,1,-1,0,1], normals:[0,1,0,0,1,0,0,1,0,0,1,0], uvs:[0,0,6,0,6,12,0,12], indices:[0,2,1,0,3,2] }; }
  function billboardData(bottom, top) {
    var positions = [], normals = [], uvs = [], indices = [];
    var segments = 12;
    for (var i = 0; i <= segments; i += 1) {
      var t = mix(bottom,top,i / segments);
      positions.push(-1, 2*t, 0, 1, 2*t, 0);
      normals.push(0, 0, 1, 0, 0, 1);
      uvs.push(0, t, 1, t);
      if (i < segments) {
        var base = i * 2;
        indices.push(base, base+1, base+2, base+1, base+3, base+2);
      }
    }
    return {positions: positions, normals: normals, uvs: uvs, indices: indices};
  }
  function sphereData(rows, cols) {
    var p=[],n=[],u=[],ind=[];
    for(var y=0;y<=rows;y+=1){var v=y/rows,phi=v*Math.PI;for(var x=0;x<=cols;x+=1){var q=x/cols,theta=q*Math.PI*2,s=Math.sin(phi),px=s*Math.cos(theta),py=Math.cos(phi),pz=s*Math.sin(theta);p.push(px,py,pz);n.push(px,py,pz);u.push(q,1-v);}}
    for(var r=0;r<rows;r+=1)for(var c=0;c<cols;c+=1){var a=r*(cols+1)+c,b=a+cols+1;ind.push(a,a+1,b,b,a+1,b+1);}
    return {positions:p,normals:n,uvs:u,indices:ind};
  }
  function torusData(major, minor, seg, tube) {
    var p=[],n=[],u=[],ind=[];
    for(var i=0;i<=seg;i+=1){var a=i/seg*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a);for(var j=0;j<=tube;j+=1){var b=j/tube*Math.PI*2,cb=Math.cos(b),sb=Math.sin(b);p.push((major+minor*cb)*ca,minor*sb,(major+minor*cb)*sa);n.push(cb*ca,sb,cb*sa);u.push(i/seg,j/tube);}}
    for(var q=0;q<seg;q+=1)for(var k=0;k<tube;k+=1){var x=q*(tube+1)+k,z=x+tube+1;ind.push(x,z,x+1,z,z+1,x+1);}
    return {positions:p,normals:n,uvs:u,indices:ind};
  }
  function lineData() {
    var p=[],n=[],u=[],ind=[], strands=12, rings=5;
    for(var s=0;s<strands;s+=1){var a=s/strands*Math.PI*2;for(var r=0;r<rings;r+=1){var t=r/(rings-1),rad=mix(.22,.11,t),angle=a+(r%2)*Math.PI/strands;p.push(Math.cos(angle)*rad,-t*.44,Math.sin(angle)*rad);n.push(0,1,0);u.push(0,0);}}
    var idx=0;for(var s2=0;s2<strands;s2+=1){for(var r2=0;r2<rings-1;r2+=1){ind.push(s2*rings+r2,s2*rings+r2+1);idx+=2;}for(var r3=0;r3<rings;r3+=1){ind.push(s2*rings+r3,((s2+1)%strands)*rings+r3);idx+=2;}}
    return {positions:p,normals:n,uvs:u,indices:ind};
  }
  function curveData(radius,start,end,segments) {
    var p=[],n=[],u=[],ind=[];
    for(var i=0;i<=segments;i+=1){var a=mix(start,end,i/segments);p.push(Math.cos(a)*radius,0,Math.sin(a)*radius);n.push(0,1,0);u.push(0,0);if(i<segments)ind.push(i,i+1);}
    return {positions:p,normals:n,uvs:u,indices:ind};
  }

  function modelMatrix(position, scale, rotation) {
    var m = mat4Translate(position[0], position[1], position[2]);
    if (rotation) { if (rotation[1]) m = mat4Multiply(m, mat4RotateY(rotation[1])); if (rotation[0]) m = mat4Multiply(m, mat4RotateX(rotation[0])); if (rotation[2]) m = mat4Multiply(m, mat4RotateZ(rotation[2])); }
    return mat4Multiply(m, mat4Scale(scale[0], scale[1], scale[2]));
  }
  function draw(mesh, model, color, vp, useTexture, unlit, textureRef, uvRect, bodyMotion, frameBlend, releaseBlend) {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.position); gl.vertexAttribPointer(locations.position,3,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normal); gl.vertexAttribPointer(locations.normal,3,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uv); gl.vertexAttribPointer(locations.uv,2,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.index);
    gl.uniformMatrix4fv(locations.model,false,new Float32Array(model));
    gl.uniformMatrix4fv(locations.mvp,false,new Float32Array(mat4Multiply(vp,model)));
    gl.uniform4fv(locations.color,new Float32Array(color));
    gl.uniform4fv(locations.uvRect,new Float32Array(uvRect||[0,0,1,1]));
    gl.uniform4f(locations.bodyMotion, bodyMotion ? bodyMotion[0] : 0,
      bodyMotion ? bodyMotion[1] : 0, bodyMotion ? bodyMotion[2] : 0,
      bodyMotion && bodyMotion[3] || 0);
    gl.uniform3f(locations.frameBlend, frameBlend ? frameBlend[0] : 0,
      frameBlend ? frameBlend[1] : 0, frameBlend ? frameBlend[2] : 0);
    gl.uniform3f(locations.releaseBlend, releaseBlend ? releaseBlend[0] : 0,
      releaseBlend ? releaseBlend[1] : 0, releaseBlend ? releaseBlend[2] : 0);
    if(useTexture&&textureRef){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,textureRef);}
    gl.uniform1f(locations.useTexture,useTexture?1:0); gl.uniform1f(locations.unlit,unlit?1:0);
    gl.drawElements(mesh.mode,mesh.count,gl.UNSIGNED_SHORT,0);
  }

  function loadTexture(path,repeat,fallbackColor,onReady) {
    var texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(fallbackColor));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    var image=new Image();
    image.onload=function(){if(!gl||contextFailed)return;gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);if(onReady)onReady();};
    image.src=path;return texture;
  }
  function loadVictoryPose() {
    if(gl && !textures.victory) {
      textures.victory=loadTexture('assets/basketball-player-victory-v1.png',false,[0,0,0,0],
        function(){victoryPoseReady=true;});
    }
  }

  function makeFrostedGlass() {
    var size=64,pixels=new Uint8Array(size*size*4),seed=41;
    for(var y=0;y<size;y+=1)for(var x=0;x<size;x+=1){
      seed=(seed*1664525+1013904223)>>>0;
      var shade=218+Math.floor(21*y/(size-1))+(seed>>>28);
      var offset=(y*size+x)*4;
      pixels[offset]=shade;pixels[offset+1]=Math.min(255,shade+7);
      pixels[offset+2]=Math.min(255,shade+11);pixels[offset+3]=255;
    }
    var texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    return texture;
  }

  function loadTextures() {
    textures.board=makeFrostedGlass();
    textures.court=loadTexture('assets/seaside-court-surface-mobile-v1.png',true,[31,184,197,255]);
    textures.ball=loadTexture('assets/basketball-leather-mobile-v1.png',true,[220,92,24,255]);
    textures.reactions=loadTexture('assets/basketball-player-reactions-v1.png',false,[0,0,0,0]);
    textures.crouch=loadTexture('assets/basketball-player-charge-v1.webp',false,[0,0,0,0],
      function() { chargePoseReady = true; });
    textures.player=loadTexture('assets/basketball-player-actions-v3.png',false,[0,0,0,0]);
  }

  function initGL() {
    try { gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'default'})||canvas.getContext('experimental-webgl'); if(!gl)throw new Error('WebGL unavailable');
      program=createProgram();gl.useProgram(program);
      locations={position:gl.getAttribLocation(program,'aPosition'),normal:gl.getAttribLocation(program,'aNormal'),uv:gl.getAttribLocation(program,'aUV'),mvp:gl.getUniformLocation(program,'uMVP'),model:gl.getUniformLocation(program,'uModel'),color:gl.getUniformLocation(program,'uColor'),uvRect:gl.getUniformLocation(program,'uUVRect'),bodyMotion:gl.getUniformLocation(program,'uBodyMotion'),frameBlend:gl.getUniformLocation(program,'uFrameBlend'),releaseBlend:gl.getUniformLocation(program,'uReleaseBlend'),texture:gl.getUniformLocation(program,'uTexture'),useTexture:gl.getUniformLocation(program,'uUseTexture'),unlit:gl.getUniformLocation(program,'uUnlit')};
      gl.enableVertexAttribArray(locations.position);gl.enableVertexAttribArray(locations.normal);gl.enableVertexAttribArray(locations.uv);gl.uniform1i(locations.texture,0);
      meshes.box=createMesh(boxData());meshes.plane=createMesh(planeData());meshes.billboard=createMesh(billboardData(0,1));meshes.legs=createMesh(billboardData(0,.42));meshes.torso=createMesh(billboardData(.42,1));meshes.sphere=createMesh(sphereData(qualityLow?14:20,qualityLow?18:26));meshes.arc=createMesh(torusData(1,.008,qualityLow?32:48,5));meshes.threeArc=createMesh(curveData(6.75,Math.acos(6.60/6.75),Math.PI-Math.acos(6.60/6.75),qualityLow?34:56),gl.LINES);meshes.rim=createMesh(torusData(HOOP.radius,.019,qualityLow?24:36,qualityLow?6:8));meshes.seam=createMesh(torusData(1,.018,24,5));meshes.net=createMesh(lineData(),gl.LINES);
      try {
        var coastalQualityLow=(navigator.deviceMemory && navigator.deviceMemory<=2) ||
          (navigator.hardwareConcurrency && navigator.hardwareConcurrency<=4);
        coastMix=CoastMix.create(function(){return audio;});
        coastQuality=CoastQuality.create(Boolean(coastalQualityLow));
        coastScene=CoastScene.create(gl,createShader,coastalQualityLow);
        coastLife=CoastLife.create(coastalQualityLow,coastMix);
        setRenderQuality(coastQuality.low());
        coastSoundButton.hidden=false;
      } catch (error) {
        console.warn('Coast scenery unavailable:',error);
      }
      if(coastScene){
        try{
          crowdScene=CrowdScene.create(gl,createShader,coastalQualityLow);
          crowdDirector=CrowdDirector.create(crowdScene.count,coastMix);
          crowdSoundButton.hidden=false;
        }catch(error){
          console.warn('Spectators unavailable:',error);
        }
      }
      loadTextures();gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.clearColor(.48,.82,.88,1);mark('core-ready');
    } catch(error){contextFailed=true;fallback.hidden=false;intro.hidden=true;playUI.classList.add('disabled');return false;}
    return true;
  }

  function setRenderQuality(low){
    qualityLow=low;
    coastOptions.low=low;
    qualityLabel.textContent=low?'流畅画质':'标准画质';
  }

  function resize() {
    if(!gl)return;var w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight),cap=qualityLow?.85:1.5,max=qualityLow?800000:1900000,scale=Math.min(window.devicePixelRatio||1,cap,Math.sqrt(max/(w*h)));
    var width=Math.max(1,Math.floor(w*scale)),height=Math.max(1,Math.floor(h*scale));if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}gl.viewport(0,0,width,height);
  }

  function render() {
    if(!gl||contextFailed)return;resize();
    var coastal=coastScene && coastLife && showCoast;
    if (coastal) gl.clearColor(.73,.86,.87,1);
    else gl.clearColor(.48,.82,.88,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    var desired=camera.target.slice();if(ball.flying && !victory){desired[0]=mix(desired[0],ball.x,.18);desired[1]=mix(desired[1],ball.y,.22);desired[2]=mix(desired[2],ball.z,.12);}if(!followTarget)followTarget=desired.slice();for(var q=0;q<3;q+=1)followTarget[q]=mix(followTarget[q],desired[q],.10);var renderTarget=followTarget;
    var projection=mat4Perspective(Math.PI/3.15,canvas.width/canvas.height,.08,70),view=mat4LookAt(camera.eye,renderTarget,[0,1,0]),vp=mat4Multiply(projection,view);
    if (coastal) {
      var coastProjection=mat4Perspective(Math.PI/3.15,canvas.width/canvas.height,.08,140);
      var stageTime=performance.now();
      var voiceAudible=activeVoice && !activeVoice.paused && !activeVoice.ended;
      var phase=pressing?'charge':releaseAt?'release':ball.flying&&!resolveAt?'flight':'idle';
      var ambientMix=coastMix.update(stageTime,phase,voiceAudible,finalPhase());
      var atmosphere=coastLife.update(stageTime,ambientMix);
      var environmentVP=mat4Multiply(coastProjection,view);
      coastScene.draw(environmentVP,atmosphere,coastOptions);
      if(crowdScene && crowdDirector && showCrowd){
        var inFlight=gameStarted && !resolveAt && (releaseAt || ball.flying);
        var focusMode=!result.hidden?'result':pressing?'charge':inFlight?'flight':'relaxed';
        var crowd=crowdDirector.update(stageTime,focusMode,pointIndex/(POINTS.length-1),ambientMix);
        crowdScene.draw(environmentVP,crowd,inFlight && ball.flying?ball.x:player.x,
          inFlight && ball.flying?ball.z:player.z,qualityLow?8:crowdScene.count);
      }
      // Foreground always uses the original depth range and is immune to scenery occlusion.
      gl.clear(gl.DEPTH_BUFFER_BIT);
    }
    gl.useProgram(program);
    gl.enableVertexAttribArray(locations.position);
    gl.enableVertexAttribArray(locations.normal);
    gl.enableVertexAttribArray(locations.uv);
    if (!coastal) {
      gl.disable(gl.CULL_FACE);
      draw(meshes.plane,modelMatrix([0,4.3,-13],[18,1,5.2],[Math.PI/2,0,0]),[.20,.66,.79,1],vp,false,true);
      gl.enable(gl.CULL_FACE);
      draw(meshes.plane,modelMatrix([0,-.065,-7.75],[8,1,1.15]),[.24,.72,.79,1],vp,false,true);
    }
    draw(meshes.plane,modelMatrix([0,-.055,.40],[7.50,1,7.00]),[.92,1,1,1],vp,true,true,textures.court,[0,0,1,1]);
    draw(meshes.plane,modelMatrix([0,-.035,-3.70],[2.45,1,2.90]),[.20,.63,.78,1],vp,false,true);
    drawCourtLines(vp);
    draw(meshes.box,modelMatrix([0,1.65,-7.22],[.10,1.65,.10]),[.10,.32,.39,1],vp,false,false);
    draw(meshes.box,modelMatrix([0,.12,-7.22],[1.02,.12,.66]),[.08,.27,.34,1],vp,false,false);
    draw(meshes.box,modelMatrix([0,1.69,-7.11],[.076,1.53,.009]),[.21,.45,.52,1],vp,false,false);
    draw(meshes.box,modelMatrix([0,.242,-7.22],[1.0,.013,.63]),[.19,.40,.47,1],vp,false,false);
    draw(meshes.box,modelMatrix([0,3.48,-6.35],[.075,.075,.90],[-.56,0,0]),[.12,.38,.44,1],vp,false,false);
    draw(meshes.box,modelMatrix([-.47,3.63,-5.90],[.04,.04,.48],[-.56,0,0]),[.12,.38,.44,1],vp,false,false);
    draw(meshes.box,modelMatrix([.47,3.63,-5.90],[.04,.04,.48],[-.56,0,0]),[.12,.38,.44,1],vp,false,false);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);draw(meshes.box,modelMatrix([0,3.425,-5.50],[.90,.525,.035]),[.89,.96,1,.79],vp,true,true,textures.board);gl.depthMask(true);gl.disable(gl.BLEND);
    draw(meshes.box,modelMatrix([0,3.95,-5.455],[.90,.026,.026]),[.96,1,1,1],vp,false,true);draw(meshes.box,modelMatrix([0,2.90,-5.455],[.90,.026,.026]),[.96,1,1,1],vp,false,true);draw(meshes.box,modelMatrix([-.878,3.425,-5.455],[.026,.525,.026]),[.96,1,1,1],vp,false,true);draw(meshes.box,modelMatrix([.878,3.425,-5.455],[.026,.525,.026]),[.96,1,1,1],vp,false,true);
    draw(meshes.box,modelMatrix([0,3.55,-5.41],[.30,.023,.02]),[.94,.98,1,1],vp,false,true);draw(meshes.box,modelMatrix([0,3.10,-5.41],[.30,.023,.02]),[.94,.98,1,1],vp,false,true);draw(meshes.box,modelMatrix([-.282,3.325,-5.41],[.023,.225,.02]),[.94,.98,1,1],vp,false,true);draw(meshes.box,modelMatrix([.282,3.325,-5.41],[.023,.225,.02]),[.94,.98,1,1],vp,false,true);
    draw(meshes.box,modelMatrix([0,HOOP.y,-5.37],[.045,.025,.095]),[.22,.29,.30,1],vp,false,false);
    draw(meshes.rim,modelMatrix([HOOP.x,HOOP.y+Math.sin((performance.now()-rimMotionAt)*.055)*Math.exp(-(performance.now()-rimMotionAt)/180)*.016,HOOP.z],[1,1,1]),[1,.22,.045,1],vp,false,false);
    gl.disable(gl.CULL_FACE);draw(meshes.net,modelMatrix([HOOP.x+Math.sin((performance.now()-netMotionAt)*.026)*Math.exp(-(performance.now()-netMotionAt)/290)*.045,HOOP.y-.02,HOOP.z],[1,1+Math.sin((performance.now()-netMotionAt)*.018)*Math.exp(-(performance.now()-netMotionAt)/330)*.18,1]),[1,.995,.95,1],vp,false,true);gl.enable(gl.CULL_FACE);
    renderPlayerSprite(player,vp,performance.now());
    if(transitionState && transitionState.dribble && transitionState.moving) drawDribbleBall(vp,transitionState);
    if(ball.flying){var viewDistance=Math.sqrt(Math.pow(ball.x-camera.eye[0],2)+Math.pow(ball.y-camera.eye[1],2)+Math.pow(ball.z-camera.eye[2],2)),visualRadius=Math.max(ball.radius,viewDistance*Math.tan(Math.PI/6.30)*7/canvas.clientHeight),bm=modelMatrix([ball.x,ball.y,ball.z],[visualRadius,visualRadius,visualRadius],[ball.spin*.35,ball.spin,ball.spin*.18]);draw(meshes.sphere,bm,[1,.31,.035,1],vp,false,false);draw(meshes.seam,mat4Multiply(bm,mat4RotateX(Math.PI/2)),[.045,.03,.02,1],vp,false,true);draw(meshes.seam,mat4Multiply(bm,mat4RotateZ(Math.PI/2)),[.045,.03,.02,1],vp,false,true);draw(meshes.seam,mat4Multiply(bm,mat4RotateY(Math.PI/2)),[.045,.03,.02,1],vp,false,true);}
  }

  function drawCourtLines(vp) {
    var white=[.93,1,1,1];
    draw(meshes.box,modelMatrix([-7.45,.014,.40],[.025,.014,7.00]),white,vp,false,true);draw(meshes.box,modelMatrix([7.45,.014,.40],[.025,.014,7.00]),white,vp,false,true);
    draw(meshes.box,modelMatrix([0,.014,-6.60],[7.45,.014,.025]),white,vp,false,true);draw(meshes.box,modelMatrix([0,.014,7.40],[7.45,.014,.025]),white,vp,false,true);
    draw(meshes.box,modelMatrix([-2.45,.016,-3.70],[.025,.016,2.90]),white,vp,false,true);draw(meshes.box,modelMatrix([2.45,.016,-3.70],[.025,.016,2.90]),white,vp,false,true);draw(meshes.box,modelMatrix([0,.016,-.80],[2.45,.016,.025]),white,vp,false,true);
    draw(meshes.arc,modelMatrix([0,.019,-.80],[1.80,1,1.80]),white,vp,false,true);
    draw(meshes.threeArc,modelMatrix([0,.020,-5.05],[1,1,1]),white,vp,false,true);
    draw(meshes.box,modelMatrix([-6.60,.018,-5.77],[.025,.014,.83]),white,vp,false,true);draw(meshes.box,modelMatrix([6.60,.018,-5.77],[.025,.014,.83]),white,vp,false,true);
    draw(meshes.arc,modelMatrix([0,.019,7.40],[1.80,1,1.80]),white,vp,false,true);
    [-4.80,-3.90,-3.00,-2.10].forEach(function(z){draw(meshes.box,modelMatrix([-2.62,.020,z],[.17,.014,.018]),white,vp,false,true);draw(meshes.box,modelMatrix([2.62,.020,z],[.17,.014,.018]),white,vp,false,true);});
  }

  function celebrationPose(age) {
    var jump=clamp((age-100)/410,0,1);
    var airborne=4*jump*(1-jump);
    var lift=smooth(clamp(age/190,0,1))*(1-smooth(clamp((age-455)/220,0,1)));
    var pump=Math.sin(age*.009);
    return {height:airborne*.19,raise:lift,yaw:Math.sin(age*.004)*.15,
      motion:[pump*.045,0,pump*.055,.11*airborne-.10*Math.max(0,pump)*(1-airborne)]};
  }

  function drawVictoryPlayer(p,vp,now) {
    var age=Math.max(0,now-victory.poseAt);
    var jump=clamp((age-240)/600,0,1);
    var lift=4*jump*(1-jump);
    var pivot=smooth(clamp((age-600)/630,0,1));
    var open=smooth(clamp((age-1130)/690,0,1));
    var settle=smooth(clamp((age-840)/370,0,1));
    var frame=age<240?0:age<680?1:age<1130?2:3;
    var next=frame===3?3:frame+1;
    var blend=frame===0?smooth(clamp((age-105)/135,0,1)):
      frame===1?smooth(clamp((age-490)/190,0,1)):frame===2?open:1;
    if(frame===3 && open<1){frame=2;blend=open;}
    var cellX=(frame%2)*.5,cellY=frame<2?.5:0;
    var dx=camera.eye[0]-p.x,dz=camera.eye[2]-p.z;
    var yaw=Math.atan2(dx,dz)-Math.sin(Math.PI*pivot)*.30;
    var anticipation=Math.sin(Math.PI*smooth(clamp(age/240,0,1)));
    var landing=Math.sin(Math.PI*settle);
    var breathing=open*Math.sin(age*.0029)*.012;
    var body=[-.028*anticipation+.035*pivot,0,-.045*landing,
      .09*lift-.11*anticipation-.13*landing+breathing];
    var pose=modelMatrix([p.x+.07*pivot,-.085+.48*lift,p.z],[.94,1.04,1],[0,yaw,0]);
    var fade=smooth(clamp(age/130,0,1));
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);gl.disable(gl.CULL_FACE);
    if(fade<1 || !victoryPoseReady){
      var fallbackPose=modelMatrix([p.x,.015+.36*lift,p.z],[.64,1.02,1],[0,yaw,0]);
      draw(meshes.billboard,fallbackPose,[1,1,1,victoryPoseReady?1-fade:1],vp,true,true,textures.reactions,
        [0,0,1/3,1/2],body,[2/3,1/2,lift]);
    }
    if(victoryPoseReady){
      draw(meshes.billboard,pose,[1,1,1,fade],vp,true,true,textures.victory,[cellX,cellY,.5,.5],
        body,[(next%2)*.5-cellX,(next<2?.5:0)-cellY,blend]);
    }
    gl.enable(gl.CULL_FACE);gl.depthMask(true);gl.disable(gl.BLEND);
  }

  function renderPlayerSprite(p,vp,now) {
    if(victory && victory.poseAt && now>=victory.poseAt){
      drawVictoryPlayer(p,vp,now);
      return;
    }
    var row = 0, col = 0, jump = 0, depth = null, held = 0, tension = 0;
    var bodyMotion, frameBlend, releaseBlend, look, releaseAge = 0;
    var atlas = textures.player, columns = 4, rows = 4;
    var action = shotPresentation;
    var celebration = null;
    var motion = transitionState;
    if (transitioning && transitionState && transitionState.moving) {
      row = 3;
      col = Math.floor(runPhase) % 4;
      if (!motion.legacy) {
        jump = Math.abs(Math.sin(runPhase * Math.PI / 2)) * .035 * motion.stride;
        bodyMotion = [Math.sin(runPhase * Math.PI / 2)*.042*motion.stride,0,0,0];
      }
    } else if (pressing) {
      held = Math.max(0, now - pressStart) / 1000;
      look = chargeLook;
      depth = look ? look.depth : 1 - Math.pow(1 - charge, 1.55);
      tension = depth;
    } else if (action) {
      var age = now - shotStartedAt;
      var air = clamp((age - presentation.takeoffMs) / presentation.airMs, 0, 1);
      jump = 4 * air * (1 - air) * presentation.jumpHeight;
      if (releaseAt && age < 75) {
        var extension = 1 - clamp(age / 75, 0, 1);
        look = action.look;
        releaseAge = Math.max(0, age);
        depth = look && chargePoseReady ? look.depth : (1 - Math.pow(1 - action.charge, 1.55)) * extension;
        tension = depth * extension;
        held = action.held + Math.max(0, age) / 1000;
      } else if (releaseAt || air < 1) {
        row = 2;
        col = releaseAt ? (age < presentation.takeoffMs ? 0 : 1) : 3;
      } else {
        atlas = textures.reactions;
        columns = 3;
        rows = 2;
        col = action.landedAt && now - action.landedAt >= presentation.landingMs ? 1 : 0;
        if (action.reactionAt && (now - action.reactionAt < action.duration || action.recoveryAt) &&
            (!action.recoveryAt || now < action.recoveryAt + action.recoveryMs)) {
          row = action.reaction === 'swish' ? 0 : 1;
          col = {swish: 2, hit: 0, rim: 1, miss: 2}[action.reaction];
          if (action.celebration) {
            celebration=celebrationPose(now-action.reactionAt);
            row=1;col=0;
            jump=celebration.height;
            bodyMotion=celebration.motion;
          }
        }
      }
    }
    if (!pressing && !action && !motion && chargePoseReady) depth = 0;
    var dx=camera.eye[0]-p.x,dz=camera.eye[2]-p.z,yaw=Math.atan2(dx,dz);
    var directionX=HOOP.x-p.x,directionZ=HOOP.z-p.z;
    if (motion && !motion.legacy) {
      directionX=Math.sin(motion.facing);directionZ=Math.cos(motion.facing);
    } else if (motion && motion.moving) {
      directionX=motion.toX-motion.fromX;directionZ=motion.toZ-motion.fromZ;
    }
    var screenRight=directionX*Math.cos(yaw)-directionZ*Math.sin(yaw),flip=screenRight<-.05;
    if (depth !== null) {
      if (look) {
        var swayPhase = held * chargeSettings.swayHz * 2 * Math.PI;
        var settle = 1 - clamp(releaseAge / 52, 0, 1);
        var sway = look.sway * settle * settle;
        var shoulder = Math.sin(swayPhase - .5);
        var brace = Math.sin(look.phase + releaseAge / 1000 * look.pulse * 2 * Math.PI) *
          look.tremor * settle * settle;
        var rebound = releaseAge > 0 ? Math.sin(Math.PI * clamp(releaseAge / 75, 0, 1)) : 0;
        bodyMotion = [Math.sin(swayPhase) * sway * 1.35, shoulder * sway * .65 + brace * .006,
          shoulder * sway * .43, 2 * (look.extraDepth * settle * settle + look.compression * (settle * settle - .27 * rebound))];
      } else {
        var shift = Math.sin(held * 7.5);
        var shoulderShift = Math.sin(held * 7.5 - .45);
        bodyMotion = [shift * .075 * tension,
          shoulderShift * .046 * tension + Math.sin(held * 32) * tension * tension * .008,
          shoulderShift * .035 * tension];
      }
      if (chargePoseReady) {
        atlas = textures.crouch;
        columns = crouchAtlas.columns;
        rows = crouchAtlas.rows;
        var frame = depth * crouchAtlas.lastFrame;
        var first = Math.floor(frame);
        var next = Math.min(first + 1, crouchAtlas.lastFrame);
        row = Math.floor(first / columns);
        col = first % columns;
        frameBlend = [(next % columns - col) / columns,
          (row - Math.floor(next / columns)) / rows, frame - first];
        if (releaseAge > 0 && look) {
          var extensionBlend = clamp(releaseAge / 75, 0, 1);
          releaseBlend = [-col / columns, (row - crouchAtlas.windupRow) / rows,
            1 - Math.pow(1 - extensionBlend, 2)];
        }
      } else {
        row = 1;
        col = Math.round(depth * 3);
      }
    }
    var cellWidth = 1 / columns, cellHeight = 1 / rows;
    if (motion && motion.moving && !motion.legacy) {
      var nextColumn=(col+1)%4;
      frameBlend=[(nextColumn-col)*cellWidth,0,smooth(runPhase%1)];
      if (!motion.dribble) {
        releaseBlend=[-col*cellWidth,3*cellHeight,1-motion.stride];
      }
    }
    if (flip && motion && motion.moving && !motion.legacy) {
      frameBlend[0]*=-1;
      if (releaseBlend) releaseBlend[0]*=-1;
    }
    if (celebration) frameBlend=[(flip?-2:2)*cellWidth,cellHeight,celebration.raise];
    var uv = [(col + (flip ? 1 : 0)) * cellWidth, 1 - (row + 1) * cellHeight,
      flip ? -cellWidth : cellWidth, cellHeight];
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.disable(gl.CULL_FACE);
    var turn = motion && !motion.legacy ? Math.sin(motion.facing-yaw)*motion.turnWeight : 0;
    var pose = modelMatrix([p.x,.015+jump,p.z],[.64*(1-.12*Math.abs(turn)),1.02,1],[0,yaw+.24*turn+(celebration?celebration.yaw:0),0]);
    var readyUV = chargePoseReady ?
      [flip ? .2 : 0,5/6,flip ? -.2 : .2,1/6] :
      [flip ? .25 : 0,.75,flip ? -.25 : .25,.25];
    var readyAtlas = chargePoseReady ? textures.crouch : textures.player;
    if (motion && motion.dribble && motion.moving) {
      draw(meshes.legs,pose,[1,1,1,1],vp,true,true,atlas,uv,bodyMotion,frameBlend);
      var reach = Math.sin(Math.PI*motion.dribblePhase);
      var upperUV = [(1+(flip?1:0))/3,.5,(flip?-1:1)/3,.5];
      draw(meshes.torso,pose,[1,1,1,1],vp,true,true,textures.reactions,upperUV,
        [(flip?-1:1)*reach*.095,0,0,reach*.1]);
    } else if (action && action.recoveryAt) {
      var blend = smooth(clamp((now-action.recoveryAt)/action.recoveryMs,0,1));
      var neutralUV = [(1+(flip?1:0))/3,.5,(flip?-1:1)/3,.5];
      if (blend<.48) {
        var settle = smooth(blend/.48);
        draw(meshes.billboard,pose,[1,1,1,1],vp,true,true,atlas,uv,null,
          [neutralUV[0]-uv[0],neutralUV[1]-uv[1],settle]);
      } else {
        var gather = smooth((blend-.48)/.52);
        draw(meshes.billboard,pose,[1,1,1,1-gather],vp,true,true,textures.reactions,neutralUV);
        draw(meshes.billboard,pose,[1,1,1,gather],vp,true,true,readyAtlas,readyUV);
      }
    } else if (motion && !motion.legacy && motion.gather>0) {
      var settlePose=smooth(motion.gather);
      draw(meshes.billboard,pose,[1,1,1,1-settlePose],vp,true,true,atlas,uv);
      draw(meshes.billboard,pose,[1,1,1,settlePose],vp,true,true,readyAtlas,readyUV);
    } else {
      draw(meshes.billboard,pose,[1,1,1,1],vp,true,true,atlas,uv,bodyMotion,frameBlend,releaseBlend);
    }
    gl.enable(gl.CULL_FACE);gl.depthMask(true);gl.disable(gl.BLEND);
  }

  function pointDistance(p) { var dx=p.x-HOOP.x,dz=p.z-HOOP.z;return Math.sqrt(dx*dx+dz*dz); }
  function cameraForPoint(p) {
    var away=vec3Normalize([p.x-HOOP.x,0,p.z-HOOP.z]),distance=pointDistance(p),back=clamp(4.8+distance*.31,5.2,8.8),height=clamp(5.9+distance*.21,6.2,8.8);
    var close = 1 - clamp((distance - 4.5) / 7, 0, 1);
    var side = p.x > 0 ? -1 : 1;
    return {
      eye: [p.x + away[0]*(back-.8*close) - away[2]*side*.85,
        height-1.25*close, p.z + away[2]*(back-.8*close) + away[0]*side*.85],
      target: [mix(p.x,HOOP.x,.45),1.65,mix(p.z,HOOP.z,.45)]
    };
  }
  function setCameraTarget(p,instant) {
    var next=cameraForPoint(p),now=performance.now();
    if(instant){followTarget=null;player.x=p.x;player.z=p.z;camera.eye=next.eye.slice();camera.target=next.target.slice();camera.fromEye=next.eye.slice();camera.fromTarget=next.target.slice();camera.toEye=next.eye.slice();camera.toTarget=next.target.slice();camera.start=now-1;camera.duration=1;transitionState=null;transitioning=false;return;}
    var dx=p.x-player.x,dz=p.z-player.z,route=Math.hypot(dx,dz);
    var settings=feedbackSettings;
    var speed=route<=1?settings.stepSpeed:route<=3?settings.jogSpeed:route<=6?settings.runSpeed:settings.sprintSpeed;
    var ramp=Math.min(.24,route/speed);
    var travelMs=(route/speed+ramp)*1000;
    var legacy=settings.legacy;
    var duration=legacy?clamp(1150+route*115,1250,2300):travelMs+440;
    transitionState={
      id:++transitionSequence,start:now,duration:duration,legacy:legacy,
      fromX:player.x,fromZ:player.z,toX:p.x,toZ:p.z,route:route,
      fromFacing:facingHoop(player),toFacing:facingHoop(p),pathFacing:Math.atan2(dx,dz),
      facing:facingHoop(player),speed:speed,ramp:ramp,travelMs:travelMs,
      dribble:!legacy && route>1,cycles:Math.max(1,Math.round(travelMs*settings.dribbleHz/1000)),
      startEye:camera.eye.slice(),startTarget:camera.target.slice(),
      finalEye:next.eye,finalTarget:next.target,lift:settings.cameraLift,step:0,bounce:0
    };
    runPhase=0;
    if (shotTrace) {
      shotTrace.transitionId=transitionState.id;
      shotTrace.targetPoint=p.id;
    }
    trace('moveStart',now);
    transitioning=true;
  }

  function travelled(st, seconds) {
    var end=st.travelMs/1000, ramp=st.ramp;
    if (seconds<ramp) return st.speed*seconds*seconds/(2*ramp);
    if (seconds>end-ramp) return st.route-st.speed*Math.pow(end-seconds,2)/(2*ramp);
    return st.speed*(seconds-ramp/2);
  }

  function updateCamera(now) {
    if (!transitionState) return;
    var st=transitionState,age=now-st.start,t=clamp(age/st.duration,0,1);
    var travel=st.legacy?clamp((t-.20)/.60,0,1):clamp((age-220)/st.travelMs,0,1);
    var u=st.legacy?ease(travel):travelled(st,travel*st.travelMs/1000)/st.route;
    player.x=mix(st.fromX,st.toX,u);player.z=mix(st.fromZ,st.toZ,u);
    st.moving=travel>0&&travel<1;
    runPhase=u*st.route*4.8;
    if (!st.legacy) {
      var align=smooth(clamp((age-(220+st.travelMs-125))/345,0,1));
      st.facing=turnBetween(turnBetween(st.fromFacing,st.pathFacing,smooth(clamp(age/220,0,1))),st.toFacing,align);
      st.turnWeight=smooth(clamp(age/220,0,1))*(1-align);
      st.stride=clamp(Math.min(travel,1-travel)*st.travelMs/180,0,1);
      var phase=travel*st.cycles;
      st.dribblePhase=phase%1;
      var step=Math.floor((runPhase+1)/2);
      var bounce=Math.floor(phase+.5);
      if (st.moving && step>st.step) playMotionSound('step');
      if (st.moving && st.dribble && bounce>st.bounce) sample('bounce',.23,1);
      st.step=step;
      st.bounce=bounce;
    }
    st.gather=clamp((age-220-st.travelMs)/220,0,1);
    if (travel>=1) trace('moveEnd',now);
    var e=st.legacy?ease(t):.76*u+.24*smooth(t);
    var lift=Math.pow(Math.sin(Math.PI*t),2);
    for(var i=0;i<3;i+=1){camera.eye[i]=mix(st.startEye[i],st.finalEye[i],e);camera.target[i]=mix(st.startTarget[i],st.finalTarget[i],e);}
    camera.eye[1]+=lift*clamp(.65+st.route*.14,.7,2.0)*st.lift;
    if (t>=1) {
      player.x=st.toX;player.z=st.toZ;camera.eye=st.finalEye;camera.target=st.finalTarget;
      transitionState=null;transitioning=false;
      readyForShot(now,'准备投篮');
    }
  }

  function drawDribbleBall(vp, st) {
    var phase=st.dribblePhase;
    var height=1-Math.pow(1-Math.abs(2*phase-1),2);
    var yaw=Math.atan2(camera.eye[0]-player.x,camera.eye[2]-player.z);
    var side=Math.sin(st.facing-yaw)<-.05?-1:1;
    var offset=side*(.27+.11*(1-height));
    var radius=ball.radius;
    var model=modelMatrix([player.x+Math.cos(yaw)*offset+Math.sin(yaw)*.12,
      mix(radius,1.17,height),player.z-Math.sin(yaw)*offset+Math.cos(yaw)*.12],
      [radius,radius,radius],[0,phase*.8,phase*1.3]);
    draw(meshes.sphere,model,[1,.31,.035,1],vp,false,false);
    draw(meshes.seam,mat4Multiply(model,mat4RotateX(Math.PI/2)),[.045,.03,.02,1],vp,false,true);
    draw(meshes.seam,mat4Multiply(model,mat4RotateY(Math.PI/2)),[.045,.03,.02,1],vp,false,true);
  }

  function readyForShot(now, status) {
    if (!gameStarted || ball.flying || releaseAt || transitioning) return;
    trace('ballReady',now);
    trace('cameraSettled',now);
    trace('readyAt',now);
    playUI.classList.remove('disabled');
    setStatus(status);
  }

  function resetBall() {
    rimMotion={contacts:0,angle:null,arc:0,nearTime:0,maxArc:0,playedArc:0};
    lastHollowRimSound=0;
    shotPresentation = null;
    var p=POINTS[pointIndex],toward=vec3Normalize([HOOP.x-p.x,0,HOOP.z-p.z]);ball.x=p.x+toward[0]*.42;ball.y=2.26;ball.z=p.z+toward[2]*.42;ball.vx=0;ball.vy=0;ball.vz=0;ball.flying=false;releaseAt=0;ball.spin=0;ball.lastBoardSound=0;ball.omega=[0,0,0];ball.previousY=ball.y;ball.trail=[];ball.trailTick=0;scoredThisShot=false;rimTouched=false;boardTouched=false;lastRimContact=0;resolveAt=0;resolvedHit=false;rimFinish=false;rimGuided=false;charge=0;chargeDirection=1;rimContactCount=0;neckTouched=false;shotProfile=null;updateChargeUI();
  }
  function updateChargeUI() {
    if (!session || !rules().powerMeter || !session.meter) return;
    if(product)product.charge(charge,pressing);
  }
  function updatePointUI() {
    updateChargeUI();
    if(product)product.point(pointIndex,pointDistance(POINTS[pointIndex]).toFixed(1));
  }
  function showDistanceTransition(p) {
    var distance=pointDistance(p).toFixed(1);distanceTransitionCopy.textContent='距离 '+distance+' 米';distanceTransition.classList.remove('show');void distanceTransition.offsetWidth;distanceTransition.classList.add('show');
  }

  function unlockAudio() {
    prepareSamples();if(audio){if(audio.state!=='running')audio.resume().catch(function(){});return;}var Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx){soundOn=false;soundButton.classList.add('off');soundButton.textContent='静';return;}try{audio=new Ctx();if(audio.state==='suspended')audio.resume().catch(function(){});}catch(error){audio=null;soundOn=false;soundButton.classList.add('off');}
  }
  function tone(kind) {
    if(!soundOn)return;unlockAudio();if(!audio)return;var now=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();osc.connect(gain);gain.connect(audio.destination);var f=kind==='tap'?420:kind==='score'?690:kind==='miss'?150:260;osc.type=kind==='miss'?'sawtooth':'sine';osc.frequency.setValueAtTime(f,now);if(kind==='score')osc.frequency.exponentialRampToValueAtTime(1040,now+.18);else osc.frequency.exponentialRampToValueAtTime(Math.max(80,f*.72),now+.12);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(kind==='tap'?.07:.11,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+(kind==='score'?.28:.16));osc.start(now);osc.stop(now+(kind==='score'?.3:.18));
  }
  function connectSpatial(node,gain,pan) {
    node.connect(gain);if(typeof audio.createStereoPanner==='function'){var panner=audio.createStereoPanner();panner.pan.value=clamp(pan,-1,1);gain.connect(panner);panner.connect(audio.destination);}else gain.connect(audio.destination);
  }
  function noiseSource(duration) {
    var frames=Math.max(1,Math.floor(audio.sampleRate*duration)),buffer=audio.createBuffer(1,frames,audio.sampleRate),data=buffer.getChannelData(0);for(var i=0;i<frames;i+=1)data[i]=Math.random()*2-1;var source=audio.createBufferSource();source.buffer=buffer;return source;
  }
  function prepareSamples() {
    if(Object.keys(samplePool).length)return;
    ['swish','rim-1','rim-2','bounce','board'].forEach(function(name){
      samplePool[name]=[];
      for(var i=0;i<3;i+=1){var media=new Audio('assets/audio/'+(name==='swish'?'swish-v2':name)+'.mp3');media.preload='auto';media.load();samplePool[name].push(media);}
    });
  }
  function sample(name,volume,rate) {
    if(!soundOn)return;
    try {
      prepareSamples();
      var pool=samplePool[name];
      var media=pool.filter(function(item){return item.paused||item.ended;})[0]||pool[0];
      media.currentTime=0;media.volume=clamp(volume,0,1);media.playbackRate=rate||1;
      var pending=media.play();
      if(pending&&typeof pending.catch==='function')pending.catch(function(){});
    } catch(error) {}
  }
  function reserveCoreSound(ms){if(coastMix && soundOn)coastMix.reserve(performance.now(),ms);}
  function playSwish(offset,distance) { reserveCoreSound(330);sample('swish',.85-clamp(distance/30,0,.25),.97+Math.random()*.06); }
  function playRimSound(nx,speed,distance) { reserveCoreSound(170);sample(Math.random()<.5?'rim-1':'rim-2',clamp(speed/9,.45,.95)*(1-clamp(distance/65,0,.2)),.94+Math.random()*.12); }
  function playBoardSound(offset,speed) { reserveCoreSound(150);sample('board',clamp(speed/10,.35,.85),.96+Math.random()*.08); }
  function playBounceSound(speed,offset) { if(speed>3)reserveCoreSound(125);sample('bounce',clamp(speed/12,.12,.75),.96+Math.random()*.08); }
  function showMissFeedback() {
    var kind=neckTouched?'neck':rimTouched?'rim':boardTouched?'board':missReason,copy={
      short:['球：我先在半路歇会儿','篮筐：你倒是过来呀','力气还在路上，再等等'],
      long:['这球赶着去看海了','篮板：谁让你超车的？','力气很好，下次省一点'],
      rim:['篮圈说：下次一定','亲了篮圈一下，又走了','差点进去，篮圈反悔了'],
      neck:['篮脖子：这球我先扣下了','卡在脖子上，差口气','篮筐后脑勺挨了一下'],
      board:['篮板收到了，篮筐没收到','板是好板，球有自己的想法','这次先和篮板交个朋友']
    },index=missCounts[kind]++%copy[kind].length;
    if (feedbackSettings.legacy || !feedbackSettings.text) showFeedback(copy[kind][index],false);
  }
  function playMotionSound(kind) {
    if (!soundOn || !audio || audio.state !== 'running') return;
    var start = audio.currentTime;
    var landing = kind !== 'release';
    var length = landing ? .09 : .12;
    var source = noiseSource(length);
    var filter = audio.createBiquadFilter();
    var envelope = audio.createGain();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(landing ? 520 : 1400, start);
    filter.frequency.exponentialRampToValueAtTime(landing ? 210 : 390, start + length);
    envelope.gain.setValueAtTime(.001, start);
    envelope.gain.linearRampToValueAtTime(kind === 'step' ? .071 : landing ? .16 : .23, start + .008);
    envelope.gain.exponentialRampToValueAtTime(.001, start + length);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(audio.destination);
    source.start(start);
  }

  function startLegacyChargeSound() {
    if (!soundOn || !audio || chargeVoice || !document.hasFocus() || audio.state !== 'running') return;
    var now = audio.currentTime;
    var master = audio.createGain();
    var elastic = audio.createOscillator();
    var body = audio.createOscillator();
    var bodyGain = audio.createGain();
    var pulse = audio.createOscillator();
    var pulseDepth = audio.createGain();
    master.gain.setValueAtTime(0, now);
    master.connect(audio.destination);
    elastic.type = 'triangle';
    elastic.frequency.value = 195;
    elastic.connect(master);
    body.frequency.value = 105;
    bodyGain.gain.value = .32;
    body.connect(bodyGain);
    bodyGain.connect(master);
    pulse.type = 'triangle';
    pulse.frequency.value = 3.5;
    pulseDepth.gain.value = .064;
    pulse.connect(pulseDepth);
    pulseDepth.connect(master.gain);
    [elastic, body, pulse].forEach(function(node) { node.start(now); });
    chargeVoice = {master: master, elastic: elastic, body: body, pulse: pulse, pulseDepth: pulseDepth};
  }

  function updateChargeSound(now) {
    chargeLook = chargeSettings.mode === 'v2' ? ChargeFeel.sample(now - pressStart) : null;
    if (!chargeSettings.sound || !soundOn) {
      stopChargeSound();
      return;
    }
    try {
      if (chargeLook) {
        if (!audio || audio.state !== 'running') return;
        if (!chargeVoice) {
          chargeVoice = ChargeFeel.start(audio);
          chargeVoice.v2 = true;
        }
        ChargeFeel.update(audio, chargeVoice, chargeLook);
        return;
      }
      updateLegacyChargeSound();
    } catch (error) {
      stopChargeSound();
    }
  }

  function updateLegacyChargeSound() {
    startLegacyChargeSound();
    if (!chargeVoice) return;
    var now = audio.currentTime;
    var build = Math.pow(charge, 1.2);
    chargeVoice.elastic.frequency.setTargetAtTime(195 + 270 * build, now, .025);
    chargeVoice.body.frequency.setTargetAtTime(105 + 32 * build, now, .04);
    chargeVoice.pulse.frequency.setTargetAtTime(3.5 + 9.5 * build, now, .05);
    chargeVoice.master.gain.setTargetAtTime(.135 + .165 * charge, now, .035);
  }

  function stopChargeSound() {
    if (!chargeVoice) return;
    var voice = chargeVoice;
    var now = audio.currentTime;
    chargeVoice = null;
    if (voice.v2) {
      ChargeFeel.stop(audio, voice);
      return;
    }
    voice.master.gain.setTargetAtTime(0, now, presentation.chargeFade / 4);
    voice.pulseDepth.gain.setTargetAtTime(0, now, presentation.chargeFade / 4);
    [voice.elastic, voice.body, voice.pulse].forEach(function(node) {
      node.stop(now + presentation.chargeFade);
    });
    voice.elastic.onended = function() { voice.master.disconnect(); };
  }

  function playChargeRelease() {
    if (!chargeSettings.sound || !soundOn || !audio || audio.state !== 'running') return;
    try {
      if (chargeSettings.mode === 'v2') ChargeFeel.release(audio);
      else playMotionSound('release');
    } catch (error) {
      // Presentation audio must never interrupt launch.
    }
  }

  function updateShotPresentation(now) {
    var action = shotPresentation;
    if (!action) return;
    if (!action.landedAt && now - shotStartedAt >= presentation.takeoffMs + presentation.airMs) {
      action.landedAt = now;
      playMotionSound('landing');
    }
    if (action.landedAt && action.reaction && !action.reactionAt &&
        now - action.landedAt >= presentation.landingMs) {
      action.reactionAt = now;
      trace('emotionStart',now);
      if (action.celebration) startCelebration(action,now);
    }
    if (!action.reactionAt) return;
    var end=action.reactionAt+action.duration;
    if (now>=end) trace('emotionEnd',now);
    if (action.celebration && now<end) {
      if (now-action.reactionAt>=510 && !action.firstTouchdown) {
        action.firstTouchdown=true;
        playMotionSound('landing');
      }
    }
    if (victory || feedbackSettings.legacy || !resolveAt || !action.recoveryMs) return;
    if (!action.recoveryAt && now>=resolveAt-action.recoveryMs && now>=end+100) {
      ball.flying=false;
      action.recoveryAt=now;
    }
  }

  function haptic(type) {
    var miniTool=window.xhs&&window.xhs.miniTool;if(!vibrationOn||!miniTool||typeof miniTool.vibrateShort!=='function')return;try{var pending=miniTool.vibrateShort({type:type});if(pending&&typeof pending.catch==='function')pending.catch(function(){});}catch(error){}
  }

  function updateCoastSound(active) {
    if(coastLife) coastLife.audio(active && coastSound && showCoast);
    if(crowdDirector) crowdDirector.audio(active && crowdSound && showCoast && showCrowd);
  }

  function beginPress(event) {
    if(!canShoot())return;event.preventDefault();clearFeedback();if(finalEntry) finalEntry.voice=false;unlockAudio();updateCoastSound(true);pressing=true;activePointer=event.pointerId;pressStart=performance.now();charge=0;chargeDirection=1;aim=0;shootButton.classList.add('pressing');setStatus('松手投篮');updateChargeUI();updateChargeSound(pressStart);
    if(shootButton.setPointerCapture&&event.pointerId!==undefined)shootButton.setPointerCapture(event.pointerId);
  }
  function releasePress(event) {
    if (!pressing || event.pointerId !== activePointer) return;
    event.preventDefault();
    var now = performance.now();
    charge = chargeAt(now);
    var look = chargeSettings.mode === 'v2' ? ChargeFeel.sample(now - pressStart) : null;
    endPress();
    shoot(look,true);
  }

  function chargeAt(now) {
    return clamp((now - pressStart) / (1000 * ShotModel.config.maxHoldSeconds), 0, 1);
  }

  function endPress() {
    pressing = false;
    activePointer = null;
    chargeLook = null;
    shootButton.classList.remove('pressing');
    stopChargeSound();
    updateChargeUI();
  }

  function cancelPress(event) {
    if (!pressing || (event && event.pointerId !== undefined && event.pointerId !== activePointer)) return;
    charge = 0;
    endPress();
    setStatus('准备投篮');
  }

  function shoot(look,playerRelease) {
    var p = POINTS[pointIndex];
    shotProfile = ShotModel.launch(p, HOOP, charge);
    rimFinish=shotProfile.kind==='front-in'||shotProfile.kind==='back-in';rimGuided=false;missReason=shotProfile.kind==='short'||shotProfile.kind==='front-out'?'short':'long';
    ball.x=shotProfile.start.x;ball.y=shotProfile.start.y;ball.z=shotProfile.start.z;ball.vx=shotProfile.vx;ball.vy=shotProfile.vy;ball.vz=shotProfile.vz;ball.omega=[-shotProfile.uz*7,0,shotProfile.ux*7];
    shotTrace={shotId:++shotSequence,point:p.id,spotId:p.id,sessionId:session && session.id,playerId:session && session.playerId,shotAt:performance.now(),playerRelease:playerRelease===true};
    if (chargeDebug) {
      traceHistory.push(shotTrace);
      if (traceHistory.length>100) traceHistory.shift();
    }
    ball.flying=false;shotStartedAt=performance.now();releaseAt=shotStartedAt+260;shotPresentation={charge:charge,held:Math.max(0,shotStartedAt-pressStart)/1000,look:look,landedAt:0,reactionAt:0,reaction:null,duration:0};playChargeRelease();ball.previousY=ball.y;ball.spin=0;
    playUI.classList.add('disabled');setStatus(charge === 1 ? '满力出手！' : '跟随篮球轨迹');
  }

  function finalPhase() {
    if(victory) return result.hidden?'victory':'result';
    if(!finalEntry) return null;
    if(resolveAt) return 'miss';
    if(pressing) return 'charge';
    if(releaseAt || ball.flying) return 'flight';
    return 'ready';
  }

  function playFinalVoice(cue) {
    var choices=FinalShot.voices[cue];
    if(!choices.length || !feedbackSettings.voice || document.hidden) return false;
    var path=choices[Math.floor(Math.random()*choices.length)];
    try {
      stopVoice();
      var clip=extraVoices[path] || (extraVoices[path]=new Audio(path));
      clip.volume=finalSettings.voiceVolume;
      clip.currentTime=0;
      activeVoice=clip;
      var pending=clip.play();
      if(pending && typeof pending.catch==='function') pending.catch(function(){
        if(activeVoice===clip) activeVoice=null;
      });
      return true;
    } catch(error) {
      stopVoice();
      return false;
    }
  }

  function enterFinal(now) {
    if(finalEntry) return;
    loadVictoryPose();
    finalEntry={showAt:now, shown:false, voice:true};
    if(transitionState) finalEntry.showAt=transitionState.start+Math.max(0,transitionState.duration-480);
    if(crowdDirector) crowdDirector.enterFinal();
  }

  function finalMiss(now) {
    if(rimTouched) closeMisses+=1;
    else closeMisses=0;
    var multiple=rimMotion.contacts>=2;
    var kind=multiple?'finalMulti':rimTouched?'finalNear':'miss';
    var cue=multiple?'multi':rimTouched?'so_close':'come_on';
    var chance=rimTouched?finalSettings.closeChance:finalSettings.missChance;
    if(pointMisses>=finalSettings.encourageAfter && now-lastEncourage>=finalSettings.encourageCooldown &&
        Math.random()<.28) {
      var encouragement=closeMisses>=2?'closeAgain':'encourage';
      if(FinalShot.voices[encouragement].length && lastFinalVoice!==encouragement) {
        cue=encouragement;chance=1;kind='finalEncourage';
      } else if(!rimTouched) {
        kind='finalEncourage';
      }
    }
    if(cue==='multi' && !FinalShot.voices.multi.length) cue='rim_out';
    if(!feedbackSettings.legacy && feedbackSettings.text){
      var caption=document.createElement('small');
      showFeedback(voiceLines[cue] || voiceLines[rimTouched?'so_close':'come_on'],false);
      feedbackEl.classList.add('street','missed');
      caption.textContent=multiple?'多次碰框后弹出':rimTouched?'就差一点':'再来一次';
      feedbackEl.appendChild(caption);
    }
    if(feedbackSettings.voice && cue!==lastFinalVoice && Math.random()<chance) {
      lastFinalVoice=cue;
      if(cue==='encourage' || cue==='closeAgain') lastEncourage=now;
      shotTrace.voice=cue;
      shotTrace.voiceAt=now+200;
    }
    return kind;
  }

  function beginVictory(now,snapshot) {
    if(victory) return;
    loadVictoryPose();
    var settledAt=shotPresentation ? shotStartedAt+presentation.takeoffMs+presentation.airMs+presentation.landingMs : now;
    victory={start:now, poseAt:Math.max(now+250,settledAt), stats:snapshot,
      eye:camera.eye.slice(), target:camera.target.slice(), spoken:false};
    trace('victoryStart',now);
    finalBanner.hidden=true;
    app.classList.add('victory-scene');
    playUI.classList.add('disabled');
    if(crowdDirector) crowdDirector.trigger('victory',shotTrace?shotTrace.shotId:0,previewRound);
  }

  function updateFinal(now) {
    if(finalEntry && !finalEntry.shown && !victory && now>=finalEntry.showAt) {
      finalEntry.shown=true;
      finalBanner.style.animationDuration=finalSettings.bannerMs+'ms';
      finalBanner.hidden=false;
      if(finalEntry.voice && !pressing && !releaseAt && !ball.flying) playFinalVoice('entry');
    }
    if(finalEntry && finalEntry.shown && now>=finalEntry.showAt+finalSettings.bannerMs) finalBanner.hidden=true;
    if(!victory) return;
    var age=now-victory.start;
    if(!victory.landed && now>=victory.poseAt+840){
      victory.landed=true;
      playMotionSound('landing');
    }
    if(!victory.spoken && age>=440){
      victory.spoken=true;
      if(age<1000) playFinalVoice('victory');
    }
    if(age>=950 && !victory.cameraSettled){
      var t=smooth(clamp((age-950)/finalSettings.cameraMs,0,1));
      var angle=finalSettings.cameraAngle+.12*Math.sin(Math.PI*t);
      var distance=finalSettings.cameraDistance-.45*Math.sin(Math.PI*t);
      var eye=[player.x+Math.sin(angle)*distance,finalSettings.cameraHeight,player.z+Math.cos(angle)*distance];
      var target=[player.x-.36,1.21,player.z-.88];
      for(var i=0;i<3;i+=1){
        camera.eye[i]=mix(victory.eye[i],eye[i],t);
        camera.target[i]=mix(victory.target[i],target[i],t);
      }
      victory.cameraSettled=t>=1;
    }
    if(age>=finalSettings.victoryMs && result.hidden) finishGame();
  }

  function stopVoice() {
    if (!activeVoice) return;
    activeVoice.pause();
    activeVoice=null;
  }

  function clearFeedback() {
    stopVoice();
    feedbackEl.textContent='';
    feedbackEl.className='feedback';
  }

  function prepareVoices() {
    if (!feedbackSettings.voice || Object.keys(voiceMedia).length) return;
    Object.keys(voiceLines).forEach(function (key) {
      var media=new Audio('assets/audio/voice-'+key+'.mp3');
      media.preload='auto';
      voiceMedia[key]=media;
    });
  }

  function playVoice(key) {
    if (!feedbackSettings.voice || document.hidden) return;
    try {
      prepareVoices();
      stopVoice();
      var media=voiceMedia[key];
      media.volume=feedbackSettings.volume;
      media.currentTime=0;
      activeVoice=media;
      var pending=media.play();
      if (pending && typeof pending.catch==='function') pending.catch(function(){
        if (activeVoice===media) activeVoice=null;
      });
    } catch (error) {
      stopVoice();
    }
  }

  function feedbackCue(hit,perfect) {
    var settings=feedbackSettings;
    if (longRimFinish()) return [[hit?'rim_in':'rim_out'],1,hit?'有惊无险':'就差一点'];
    if (hit && pointMisses>=settings.comebackThreshold) return [['finally'],1,'终于拿下'];
    if (hit && (swishStreak===settings.streakThreshold || streak===settings.streakThreshold))
      return [['on_fire'],1,'手感火热'];
    if (hit && pointIndex>=11 && (perfect || !rimTouched)) return [['from_downtown'],settings.swishChance,'漂亮远投'];
    if (perfect) return [['swish','money'],settings.swishChance,'空心入网'];
    if (hit && rimTouched) return [['oh_yeah'],settings.rimChance,'有惊无险'];
    if (hit) return [['nice_shot'],settings.hitChance,'好球'];
    if (rimTouched) return [['so_close'],settings.closeChance,'就差一点'];
    return [['come_on'],settings.missChance,'再来一次'];
  }

  function showFeedback(text,good) {
    feedbackEl.textContent=text;
    feedbackEl.className='feedback '+(good?'good':'miss');
    void feedbackEl.offsetWidth;
    feedbackEl.classList.add('show');
  }

  function showStreetFeedback(detail,hit,perfect) {
    var cue=feedbackCue(hit,perfect), key=cue[0][0];
    var candidates=cue[0].filter(function(item){return recentVoice.indexOf(voiceLines[item])<0;});
    var spoken=null;
    if (candidates.length && Math.random()<cue[1]) spoken=candidates[0];
    if (!spoken && hit && pointIndex<POINTS.length-1 && recentVoice.indexOf(voiceLines.next_up)<0 &&
        Math.random()<feedbackSettings.nextChance) spoken='next_up';
    recentVoice.push(feedbackSettings.voice && spoken ? voiceLines[spoken] : null);
    if (recentVoice.length>3) recentVoice.shift();
    if (feedbackSettings.text) {
      showFeedback(voiceLines[spoken || key],hit);
      feedbackEl.classList.add('street',perfect?'swish':key==='on_fire'?'hot':hit?'made':'missed');
      var caption=document.createElement('small');
      caption.textContent=detail || cue[2];
      feedbackEl.appendChild(caption);
    } else if (detail) showFeedback(detail,hit);
    if (spoken && shotTrace) {
      shotTrace.voice=spoken;
      shotTrace.voiceAt=shotTrace.resultConfirmed+125;
    }
  }

  function startCelebration(action,now) {
    showFeedback(voiceLines.penultimate,true);
    feedbackEl.classList.add('street','penultimate');
    var caption=document.createElement('small');
    caption.textContent='远投命中 · 再进一球 '+action.scoreCopy;
    feedbackEl.appendChild(caption);
    if (shotTrace) {
      shotTrace.voice=action.celebration;
      shotTrace.voiceAt=now;
    }
  }

  function resolveShot(hit,perfect) {
    if(resolveAt || !shotTrace || (session && session.id!==shotTrace.sessionId) || !round.resolve(shotTrace.shotId,hit,pointIndex)) return;
    var now=performance.now();
    trace('resultConfirmed',now);
    if (shotPresentation) {
      var reaction = hit ? (perfect ? 'swish' : 'hit') : (rimTouched ? 'rim' : 'miss');
      shotPresentation.reaction = reaction;
      shotPresentation.duration = {swish: 480, hit: 380, rim: 520, miss: 360}[reaction];
      if (rules().settlement && hit && pointIndex===POINTS.length-2 && !previewRound) {
        shotPresentation.celebration='penultimate';
        shotPresentation.duration=780;
        shotPresentation.recoveryMs=feedbackSettings.recovery;
      } else {
        shotPresentation.recoveryMs=feedbackSettings.recovery;
      }
    }
    resolvedHit=hit;
    resolveAt=now+(hit?feedbackSettings.hitHold:feedbackSettings.missHold);
    var snapshot=rules().settlement && round.result();
    if(!hit)checkpoint();
    if(snapshot){
      beginVictory(now,snapshot);
      if(product && session && rules().records && !previewRound){product.record(session.id,snapshot);product.checkpoint(null);}
      showFeedback(perfect?'空心 +2':'命中 +1',true);
    }
    var finalCrowd=null;
    if (hit) {
      if(previewRound && !victory) {
        beginVictory(now,{shots:30,hits:13,points:13,rate:'43.3'});
        return;
      }
      if(rules().advance) outcomes.push(true);
      streak+=1;
      swishStreak=perfect?swishStreak+1:0;
      if(rules().advance) score+=perfect?2:1;
      if(!snapshot)checkpoint(rules().advance?pointIndex+1:pointIndex);
      var detail=perfect?'空心 +2':longRimFinish()?rimDetail(true):boardTouched?'打板命中 +1':
        rimContactCount>1?'颠框 '+rimContactCount+' 次 +1':
        shotProfile&&shotProfile.kind==='front-in'?'前框弹进 +1':'后框弹进 +1';
      if (shotPresentation && shotPresentation.celebration) {
        shotPresentation.scoreCopy=perfect?'+2':'+1';
      } else if (!victory && feedbackSettings.legacy) showFeedback(detail,true);
      else if(!victory) showStreetFeedback(detail,true,perfect);
      pointMisses=0;
      haptic(perfect?'heavy':'medium');
      setStatus(!rules().advance?'命中，继续练习':pointIndex===POINTS.length-1?'全部点位命中':'命中，前往下一点');
    } else {
      streak=0;
      swishStreak=0;
      pointMisses+=1;
      showMissFeedback();
      if(finalEntry) {
        finalCrowd=finalMiss(now);
      } else if (!feedbackSettings.legacy) showStreetFeedback(longRimFinish()?rimDetail(false):null,false,false);
      setStatus('留在本点继续投');
    }
    if(!victory && crowdDirector && showCoast && showCrowd && shotTrace){
      var kind=finalCrowd || CrowdDirector.classify(hit,perfect,rimTouched,swishStreak,rules().settlement?pointIndex:0,POINTS.length);
      crowdDirector.trigger(kind,shotTrace.shotId,false);
    }
  }
  function advancePoint() {
    resolveAt=0;pointIndex+=1;resetBall();updatePointUI();
    if(pointIndex<POINTS.length-1) showDistanceTransition(POINTS[pointIndex]);
    setCameraTarget(POINTS[pointIndex],false);
    if(pointIndex===POINTS.length-1) enterFinal(performance.now());
    setStatus('观察距离变化');
  }
  function retryPoint() {
    resolveAt=0;resetBall();readyForShot(performance.now(),'本点继续投，调整力度');
  }
  function finishGame() {
    trace('resultShown',performance.now());
    clearFeedback();gameStarted=false;ball.flying=false;resolveAt=0;
    finalScoreEl.textContent=victory.stats.shots;
    resultStats.textContent='完成 '+victory.stats.points+' / '+POINTS.length+' · 命中率 '+victory.stats.rate+'%';
    result.style.setProperty('--result-enter',finalSettings.resultMs+'ms');
    result.hidden=false;
    if(product)product.result(victory.stats,previewRound);
    if(retryButton.focus) retryButton.focus();
  }

  function registerRimContact(x,z,speed) {
    rimContactCount+=1;rimTouched=true;rimMotionAt=performance.now();lastRimContact=performance.now();
    playRimSound(x,speed,pointDistance(POINTS[pointIndex]));haptic('light');
  }
  function longRimFinish() {
    return rimMotion && (rimMotion.maxArc >= 1.0 || rimMotion.contacts >= 2);
  }

  function rimDetail(hit) {
    var turns=Math.floor(rimMotion.maxArc/(2*Math.PI));
    if (turns) return '涮框 '+turns+' 圈'+(hit?'后入网 +1':'后弹出');
    if (rimMotion.maxArc>=1.0) return hit?'沿框滚入 +1':'涮框而出';
    return hit?'多次碰框后入网 +1':'多次碰框后弹出';
  }

  function observeRim(dt) {
    var state=rimMotion;
    if (!state.contacts) return;
    var dx=ball.x-HOOP.x,dz=ball.z-HOOP.z,radial=Math.hypot(dx,dz);
    var near=ball.y>=HOOP.y-.04 && ball.y<=HOOP.y+.20 && radial>=.075 && radial<=.36;
    if (!near) {
      state.angle=null;state.arc=0;state.nearTime=0;state.playedArc=0;
      return;
    }
    var angle=Math.atan2(dz,dx);
    if (state.angle!==null) {
      var change=angle-state.angle;
      state.arc+=Math.atan2(Math.sin(change),Math.cos(change));
      state.nearTime+=dt;
    }
    state.angle=angle;
    if (state.nearTime<.06) return;
    var arc=Math.abs(state.arc);
    state.maxArc=Math.max(state.maxArc,arc);
    var marks=Math.floor(arc/1.05);
    var now=performance.now();
    if (marks>state.playedArc) {
      state.playedArc=marks;
      if (now-Math.max(lastRimContact,lastHollowRimSound)>=70) {
        sample('rim-2',.17,.84);
        lastHollowRimSound=now;
      }
    }
  }

  function updatePhysics(dt) {
    if(!ball.flying)return;
    ball.previousY=ball.y;var result=BallPhysics.step(ball,dt,HOOP);ball.spin+=dt*7;
    result.events.forEach(function(contact){
      if(contact.type==='rim'){
        if (!resolveAt) rimMotion.contacts+=1;
        if(performance.now()-lastRimContact>65)registerRimContact(contact.normal[0],contact.normal[2],contact.speed);
      }else if(contact.type==='board'||contact.type==='neck'){
        if(contact.type==='board')boardTouched=true;else neckTouched=true;
        if(!ball.lastBoardSound||performance.now()-ball.lastBoardSound>85){playBoardSound(ball.x,contact.speed);ball.lastBoardSound=performance.now();haptic('light');}
      }else if(contact.type==='ground'){
        if(contact.speed>.8)playBounceSound(contact.speed,ball.x);
        if(!scoredThisShot)resolveShot(false,false);
      }
    });
    if (!resolveAt) observeRim(dt);
    if(!scoredThisShot&&result.scored){scoredThisShot=true;netMotionAt=performance.now();playSwish(ball.x-HOOP.x,pointDistance(POINTS[pointIndex]));resolveShot(true,!rimTouched&&!boardTouched);}
    if (!scoredThisShot && (ball.y<-2 || Math.abs(ball.x)>18 || Math.abs(ball.z)>22))
      resolveShot(false,false);
  }

  function clearRoundPresentation() {
    clearFeedback();
    finalEntry=victory=null;
    previewRound=false;
    lastFinalVoice='';lastEncourage=-Infinity;closeMisses=0;
    finalBanner.hidden=true;
    app.classList.remove('victory-scene');
    if(crowdDirector) crowdDirector.reset();
    if(coastMix) coastMix.reset();
  }

  function returnToMenu() {
    if(product && session && !previewRound && !chargeDebug)product.checkpoint(null);
    clearFeedback();
    stopVoice();
    cancelSessionAudio();
    session=null;shotTrace=null;pauseRequested=false;scenePaused=false;
    lastTime=0;shotStartedAt=0;rimMotionAt=netMotionAt=0;
    distanceTransition.classList.remove('show');
    clearRoundPresentation();
    round.reset(false);
    gameStarted=false;result.hidden=true;intro.hidden=false;
    pointIndex=0;resetBall();setCameraTarget(POINTS[0],true);
    updateCoastSound(false);
    if(product){product.home();setHomeCamera();syncSuspension();updateCoastSound(!document.hidden);}
    if(startButton.focus) startButton.focus();
  }

  function startGame(mode,saved) {
    if(gameStarted) return;
    var next=FinalShot.session(typeof mode==='string'?mode:'challenge',POINTS.length);
    if(!next)return;
    session=next;round=session.shots;
    if(saved){session.id=saved.id;if(mode==='practice')session.meter=saved.meter;}
    pauseRequested=false;
    if(product){product.game(session);syncSuspension();}
    clearRoundPresentation();
    round.reset(false);
    if(coastQuality) coastQuality.clear();
    recentVoice=[];
    shotTrace=null;
    pointMisses=0;
    swishStreak=0;
    requestAnimationFrame(prepareVoices);
    stopChargeSound();
    ChargeFeel.cancelRelease();
    pressing = false;
    activePointer = null;
    chargeLook = null;
    shootButton.classList.remove('pressing');
    unlockAudio();updateCoastSound(true);tone('score');intro.hidden=true;result.hidden=true;gameStarted=true;pointIndex=0;score=0;streak=0;attempts=0;outcomes=[];attemptsEl.textContent='0';player.x=POINTS[0].x;player.z=POINTS[0].z;resetBall();updatePointUI();showDistanceTransition(POINTS[0]);setCameraTarget(POINTS[0],true);playUI.classList.remove('disabled');setStatus('准备投篮');mark('first-playable');
    if(saved){
      pointIndex=saved.point;attempts=saved.attempts;score=saved.score;
      if(mode==='challenge')round.restore(attempts,pointIndex);
      attemptsEl.textContent=attempts;setCameraTarget(POINTS[pointIndex],true);resetBall();updatePointUI();
      if(mode==='challenge' && pointIndex===POINTS.length-1)enterFinal(performance.now());
      requestPause();
    }
    if(!chargeDebug)checkpoint();
  }
  function toggleSound() { soundOn=!soundOn;if(soundOn)unlockAudio();updateCoastSound(gameStarted || !!victory);soundButton.classList.toggle('off',!soundOn);soundButton.textContent=soundOn?'声':'静';if(soundOn){tone('tap');}else{stopVoice();if(shotTrace)shotTrace.voiceAt=0;stopChargeSound();ChargeFeel.cancelRelease();} }

  function tick(now) {
    if(!running)return;
    if(coastQuality){
      coastQuality.sample(now,gameStarted && showCoast);
      if(preferredQuality==='auto' && qualityLow!==coastQuality.low() && !pressing && !releaseAt && !ball.flying && !transitioning && !resolveAt)
        setRenderQuality(coastQuality.low());
    }
    var dt=lastTime?Math.min(.033,(now-lastTime)/1000):.016;lastTime=now;updateCamera(now);
    if (pressing) {
      var wasFull = charge === 1;
      charge = chargeAt(now);
      if (!wasFull && charge === 1) setStatus('蓄满，松手出球');
      if(!wasFull)updateChargeUI();
      updateChargeSound(now);
    }
    updateShotPresentation(now);
    if(releaseAt && now>=releaseAt){
      releaseAt=0;
      ball.flying=shotTrace && (shotTrace.playerRelease || previewRound) && round.release(shotTrace.shotId);
      if(ball.flying){
        attempts=round.shots();
        attemptsEl.textContent=attempts;
        if(product && !previewRound)product.firstShot();
        checkpoint();
      }else{
        resetBall();
        readyForShot(now,'准备投篮');
      }
    }
    if(ball.flying){var steps=Math.max(1,Math.ceil(dt/(1/240))),step=dt/steps;for(var i=0;i<steps;i+=1)updatePhysics(step);}
    if (shotTrace && shotTrace.voiceAt && now>=shotTrace.voiceAt) {
      var scheduled=shotTrace.voiceAt;
      shotTrace.voiceAt=0;
      if (now-scheduled<250) {
        if(FinalShot.voices[shotTrace.voice]) playFinalVoice(shotTrace.voice);
        else playVoice(shotTrace.voice);
      }
    }
    updateFinal(now);
    if (!victory && resolveAt && now>=resolveAt) {
      var action=shotPresentation;
      var celebrationFinished=!action || !action.celebration ||
        (action.reactionAt && now>=action.reactionAt+action.duration);
      var complete=celebrationFinished && (feedbackSettings.legacy || !action ||
        (action.recoveryMs ? action.recoveryAt && now>=action.recoveryAt+action.recoveryMs :
          action.reactionAt && now>=action.reactionAt+action.duration));
      if (complete) {
        if (resolvedHit && rules().advance) advancePoint();else retryPoint();
      }
    }
    if(product){
      product.controls(canShoot(),pointIndex);
      if(pauseRequested && !victory && !transitioning && !ball.flying && !releaseAt && !resolveAt){
        pauseRequested=false;
        product.pause(session.mode);
        scenePaused=true;
        render();
        syncSuspension();
        return;
      }
      if(victory && pauseRequested){pauseRequested=false;product.waiting(false);}
    }
    render();
    if(chargeDebug){
      fpsFrames.push(now);
      while(fpsFrames.length && fpsFrames[0]<now-1000)fpsFrames.shift();
      fpsLabel.textContent=fpsFrames.length+' FPS';
    }
    frameRequest=requestAnimationFrame(tick);
  }

  function attachChargeDebug() {
    var panel = document.createElement('details');
    panel.className = 'charge-debug';
    var toggle = document.createElement('summary');
    toggle.textContent = '场景、蓄力与反馈调试';
    panel.appendChild(toggle);
    var controls = document.createElement('div');
    controls.className = 'charge-debug-controls';
    panel.appendChild(controls);
    var coastToggle=document.createElement('button');
    coastToggle.type='button';
    coastToggle.textContent='切换至原场景';
    coastToggle.addEventListener('click',function(){
      showCoast=!showCoast;
      updateCoastSound(gameStarted || !!victory);
      coastToggle.textContent=showCoast?'切换至原场景':'切换至海岸场景';
    });
    controls.appendChild(coastToggle);
    var qualitySelect=document.createElement('select');
    qualitySelect.setAttribute('aria-label','画质预设');
    [['auto','自动画质'],['standard','标准画质'],['low','流畅画质']].forEach(function(item){
      var option=document.createElement('option');option.value=item[0];option.textContent=item[1];
      qualitySelect.appendChild(option);
    });
    qualitySelect.addEventListener('change',function(){
      if(coastQuality) coastQuality.set(qualitySelect.value);
    });
    controls.appendChild(qualitySelect);
    [['water','岸浪'],['wind','椰树摆动'],['birds','海鸥']].forEach(function(item){
      var label=document.createElement('label');
      var input=document.createElement('input');
      input.type='checkbox';input.checked=true;
      input.addEventListener('change',function(){coastOptions[item[0]]=input.checked;});
      label.textContent=item[1];label.appendChild(input);controls.appendChild(label);
    });
    var crowdToggle=document.createElement('label');
    var crowdVisible=document.createElement('input');
    crowdVisible.type='checkbox';crowdVisible.checked=showCrowd;
    crowdVisible.addEventListener('change',function(){
      showCrowd=crowdVisible.checked;
      if(crowdDirector) crowdDirector.reset();
      updateCoastSound(gameStarted || !!victory);
    });
    crowdToggle.textContent='观众';crowdToggle.appendChild(crowdVisible);controls.appendChild(crowdToggle);
    var reactions=document.createElement('select');
    [['charge','蓄力关注'],['flight','飞行悬念'],['miss','普通投失'],['near','擦框未进'],
      ['made','普通命中'],['swish','空心'],['streak','连续空心'],['deep','精彩远投'],
      ['complete','完成球场']].forEach(function(item){
        var option=document.createElement('option');option.value=item[0];option.textContent=item[1];
        reactions.appendChild(option);
      });
    controls.appendChild(reactions);
    var previewCrowd=document.createElement('button');
    previewCrowd.type='button';previewCrowd.textContent='试听 / 预演观众';
    previewCrowd.addEventListener('click',function(){
      if(crowdDirector && showCrowd && showCoast){
        crowdDirector.audio(soundOn && crowdSound);
        crowdDirector.preview(reactions.value);
      }
    });
    controls.appendChild(previewCrowd);
    var refreshers = [];

    function addField(key, title, control, showValue) {
      var label = document.createElement('label');
      var caption = document.createElement('span');
      function refresh() {
        if (control.type === 'checkbox') control.checked = chargeSettings[key];
        else control.value = chargeSettings[key];
        caption.textContent = title + (showValue ? ' ' + chargeSettings[key] : '');
      }
      control.addEventListener(showValue ? 'input' : 'change', function () {
        if (key === 'mode') stopChargeSound();
        if (key === 'sound' && !control.checked) {
          stopChargeSound();
          ChargeFeel.cancelRelease();
        }
        chargeSettings[key] = control.type === 'checkbox' ? control.checked :
          showValue ? Number(control.value) : control.value;
        refresh();
      });
      label.appendChild(caption);
      label.appendChild(control);
      controls.appendChild(label);
      refreshers.push(refresh);
      refresh();
    }

    function addSelect(key, title, options) {
      var select = document.createElement('select');
      options.forEach(function (item) {
        var option = document.createElement('option');
        option.value = item[0];
        option.textContent = item[1];
        select.appendChild(option);
      });
      addField(key,title,select,false);
    }
    addSelect('mode','效果版本',[['v2','V2.0'],['legacy','上一版']]);
    addSelect('scheme','声音方案',[['A','A · 弹性升调'],['B','B · 紧促颗粒'],['C','C · 弹性＋颗粒'],['D','D · 阶梯弹音']]);
    [['sound','蓄力声音'],['swayOn','身体摇晃'],['squash','弹性压缩'],['tremor','局部颤动']].forEach(function (item) {
      var control = document.createElement('input');
      control.type = 'checkbox';
      addField(item[0],item[1],control,false);
    });
    ChargeFeel.controls.forEach(function (item) {
      var control = document.createElement('input');
      control.type = 'range';
      control.min = item[3];
      control.max = item[4];
      control.step = item[5];
      addField(item[0],item[1],control,true);
    });
    var reset = document.createElement('button');
    reset.type = 'button';
    reset.textContent = '恢复默认';
    reset.addEventListener('click', function () {
      stopChargeSound();
      Object.assign(chargeSettings,ChargeFeel.defaults);
      refreshers.forEach(function (refresh) { refresh(); });
    });
    controls.appendChild(reset);
    var fields=[];
    function feedbackField(key,title,min,max,step) {
      var label=document.createElement('label'), input=document.createElement('input');
      var caption=document.createElement('span');
      input.type=min===undefined?'checkbox':'range';
      if (min!==undefined) {input.min=min;input.max=max;input.step=step;}
      function refresh() {
        if (min===undefined) input.checked=feedbackSettings[key];
        else input.value=feedbackSettings[key];
        caption.textContent=title+(min===undefined?'':' '+input.value);
      }
      input.addEventListener('input',function(){
        feedbackSettings[key]=min===undefined?input.checked:Number(input.value);
        if (key==='voice' && !input.checked) {
          stopVoice();
          if (shotTrace) shotTrace.voiceAt=0;
        }
        refresh();
      });
      label.appendChild(caption);label.appendChild(input);controls.appendChild(label);
      fields.push(refresh);refresh();
    }
    feedbackField('legacy','原版反馈');
    feedbackField('voice','反馈语音');
    feedbackField('text','街头文字');
    feedbackField('volume','语音音量',0,1,.02);
    feedbackField('hitHold','命中停顿 ms',750,1800,10);
    feedbackField('missHold','投失停顿 ms',1300,3200,10);
    feedbackField('recovery','恢复持球 ms',150,600,10);
    feedbackField('stepSpeed','跨步 m/s',1,3,.1);
    feedbackField('jogSpeed','运球 m/s',1.5,4,.1);
    feedbackField('runSpeed','小跑 m/s',2.5,5,.1);
    feedbackField('sprintSpeed','跑动 m/s',3,6,.1);
    feedbackField('dribbleHz','运球 Hz',1,4,.1);
    feedbackField('cameraLift','镜头抬升',0,1.6,.05);
    [['swishChance','空心 / 远投'],['hitChance','普通命中'],['rimChance','碰框进'],
      ['missChance','投失'],['closeChance','擦框未进'],['nextChance','下一点']].forEach(function(item){
      feedbackField(item[0],item[1]+'概率',0,1,.05);
    });
    feedbackField('streakThreshold','连中阈值',2,6,1);
    feedbackField('comebackThreshold','同点失败阈值',2,6,1);
    var voices=document.createElement('select');
    Object.keys(voiceLines).forEach(function(key){
      var option=document.createElement('option');
      option.value=key;option.textContent=voiceLines[key];voices.appendChild(option);
    });
    controls.appendChild(voices);
    function button(label,handler) {
      var element=document.createElement('button');
      element.type='button';element.textContent=label;
      element.addEventListener('click',handler);controls.appendChild(element);
    }
    function setupFinalPreview(move) {
      // The first click enters an isolated preview session. Subsequent previews reset it.
      if(!previewRound && gameStarted) return false;
      gameStarted=false;
      startGame();
      previewRound=true;
      round.reset(true);
      pointIndex=POINTS.length-(move?2:1);
      resetBall();
      setCameraTarget(POINTS[pointIndex],true);
      if(move) advancePoint();
      else {updatePointUI();enterFinal(performance.now());}
      return true;
    }
    function previewVictory(segment) {
      if(!setupFinalPreview(false)) return;
      var now=performance.now();
      beginVictory(now,{shots:30,hits:13,points:POINTS.length,rate:'43.3'});
      if(segment==='camera') victory.start-=950;
      if(segment==='result') victory.start-=finalSettings.victoryMs;
      if(segment==='pose' && crowdDirector) crowdDirector.reset();
      if(segment!=='all') victory.spoken=true;
      if(segment==='result' || segment==='camera'){
        victory.poseAt=now-2000;
        victory.landed=true;
        if(crowdDirector) crowdDirector.reset();
      }
    }
    button('随心投',function(){if(!gameStarted || previewRound){returnToMenu();startGame('practice');}});
    button('闯关投',function(){if(!gameStarted || previewRound){returnToMenu();startGame('challenge');}});
    button('最后一点（测试）',function(){setupFinalPreview(false);});
    button('模拟最后一投入场',function(){setupFinalPreview(true);});
    button('模拟普通投失',function(){if(setupFinalPreview(false)) shoot();});
    button('模拟擦框未进',function(){
      if(!setupFinalPreview(false)) return;
      shoot();
      releaseAt=0;
      round.release(shotTrace.shotId);
      rimTouched=true;rimMotion.contacts=1;
      resolveShot(false,false);
    });
    button('模拟最终成功',function(){previewVictory('all');});
    button('预览球员庆祝',function(){previewVictory('pose');});
    button('预览观众庆祝',function(){if(!gameStarted || previewRound) crowdDirector && crowdDirector.preview('victory');});
    button('预览胜利镜头',function(){previewVictory('camera');});
    button('预览结算页面',function(){previewVictory('result');});
    button('退出最后一投测试',function(){
      if(!previewRound) return;
      returnToMenu();
    });
    function finalField(object,key,title,min,max,step) {
      var label=document.createElement('label'), slider=document.createElement('input');
      var caption=document.createElement('span');
      slider.type='range';slider.min=min;slider.max=max;slider.step=step;slider.value=object[key];
      function refresh(){caption.textContent=title+' '+object[key];}
      slider.addEventListener('input',function(){object[key]=Number(slider.value);refresh();});
      refresh();label.appendChild(caption);label.appendChild(slider);controls.appendChild(label);
    }
    [
      ['bannerMs','入场文字毫秒',1200,3000,100],['standRatio','站立比例',0,1,.05],
      ['standMin','最短站立延迟',0,400,20],['standMax','最长站立延迟',400,1400,20],
      ['mixMs','混音过渡毫秒',150,400,10],['missChance','普通投失语音概率',0,1,.05],
      ['closeChance','接近命中语音概率',0,1,.05],['encourageCooldown','鼓励冷却毫秒',8000,15000,500],
      ['cheerVolume','胜利欢呼音量',0,1,.05],['voiceVolume','专属语音音量',0,1,.05],
      ['victoryMs','庆祝时长毫秒',4000,5000,100],['cameraDistance','镜头距离',4.5,7.5,.1],
      ['cameraHeight','镜头高度',1.8,3.5,.05],['cameraAngle','镜头环绕角',.12,.62,.02],
      ['cameraMs','镜头移动毫秒',1600,3000,100],['resultMs','结算入场毫秒',500,800,25]
    ].forEach(function(args){finalField.apply(null,[finalSettings].concat(args));});
    ['ready','charge','flight','miss','victory'].forEach(function(mode){
      ['海浪','海风','观众'].forEach(function(name,index){
        finalField(FinalShot.mixes[mode],index,mode+' '+name,0,1,.05);
      });
    });
    button('试听默认候选',function(){playVoice(voices.value);});
    button('恢复反馈默认',function(){
      stopVoice();
      Object.assign(feedbackSettings,feedbackDefaults);
      fields.forEach(function(refresh){refresh();});
    });
    button('查看反馈参数与时间戳',function(){
      output.hidden=!output.hidden;
      if (!output.hidden) output.value=JSON.stringify({settings:feedbackSettings,environment:{quality:coastQuality?coastQuality.mode():'auto',low:qualityLow,sound:coastSound,crowdSound:crowdSound,visuals:coastOptions},shots:traceHistory},null,2);
    });
    var output=document.createElement('textarea');
    output.hidden=true;output.readOnly=true;output.rows=7;
    controls.appendChild(output);
    document.body.appendChild(panel);
  }

  if (chargeDebug) attachChargeDebug();

  shootButton.addEventListener('pointerdown',beginPress);shootButton.addEventListener('pointerup',releasePress);shootButton.addEventListener('pointercancel',cancelPress);shootButton.addEventListener('lostpointercapture',cancelPress);
  startButton.addEventListener('click',startGame);retryButton.addEventListener('click',startGame);menuButton.addEventListener('click',returnToMenu);soundButton.addEventListener('click',toggleSound);
  coastSoundButton.addEventListener('click',function(){
    coastSound=!coastSound;
    coastSoundButton.textContent=coastSound?'境':'静';
    coastSoundButton.setAttribute('aria-pressed',String(coastSound));
    updateCoastSound(gameStarted || !!victory);
  });
  crowdSoundButton.addEventListener('click',function(){
    crowdSound=!crowdSound;
    crowdSoundButton.textContent=crowdSound?'众':'静';
    crowdSoundButton.setAttribute('aria-pressed',String(crowdSound));
    updateCoastSound(gameStarted || !!victory);
  });
  window.addEventListener('resize',updateHeight);window.addEventListener('orientationchange',updateHeight);
  document.addEventListener('visibilitychange',function(){
    if(document.hidden && gameStarted && product && !product.blocksInput())requestPause();
    syncSuspension();
  });
  function syncSuspension(){
    if (document.hidden || scenePaused) {
      if(!running)return;
      pausedAt=performance.now();
      finalBanner.style.animationPlayState='paused';
      if(coastLife) coastLife.pause();
      if(coastMix) coastMix.reset();
      if(coastQuality) coastQuality.clear();
      if(crowdDirector) crowdDirector.pause();
      running=false;
      cancelAnimationFrame(frameRequest);
      cancelChargeAudio();
      Object.keys(samplePool).forEach(function(name){samplePool[name].forEach(function(media){media.pause();});});
      if(audio&&audio.state==='running')audio.suspend().catch(function(){});
    } else if (pausedAt && !contextFailed) {
      var paused=performance.now()-pausedAt;
      pausedAt=0;
      finalBanner.style.animationPlayState='';
      if (victory) {victory.start+=paused;victory.poseAt+=paused;}
      if (finalEntry) finalEntry.showAt+=paused;
      if (resolveAt) resolveAt+=paused;
      if (releaseAt) releaseAt+=paused;
      if (shotStartedAt) shotStartedAt+=paused;
      if (transitionState) transitionState.start+=paused;
      if (shotPresentation) ['landedAt','reactionAt','recoveryAt'].forEach(function(key){
        if (shotPresentation[key]) shotPresentation[key]+=paused;
      });
      running=true;
      resumeSceneAudio();
      lastTime=0;
      frameRequest=requestAnimationFrame(tick);
    }
  }
  function resumeSceneAudio(){
    if(document.hidden || contextFailed || scenePaused) return;
    if((gameStarted || victory) && soundOn && audio && audio.state==='suspended') audio.resume().catch(function(){});
    if(coastLife) coastLife.resume();
    if(crowdDirector) crowdDirector.resume();
    if(product)updateCoastSound(true);
  }

  function cancelChargeAudio() {
    stopVoice();
    if(finalEntry && !finalEntry.shown) finalEntry.voice=false;
    if(victory) victory.spoken=true;
    if (shotTrace) shotTrace.voiceAt=0;
    cancelPress();
    ChargeFeel.cancelRelease();
  }
  window.addEventListener('pagehide',function(){
    cancelChargeAudio();
    if(coastLife) coastLife.pause();
    if(crowdDirector) crowdDirector.pause();
    if(coastMix) coastMix.reset();
    if(coastQuality) coastQuality.clear();
  });
  window.addEventListener('pageshow',resumeSceneAudio);
  window.addEventListener('blur',cancelChargeAudio);
  canvas.addEventListener('webglcontextlost',function(event){event.preventDefault();cancelChargeAudio();if(coastLife)coastLife.pause();if(crowdDirector)crowdDirector.pause();contextFailed=true;running=false;fallback.hidden=false;});
  canvas.addEventListener('webglcontextrestored',function(){window.location.reload();});
  function cancelSessionAudio(){
    cancelPress();
    stopChargeSound();
    ChargeFeel.cancelRelease();
    Object.keys(samplePool).forEach(function(name){samplePool[name].forEach(function(media){media.pause();});});
  }

  function setHomeCamera(){
    player.x=0;player.z=-.35;
    ball.x=-.02;ball.y=2.26;ball.z=-.77;
    camera.eye=[5,5,6];camera.target=[0,.65,-2.4];followTarget=null;
  }

  function selectSpot(index){
    if(!rules().manualSpots || !canShoot() || !POINTS[index] || pointIndex===index)return;
    pointIndex=index;
    clearFeedback();
    shotTrace=null;
    resetBall();
    playUI.classList.add('disabled');
    setCameraTarget(POINTS[index],false);
    updatePointUI();
    checkpoint();
  }

  function requestPause(){
    if(!gameStarted || victory || scenePaused || pauseRequested)return;
    cancelPress();
    pauseRequested=true;
    product.waiting(true);
  }

  function resumeGame(){
    product.game(session);
    scenePaused=false;
    syncSuspension();
  }

  function applyOptions(options){
    soundOn=options.ball;coastSound=options.coast;crowdSound=options.crowd;
    feedbackSettings.voice=options.voice;vibrationOn=options.vibration;
    preferredQuality=options.quality;
    setRenderQuality(preferredQuality==='low' || (preferredQuality==='auto' && coastQuality && coastQuality.low()));
    if(!soundOn)cancelSessionAudio();
    if(!feedbackSettings.voice){stopVoice();if(shotTrace)shotTrace.voiceAt=0;}
    updateCoastSound(!scenePaused && !document.hidden);
  }

  function checkpoint(spot){
    if(!product || !session || !gameStarted || victory || previewRound || chargeDebug)return;
    var challenge=session.mode==='challenge';
    product.checkpoint({id:session.id,mode:session.mode,point:spot===undefined?pointIndex:spot,
      attempts:challenge?attempts:0,score:challenge?score:0,meter:!!session.meter});
  }

  function restoreCheckpoint(saved){
    if(chargeDebug || gameStarted || !saved || typeof saved.id!=='string' ||
      (saved.mode!=='practice' && saved.mode!=='challenge') ||
      !Number.isSafeInteger(saved.point) || !POINTS[saved.point] ||
      !Number.isSafeInteger(saved.attempts) || !Number.isSafeInteger(saved.score))return;
    if(saved.mode==='challenge' && (saved.attempts<saved.point || saved.score<saved.point || saved.score>saved.point*2))return;
    if(saved.mode==='practice' && (saved.attempts!==0 || saved.score!==0 || typeof saved.meter!=='boolean'))return;
    startGame(saved.mode,saved);
  }

  function mountProduct(){
    if(typeof CoastProduct==='undefined')return;
    product=CoastProduct.mount({
      points:POINTS,holdSeconds:ShotModel.config.maxHoldSeconds,start:startGame,restore:restoreCheckpoint,home:returnToMenu,pause:requestPause,resume:resumeGame,
      restart:function(){returnToMenu();startGame('challenge');},
      spot:selectSpot,options:applyOptions,
      meter:function(){
        if(!session || !rules().powerMeter)return;
        session.meter=!session.meter;
        product.meter(session.meter);
        updateChargeUI();
        checkpoint();
      }
    });
    product.home();
    setHomeCamera();
  }

  updateHeight();updatePointUI();resetBall();setCameraTarget(POINTS[0],true);mark('entry');
  if(initGL()){mountProduct();frameRequest=requestAnimationFrame(tick);}
}());
