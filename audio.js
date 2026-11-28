/* 極上人生スロット — audio.js（効果音と BGM）  window.AUD
 *
 * 効果音：sfx/<名前>.wav（Lumina SFX で書き出したもの。元の録音は CC0。sfx/CREDITS.json）
 * BGM   ：ここで音を組み立てて鳴らす（素材ファイルなし）。title / game / last の3曲
 * 音量  ：効果音と BGM を別々に。localStorage 'jinsei-vol' に保存
 *
 *   AUD.unlock()                 … 最初のタップで呼ぶ（スマホは触るまで音が出せない）
 *   AUD.sfx(name, {v, rate, at}) … 効果音。v=音量の倍率、rate=再生速度（音の高さ）、at=何秒後
 *   AUD.bgm(mode)                … 'title' | 'game' | 'last' | null（止める）
 *   AUD.stinger(name)            … 'go'（スタート）の短いフレーズ
 *   AUD.out()                    … 効果音の出口（今までの beep をここにつなぐ）
 *   AUD.vol / AUD.setVol(kind, v)… kind は 'sfx' | 'bgm'、v は 0〜1
 */
(function(){
'use strict';
var NAMES = ['ui-tap','ui-click','bet','spin','reel-stop','reach','hit','coins','win','promote','skull','neta','charge','fall','gase','shield','hush','settai','nope','mash','count','go','bell','coin','done','implode','pop','stamp'];
/* 【BGM の音量の基準】は○、【効果音の音量の基準】は○。つまみの 100% がこの大きさ */
var PARAM = { bgmLevel:.32, sfxLevel:.9, lookahead:.35, tick:50 };
var Q = new URLSearchParams(location.search), OFF = !!Q.get('auto');
var ctx = null, master, sfxG, bgmG, buf = {}, loading = false, noise = null;
var vol = { sfx:.8, bgm:.5 };
try{
  var sv = JSON.parse(localStorage.getItem('jinsei-vol') || 'null');
  if (sv) vol = { sfx:+sv.sfx, bgm:+sv.bgm };
  else if (localStorage.getItem('jinsei-mute') === '1') vol = { sfx:0, bgm:0 };   // 前の「音オフ」を引き継ぐ
}catch(e){}

function init(){
  if (ctx || OFF) return ctx;
  try{ ctx = new (window.AudioContext || window.webkitAudioContext)(); }catch(e){ return null; }
  master = ctx.createGain(); master.connect(ctx.destination);
  sfxG = ctx.createGain(); sfxG.connect(master);
  bgmG = ctx.createGain(); bgmG.connect(master);
  applyVol();
  var n = ctx.sampleRate, b = ctx.createBuffer(1, n, n), d = b.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random()*2-1; noise = b;
  return ctx;
}
function applyVol(){ if (!ctx) return; sfxG.gain.value = vol.sfx*vol.sfx*PARAM.sfxLevel; bgmG.gain.value = vol.bgm*vol.bgm*PARAM.bgmLevel; }   // つまみは2乗で効かせる（耳の感じ方に近い）
function load(){
  if (loading || !ctx) return; loading = true;
  NAMES.forEach(function(n){
    fetch('sfx/'+n+'.wav').then(function(r){ if (!r.ok) throw 0; return r.arrayBuffer(); })
      .then(function(a){ return new Promise(function(res, rej){ ctx.decodeAudioData(a, res, rej); }); })
      .then(function(b){ buf[n] = b; }).catch(function(){});
  });
}
function unlock(){
  if (OFF || !init()) return;
  if (ctx.state === 'suspended') ctx.resume();
  load();
  if (want && !seq.on) startSeq();
}
function sfx(name, o){
  if (!ctx || !vol.sfx) return; var b = buf[name]; if (!b) return; o = o || {};
  var s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime+(o.at || 0);
  s.buffer = b; s.playbackRate.value = (o.rate || 1)*(o.exact ? 1 : 1+(Math.random()-.5)*.05);   // 毎回少しだけ高さを揺らす
  g.gain.value = o.v == null ? 1 : o.v; s.connect(g); g.connect(sfxG); s.start(t);
}

/* ---------- BGM ---------- */
var mtof = function(m){ return 440*Math.pow(2, (m-69)/12); };
/* 王道進行（F G Em Am）。1小節16ステップ */
var CHORDS = [[53,57,60,65],[55,59,62,67],[52,55,59,64],[57,60,64,69]], ROOT = [41,43,40,45];
var MEL = [   // [ステップ, 音, 長さ]
  [[0,72,2],[2,69,2],[4,72,2],[6,74,2],[8,72,4],[12,69,2],[14,67,2]],
  [[0,74,2],[2,71,2],[4,74,2],[6,76,2],[8,74,6]],
  [[0,76,3],[3,74,1],[4,71,2],[6,67,2],[8,71,2],[10,74,2],[12,76,4]],
  [[0,72,2],[2,71,2],[4,69,4],[8,76,2],[10,74,2],[12,72,2],[14,71,2]],
];
var MEL2 = [   // 2周目：少し上で動く
  [[0,77,2],[2,76,2],[4,72,2],[6,69,2],[8,72,2],[10,74,2],[12,72,4]],
  [[0,74,3],[3,76,1],[4,79,4],[8,74,2],[10,71,2],[12,74,4]],
  [[0,76,2],[2,79,2],[4,76,2],[6,74,2],[8,71,4],[12,67,2],[14,71,2]],
  [[0,72,4],[4,76,4],[8,81,6]],
];
var BASS = [0,0,12,0,7,0,12,7];   // 8分の動き（根音から何半音上か）
var MODES = {
  title:{ bpm:100, drums:0, stab:0, pad:1, lead:'triangle', leadV:.09, bassT:'triangle', bassV:.22, hat:0 },
  game: { bpm:132, drums:1, stab:1, pad:0, lead:'square',   leadV:.05, bassT:'square',   bassV:.11, hat:8 },
  last: { bpm:152, drums:1, stab:1, pad:0, lead:'square',   leadV:.055, bassT:'square',  bassV:.12, hat:16, up:12 },
};
var want = null, seq = { on:false, mode:null, step:0, bar:0, loop:0, t:0, timer:0 };

function tone(type, f, t, d, v, opt){
  opt = opt || {};
  var o = ctx.createOscillator(), g = ctx.createGain(), out = g;
  o.type = type; o.frequency.setValueAtTime(f, t); if (opt.slide) o.frequency.exponentialRampToValueAtTime(f*opt.slide, t+d);
  if (opt.lp){ var fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = opt.lp; fl.Q.value = opt.q || 1; o.connect(fl); fl.connect(g); } else o.connect(g);
  var a = opt.a || .006, r = Math.min(opt.r || .06, d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t+a); g.gain.setValueAtTime(v, Math.max(t+a, t+d-r)); g.gain.linearRampToValueAtTime(0, t+d);
  out.connect(opt.dest || bgmG); o.start(t); o.stop(t+d+.02);
}
function hit(t, kind, v, dest){
  var D = dest || bgmG;
  if (kind === 'kick'){ var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t+.12); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t+.28); o.connect(g); g.connect(D); o.start(t); o.stop(t+.3); return; }
  var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g2 = ctx.createGain(), d = kind === 'snare' ? .14 : kind === 'open' ? .16 : .035;
  s.buffer = noise; f.type = kind === 'snare' ? 'bandpass' : 'highpass'; f.frequency.value = kind === 'snare' ? 1900 : 7200; f.Q.value = kind === 'snare' ? .8 : .6;
  g2.gain.setValueAtTime(v, t); g2.gain.exponentialRampToValueAtTime(.001, t+d); s.connect(f); f.connect(g2); g2.connect(D); s.start(t, Math.random()*.5); s.stop(t+d+.02);
  if (kind === 'snare') tone('triangle', 190, t, .08, v*.5, { slide:.6, dest:D });
}
function playStep(m, t, sd){
  var st = seq.step, bar = seq.bar, ch = CHORDS[bar], up = m.up || 0;
  if (m.drums){
    if (st === 0 || st === 8 || st === 10) hit(t, 'kick', .8);
    if (st === 4 || st === 12) hit(t, 'snare', .42);
    if (m.hat === 16 || st % 2 === 0) hit(t, st === 14 ? 'open' : 'hat', st % 4 === 2 ? .2 : .12);
    if (st === 0 && bar === 0 && m.hat === 16) hit(t, 'open', .3);
  }
  if (st % 2 === 0){ var b = ROOT[bar]+BASS[st/2]; tone(m.bassT, mtof(b), t, sd*1.7, m.bassV, { lp:m.bassT === 'square' ? 900 : 0 }); }
  if (m.stab && (st === 2 || st === 6 || st === 10 || st === 14)) ch.forEach(function(n){ tone('sawtooth', mtof(n+12), t, sd*.9, .022, { lp:2400, r:.04 }); });
  if (m.pad && st === 0) ch.forEach(function(n, i){ tone('triangle', mtof(n+12), t+i*.03, sd*15, .035, { a:.25, r:.6 }); });
  var phrase = seq.loop % 4;   // 4周で1まわり：A、A'、休み（分散和音）、A
  if (phrase === 2){ if (m.drums && st % 2 === 0) tone('triangle', mtof(ch[(st/2) % 4]+24), t, sd*1.5, .045); return; }
  var mel = (phrase === 1 ? MEL2 : MEL)[bar];
  for (var i = 0; i < mel.length; i++) if (mel[i][0] === st) tone(m.lead, mtof(mel[i][1]+up), t, sd*mel[i][2]*.92, m.leadV, { lp:m.lead === 'square' ? 3200 : 0, r:.05 });
}
function sched(){
  if (!ctx || !seq.on) return;
  var m = MODES[seq.mode]; if (!m) return;
  while (seq.t < ctx.currentTime+PARAM.lookahead){
    var sd = 60/m.bpm/4;
    if (seq.t > ctx.currentTime-.05) playStep(m, seq.t, sd);
    seq.t += sd; seq.step++;
    if (seq.step >= 16){
      seq.step = 0; seq.bar = (seq.bar+1) % 4; if (seq.bar === 0) seq.loop++;
      if (want !== seq.mode && seq.bar % 2 === 0){ if (!want){ stopSeq(); return; } seq.mode = want; m = MODES[want]; }   // 曲の切り替えは2小節の区切りで
    }
  }
}
function startSeq(){
  if (!ctx || !want) return;
  seq.on = true; seq.mode = want; seq.step = 0; seq.bar = 0; seq.loop = 0; seq.t = ctx.currentTime+.08;
  clearInterval(seq.timer); seq.timer = setInterval(sched, PARAM.tick); sched();
}
function stopSeq(){ seq.on = false; clearInterval(seq.timer); }
function bgm(mode){
  if (OFF) return;
  var was = want; want = mode || null;
  if (!ctx) return;
  if (!want){ stopSeq(); return; }
  if (!seq.on) startSeq();
  else if (was && MODES[was].bpm !== MODES[want].bpm && want === 'game' && was === 'title'){ startSeq(); }   // タイトル→試合はすぐ切り替える
}
function stinger(name, sec){
  if (!ctx || !vol.sfx) return; var t = ctx.currentTime+.02;
  if (name === 'roll'){   // ドラムロール：だんだん細かく、大きく
    var d = sec || 1.3, x = 0, k = 0; while (x < d){ var u = x/d; hit(t+x, 'snare', .12+.3*u, sfxG); x += .075-.045*u; k++; }
    hit(t+d, 'kick', 1, sfxG); hit(t+d, 'open', .5, sfxG); return;
  }
  if (name === 'heart'){ hit(t, 'kick', .95, sfxG); hit(t+.17, 'kick', .6, sfxG); return; }   // リーチの心音
  if (name === 'yokoku'){   // 予告：段階（1青 2緑 3赤 4金）が上がるほど高く、長く
    var lv = sec || 1, base = [0,76,79,83,88][lv];
    for (var i = 0; i < lv+1; i++) tone(lv >= 3 ? 'square' : 'triangle', mtof(base+i*(lv >= 3 ? 4 : 5)), t+i*.06, .12+(i === lv ? .25 : 0), .07+lv*.012, { lp:5000, dest:sfxG });
    if (lv >= 4){ hit(t, 'open', .4, sfxG); hit(t, 'kick', .9, sfxG); } return;
  }
  if (name === 'aww'){ tone('triangle', mtof(72), t, .18, .08, { dest:sfxG }); tone('triangle', mtof(67), t+.17, .45, .08, { slide:.7, dest:sfxG }); return; }   // おしい
  if (name === 'jackpot'){ stinger('fanfare'); [84,88,91,96].forEach(function(n, i){ tone('square', mtof(n), t+1.1+i*.05, .5, .05, { lp:6000, dest:sfxG }); }); return; }
  if (name === 'fanfare'){   // 勝者のファンファーレ
    var L = [[0,67,.12],[.13,72,.12],[.26,76,.12],[.39,79,.3],[.72,76,.12],[.85,79,.9]], B = [[0,48],[.39,55],[.85,60]];
    L.forEach(function(n){ tone('square', mtof(n[1]), t+n[0], n[2], .08, { lp:4000, dest:sfxG }); tone('square', mtof(n[1]-12), t+n[0], n[2], .04, { lp:2500, dest:sfxG }); });
    B.forEach(function(n){ tone('triangle', mtof(n[1]), t+n[0], .4, .16, { dest:sfxG }); });
    [60,64,67,72].forEach(function(n){ tone('sawtooth', mtof(n+12), t+.85, 1.1, .018, { lp:2600, a:.02, r:.5, dest:sfxG }); });
    hit(t, 'kick', .9, sfxG); hit(t+.39, 'kick', .9, sfxG); hit(t+.85, 'kick', 1, sfxG); hit(t+.85, 'open', .45, sfxG); return;
  }
  if (name === 'go') [72,76,79,84].forEach(function(n, i){ tone('square', mtof(n), t+i*.07, i === 3 ? .5 : .09, .09, { lp:3500, dest:sfxG }); });
}

document.addEventListener('visibilitychange', function(){ if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });   // 裏に回ったら止める（BGM が途切れ途切れになるのを防ぐ）

window.AUD = {
  unlock:unlock, sfx:sfx, bgm:bgm, stinger:stinger, PARAM:PARAM, NAMES:NAMES,
  out:function(){ return ctx ? sfxG : null; }, ctx:function(){ return ctx; }, loaded:function(){ return Object.keys(buf).length; }, playing:function(){ return seq.on ? seq.mode : null; },
  get vol(){ return vol; },
  setVol:function(k, v){ vol[k] = Math.max(0, Math.min(1, v)); applyVol(); try{ localStorage.setItem('jinsei-vol', JSON.stringify(vol)); }catch(e){} },
};
})();
