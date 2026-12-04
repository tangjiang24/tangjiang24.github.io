(function (root) {
  'use strict';

  var controls = [
    ['volumeStart', '初始音量 %', 65, 0, 100, 1],
    ['volumeEnd', '最大音量 %', 90, 30, 100, 1],
    ['pitchStart', '初始音调倍率', .9, .5, 1.2, .05],
    ['pitchEnd', '最大音调倍率', 1.8, 1, 2.5, .05],
    ['pulseStart', '初始颗粒 Hz', 2, 1, 4, .1],
    ['pulseEnd', '最大颗粒 Hz', 9, 2, 15, .1],
    ['power', '声音曲线指数', 1.8, 1, 3, .1],
    ['depth', '最大下蹲 %', 28, 15, 35, 1],
    ['sway', '最大摆幅 °', 4, 0, 6, .1],
    ['swayHz', '身体摇晃 Hz', 2, .5, 3, .1],
    ['compression', '躯干压缩 %', 4, 0, 8, .1],
    ['releaseMs', '释放声 ms', 120, 50, 250, 5],
    ['fadeMs', '蓄力淡出 ms', 25, 5, 50, 1],
    ['durationMs', '表现参考 ms', 1600, 500, 3000, 50]
  ];
  var defaults = {mode:'v2', scheme:'D', sound:true, swayOn:true, squash:true, tremor:true};
  controls.forEach(function (item) { defaults[item[0]] = item[2]; });
  var settings = Object.assign({}, defaults);
  var releaseVoice = null;
  var stepRatios = [1, 1.12, 1.33, 1.49, 1.68, 1.89, 2.24, 2.52, 2.82];

  function clamp(p) { return Math.max(0, Math.min(1, p)); }
  function mix(a, b, p) { return a + (b-a)*p; }
  function smooth(a, b, p) {
    var t = clamp((p-a)/(b-a));
    return t*t*(3-2*t);
  }

  function sample(heldMs) {
    var elapsed = Math.max(0, heldMs) / 1000;
    var duration = settings.durationMs / 1000;
    var progress = clamp(elapsed / duration);
    var ramp = Math.pow(progress, settings.power);
    var pulseEnd = Math.max(settings.pulseStart, settings.pulseEnd);
    var pulseCycles = settings.pulseStart*elapsed + (pulseEnd-settings.pulseStart) *
      (duration*Math.pow(progress, settings.power+1)/(settings.power+1) + Math.max(0, elapsed-duration));
    return {
      pitch: mix(settings.pitchStart, Math.max(settings.pitchStart, settings.pitchEnd), ramp),
      volume: mix(settings.volumeStart, Math.max(settings.volumeStart, settings.volumeEnd), Math.pow(progress,.8))/100,
      pulse: mix(settings.pulseStart,pulseEnd,ramp),
      phase: pulseCycles * Math.PI * 2,
      depth: clamp((1-Math.pow(1-progress,1.48)) * settings.depth/28),
      compression: settings.squash ? settings.compression/100*smooth(.10,.97,progress) : 0,
      extraDepth: Math.max(0,settings.depth-28)/100*smooth(.45,1,progress),
      sway: settings.swayOn ? settings.sway*Math.PI/180*smooth(.46,.93,progress) : 0,
      tremor: settings.tremor ? smooth(.73,.98,progress) : 0,
      elapsed: elapsed
    };
  }

  function start(audio) {
    var now = audio.currentTime;
    var output = audio.createGain();
    var elastic = audio.createOscillator();
    var overtone = audio.createOscillator();
    var overtoneGain = audio.createGain();
    var elasticLevel = audio.createGain();
    var grain = audio.createOscillator();
    var grainLevel = audio.createGain();
    var pulse = audio.createOscillator();
    var pulseLevel = audio.createGain();
    var grainMix = audio.createGain();

    output.gain.value = 0;
    elastic.type = 'sine';
    overtone.type = 'sine';
    overtoneGain.gain.value = .22;
    grain.type = 'sine';
    // Positive, rounded peaks from a short harmonic series. The gain offset
    // keeps the carrier above zero between peaks and avoids hard gating.
    if (typeof pulse.setPeriodicWave==='function' &&
        typeof audio.createPeriodicWave==='function') {
      pulse.setPeriodicWave(audio.createPeriodicWave(new Float32Array([0,.48,.28,.16,.08]),
        new Float32Array(5), {disableNormalization:true}));
    }
    pulseLevel.gain.value = .43;
    grainLevel.gain.value = .45;
    elastic.connect(elasticLevel);
    overtone.connect(overtoneGain);
    overtoneGain.connect(elasticLevel);
    elasticLevel.connect(output);
    grain.connect(grainLevel);
    pulse.connect(pulseLevel);
    pulseLevel.connect(grainLevel.gain);
    grainLevel.connect(grainMix);
    grainMix.connect(output);
    output.connect(audio.destination);
    var nodes = [elastic, overtone, grain, pulse];
    nodes.forEach(function (node) { node.start(now); });
    return {output:output, elastic:elastic, overtone:overtone, grain:grain,
      pulse:pulse, elasticLevel:elasticLevel, grainMix:grainMix, nodes:nodes};
  }

  function update(audio, voice, value) {
    var now = audio.currentTime;
    var scheme = settings.scheme;
    if (scheme === 'D') {
      updateSteppedVoice(voice, value, now);
      return;
    }
    if (voice.lastStep !== undefined) {
      voice.elasticLevel.gain.cancelScheduledValues(now);
      voice.lastStep = undefined;
    }
    var elastic = scheme === 'A' ? 1 : scheme === 'B' ? 0 : .70;
    var grain = scheme === 'B' ? 1 : scheme === 'C' ? .30 : 0;
    voice.elastic.frequency.setTargetAtTime(255*value.pitch,now,.014);
    voice.overtone.frequency.setTargetAtTime(510*value.pitch,now,.014);
    voice.grain.frequency.setTargetAtTime(380*value.pitch,now,.017);
    voice.pulse.frequency.setTargetAtTime(value.pulse,now,.018);
    voice.elasticLevel.gain.setTargetAtTime(elastic,now,.008);
    voice.grainMix.gain.setTargetAtTime(grain,now,.008);
    voice.output.gain.setTargetAtTime(value.volume*.54,now,.006);
  }

  function updateSteppedVoice(voice, value, now) {
    // Keep the oscillators running. Re-articulate the envelope at each
    // boundary on the elapsed-time grid instead of replaying audio files.
    var step = Math.floor(value.elapsed * 8 + .00001);
    var degree = Math.min(step, stepRatios.length - 1);
    if (voice.lastStep !== step) {
      voice.lastStep = step;
      var pitch = 222 * stepRatios[degree];
      voice.elastic.frequency.setTargetAtTime(pitch,now,.004);
      voice.overtone.frequency.setTargetAtTime(pitch*2,now,.004);
      var accent = step >= stepRatios.length ? .67 : degree === 0 ? 1 : .88 + .012 * degree;
      var envelope = voice.elasticLevel.gain;
      envelope.cancelScheduledValues(now);
      envelope.setValueAtTime(.015,now);
      envelope.linearRampToValueAtTime(accent,now+.007);
      envelope.exponentialRampToValueAtTime(.022,now+.109);
    }
    voice.grainMix.gain.setTargetAtTime(0,now,.008);
    voice.output.gain.setTargetAtTime(value.volume*.80,now,.004);
  }

  function stop(audio, voice) {
    var now = audio.currentTime;
    var tail = settings.fadeMs / 1000;
    voice.output.gain.setTargetAtTime(0,now,tail/6);
    voice.nodes.forEach(function (node) { node.stop(now+tail); });
    voice.nodes[0].onended = function () { voice.output.disconnect(); };
  }

  function cancelRelease() {
    if (!releaseVoice) return;
    releaseVoice.disconnect();
    releaseVoice = null;
  }

  function release(audio) {
    cancelRelease();
    var now = audio.currentTime;
    var duration = settings.releaseMs/1000;
    var shape = {A:[510,760,270,.30],B:[610,800,200,.25],C:[540,790,240,.28],D:[660,825,315,.25]}[settings.scheme];
    var oscillator = audio.createOscillator();
    var envelope = audio.createGain();
    oscillator.type = settings.scheme === 'B' ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(shape[0],now);
    oscillator.frequency.exponentialRampToValueAtTime(shape[1],now+duration*.16);
    oscillator.frequency.exponentialRampToValueAtTime(shape[2],now+duration);
    envelope.gain.setValueAtTime(.001,now);
    envelope.gain.exponentialRampToValueAtTime(shape[3],now+.006);
    envelope.gain.exponentialRampToValueAtTime(.001,now+duration);
    oscillator.connect(envelope);
    envelope.connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now+duration);
    releaseVoice = envelope;
    oscillator.onended = function () {
      if (releaseVoice === envelope) cancelRelease();
    };
  }

  root.ChargeFeel = {settings:settings, defaults:defaults, controls:controls,
    sample:sample, start:start, update:update, stop:stop, release:release, cancelRelease:cancelRelease};
}(window));
