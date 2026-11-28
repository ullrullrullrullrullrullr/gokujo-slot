/* 極上人生スロット — stage3d.js（舞台のキャラを 3D モデルにする）  window.STAGE3D
 *
 * 置き場所は今までどおり DOM（.actor .fig）が決める。3D はその枠の足元に合わせて立つだけ。
 * 読めなかったキャラは .actor に g3 が付かず、今までの絵のまま遊べる。
 *   STAGE3D.attach([{ id, el, fig, av }])  … 試合の開始時。el=.actor、fig=.fig、av=svg.av（data-mood を読む）
 *   STAGE3D.anim(k, name)                  … hop / bighop / shake / fall / cast / squash / freeze / walk / blast
 *   STAGE3D.detach()                       … タイトルに戻るとき
 */
(function(){
'use strict';
var GID = { maro:'marokichi', tanaka:'tanakappa' };
/* 【頭身】は○、【見下ろしの角度】は○ラジアン、【身長の基準】は○m が枠の高さになる */
/* 座るもの：【座面を下げる量】は○（太ももが座面に埋まらない）、【ひざ裏のすき間】は○（すねが座面の前に埋まらない）、【ひじ掛けと肩のすき間】は○ */
var PARAM = { heads:4.6, tilt:.16, href:1.98, turn:.22, topK:1.2, sink:.115, calf:.16, arm:.2 };
var LIBS = ['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js', 'lib/look-toon.js', 'lib/chars.js', 'lib/chars-glb.js'];
var vacHold = null, vacant = false, RS = null, rgen = 0;
var T, C, renderer, scene, cam, canvas, libP = null, actors = [], gen = 0, raf = 0, dead = false, W = 0, H = 0;

function script(src){ return new Promise(function(res, rej){ var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function(){ rej(new Error(src)); }; document.head.appendChild(s); }); }
function libs(){
  if (libP) return libP;
  window.GOKUJO_GLB = { base:'models/', ids:[] };   // 先読みなし。出るキャラだけ後から読む
  libP = LIBS.reduce(function(p, src){ return p.then(function(){ return script(src); }); }, Promise.resolve()).then(function(){
    T = window.THREE; C = window.GOKUJO_CHARS_GLB; if (!T || !C) throw new Error('3D の部品が読めない');
    var stage = document.getElementById('stage');
    canvas = document.createElement('canvas'); canvas.id = 'gl'; stage.insertBefore(canvas, document.getElementById('cast'));
    renderer = new T.WebGLRenderer({ canvas:canvas, antialias:true, alpha:true }); renderer.setClearColor(0, 0);
    scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xffffff, 0xc2ccda, .62));
    var sun = new T.DirectionalLight(0xfff2de, .5); sun.position.set(-6, 13, 9); scene.add(sun);
    cam = new T.OrthographicCamera(0, 1, 1, 0, .1, 6000); cam.position.z = 3000;
    return C.ready;
  }).catch(function(e){ dead = true; document.getElementById('stage').classList.remove('s3d'); if (window.console) console.warn('[stage3d] 絵のまま続けます', e); throw e; });
  return libP;
}

/* ---------- 座るもの（役職ごと）。原点は足元、座面の高さ h、キャラは +z を向く ---------- */
var gBox, gCyl, gSph;
function M(parent, geo, hex, x, y, z, sx, sy, sz, ol){ var m = new T.Mesh(geo, C.toonMat(hex)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); if (ol !== 0) C.outline(m, ol || .012); return m; }
function B(p, hex, x, y, z, sx, sy, sz, ol){ return M(p, gBox, hex, x, y, z, sx, sy, sz, ol); }
function Cy(p, hex, x, y, z, r, h, ol){ return M(p, gCyl, hex, x, y, z, r, h, r, ol); }
function label(p, text, x, y, z, w, h, col){   // 箱の正面に貼る文字
  var c = document.createElement('canvas'); c.width = 256; c.height = 128; var g = c.getContext('2d');
  g.fillStyle = col; g.font = '900 84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 68);
  var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map:new T.CanvasTexture(c), transparent:true })); m.position.set(x, y, z); p.add(m); return m;
}
var SEAT = [
  function(g){ B(g, '#cdb85c', 0, .012, .12, 1.2, .024, .86, .01); for (var i = -4; i <= 4; i++) B(g, '#b09a40', i*.13, .026, .12, .012, .004, .84, 0); B(g, '#6d5b1a', -.6, .014, .12, .05, .03, .86, .008); B(g, '#6d5b1a', .6, .014, .12, .05, .03, .86, .008); },   // ござ
  function(g, h){ B(g, '#cf9450', 0, h/2, .1, .56, h, .46); B(g, '#a56f33', 0, h+.003, .1, .1, .006, .46, 0); label(g, 'みかん', 0, h*.5, .335, .44, .22, '#8a3d10'); },   // みかん箱
  function(g, h){ var x = .2, zf = .3, zb = -.1, c = '#c3c9d4';   // パイプ椅子
    [[-x,zf],[x,zf]].forEach(function(p){ Cy(g, c, p[0], h/2, p[1], .016, h, .008); }); [[-x,zb],[x,zb]].forEach(function(p){ Cy(g, c, p[0], (h+.46)/2, p[1], .016, h+.46, .008); });
    B(g, '#46506a', 0, h-.02, .1, .46, .04, .44); B(g, '#46506a', 0, h+.36, zb+.01, .44, .17, .03); },
  function(g, h){ var c = '#3a3f4d';   // 事務椅子
    for (var i = 0; i < 5; i++){ var a = i/5*Math.PI*2, m = B(g, '#22252e', Math.sin(a)*.15, .05, .08+Math.cos(a)*.15, .05, .035, .3, .008); m.rotation.y = a; M(g, gSph, '#111319', Math.sin(a)*.29, .03, .08+Math.cos(a)*.29, .03, .03, .03, 0); }
    Cy(g, '#8a90a0', 0, h/2, .08, .028, h-.08, .008); B(g, c, 0, h-.04, .1, .5, .08, .46); var b = B(g, c, 0, h+.36, -.17, .46, .52, .07); b.rotation.x = -.08; Cy(g, '#22252e', 0, h+.06, -.15, .02, .2, .008); },
  function(g, h){ var c = '#8a5630', d = '#3a2212';   // 革の椅子
    [[-.29,.3],[.29,.3],[-.29,-.12],[.29,-.12]].forEach(function(p){ B(g, d, p[0], (h-.14)/2, p[1], .06, h-.14, .06, .008); });
    B(g, c, 0, h-.07, .09, .7, .14, .52); B(g, c, 0, h+.36, -.2, .7, .76, .13); B(g, '#a56a3c', 0, h+.4, -.13, .5, .5, .02, 0); B(g, c, -.38, h+.1, .09, .1, .2, .5); B(g, c, .38, h+.1, .09, .1, .2, .5); },
  function(g, h){ var c = '#c0304a', d = '#5a0f1c';   // ソファ
    B(g, d, 0, (h-.18)/2, .08, .8, h-.18, .5); B(g, c, 0, h-.09, .09, .8, .18, .54); B(g, c, 0, h+.26, -.22, .8, .56, .15); B(g, c, -.45, h+.07, .09, .15, .34, .56); B(g, c, .45, h+.07, .09, .15, .34, .56);
    B(g, '#d84a62', 0, h+.005, .1, .7, .01, .42, 0); },
  function(g, h){ var c = '#e6b422', d = '#a87c0c', r = '#b3203a';   // 玉座
    B(g, c, 0, (h-.08)/2, .08, .74, h-.08, .58); B(g, d, 0, .04, .08, .82, .08, .6); B(g, r, 0, h-.04, .1, .54, .08, .46);
    B(g, c, 0, h+.66, -.24, .76, 1.32, .11); B(g, r, 0, h+.6, -.18, .52, .96, .02, 0); B(g, c, -.36, h+.13, .08, .11, .26, .52); B(g, c, .36, h+.13, .08, .11, .26, .52);
    M(g, gSph, c, -.36, h+.3, .32, .075, .075, .075, .008); M(g, gSph, c, .36, h+.3, .32, .075, .075, .075, .008);
    M(g, gSph, c, -.34, h+1.38, -.24, .09, .09, .09, .008); M(g, gSph, c, .34, h+1.38, -.24, .09, .09, .09, .008);
    var gem = new T.Mesh(new T.OctahedronGeometry(.12, 0), new T.MeshBasicMaterial({ color:0x7fe9ff })); gem.position.set(0, h+1.46, -.24); g.add(gem); C.outline(gem, .012); g.userData.gem = gem; },
];
var DAIS = { 4:['#5a4fb0', 1.0], 5:['#8c1f30', 1.2], 6:['#d9a514', 1.15] };
var FRONT = [0, .33, .32, .33, .35, .36, .38], INNER = [0, 0, 0, 0, .33, .375, .305];   // 座面の前の端、ひじ掛けの内側（作ったままの寸法）
/* fit = { th:太ももの長さ, sh:肩の幅の半分, k:体の大きさ }。座る人に合わせて、座面を後ろへずらし、ひじ掛けを広げる */
function buildSeat(rank, h, hd, fit){
  if (!gBox){ gBox = new T.BoxGeometry(1, 1, 1); gCyl = new T.CylinderGeometry(1, 1, 1, 12); gSph = new T.SphereGeometry(1, 14, 10); }
  var g = new T.Group(), body = new T.Group(); g.add(body); g.userData.body = body; SEAT[rank](body, h); if (body.userData.gem) g.userData.gem = body.userData.gem;
  if (fit && rank > 0){
    body.position.z = -Math.max(0, FRONT[rank]-(fit.th-PARAM.calf*fit.k));
    if (INNER[rank]) body.scale.x = Math.max(1, (fit.sh+PARAM.arm*fit.k)/INNER[rank]);
  }
  var d = DAIS[rank];
  if (d && hd > .01){ B(g, d[0], 0, -hd/2, .12, d[1], hd, .95); if (rank === 6){ B(g, '#b8860b', 0, -hd*.75, .16, d[1]+.3, hd*.5, 1.1); B(g, '#b3203a', 0, .004, .34, .4, .008, .5, 0); } }
  return g;
}
/* 座り方：足は椅子に座る形のまま、上半身だけ感情のポーズにする。ござ（floor）は足を前に投げ出す */
function sit(a, pose, t, floor){
  var g = a.g, u = g.userData.rig, J = u.J, k = u.H/1.7;
  if (pose === 'idle'){
    C.pose(g, 'type', t);
    J.spine.rotation.x = .04; J.neck.rotation.x = 0; J.head.rotation.x = Math.sin(t*1.1)*.03; J.head.rotation.z = Math.sin(t*.7)*.03;
    J.lSh.rotation.set(-.5, 0, u.armOut*.5); J.rSh.rotation.set(-.5, 0, -u.armOut*.5); J.lEl.rotation.set(-.7, 0, 0); J.rEl.rotation.set(-.7, 0, 0); J.lHand.rotation.set(0, 0, 0); J.rHand.rotation.set(0, 0, 0);
    if (a.rank === 6){ J.lSh.rotation.set(-.25, 0, u.armOut+.34); J.rSh.rotation.set(-.25, 0, -(u.armOut+.34)); J.lEl.rotation.set(-1.15, 0, 0); J.rEl.rotation.set(-1.15, 0, 0); J.spine.rotation.x = -.06; }   // ひじ掛けに腕を置いてふんぞり返る
  } else {
    C.pose(g, 'type', 0); var by = J.body.position.y;
    C.pose(g, pose, t); J.body.position.set(0, by, 0);
  }
  J.lHip.rotation.set(-Math.PI/2, 0, .05); J.rHip.rotation.set(-Math.PI/2, 0, -.05); J.lKn.rotation.set(1.5, 0, 0); J.rKn.rotation.set(1.5, 0, 0);
  if (floor){ J.lHip.rotation.set(-1.72, 0, .12); J.rHip.rotation.set(-1.72, 0, -.12); J.lKn.rotation.x = .5; J.rKn.rotation.x = .42; J.body.position.y = -u.L+.085*k; if (pose === 'idle') J.spine.rotation.x = .1; }
  if (u.skirtUp){ u.skirtUp.rotation.x = (J.lHip.rotation.x+J.rHip.rotation.x)/2; if (u.skirtLow) u.skirtLow.rotation.x = (J.lKn.rotation.x+J.rKn.rotation.x)/2; }
}

function prop(a, on){ var u = a.g.userData; if (!u.props || !u.props.scythe || a.scy === on) return; a.scy = on; u.setProp('scythe', on); }
/* ---------- 動き ---------- */
function K(u, pts){   // 折れ線の補間。pts = [[u, v], ...]
  if (u <= pts[0][0]) return pts[0][1];
  for (var i = 1; i < pts.length; i++) if (u <= pts[i][0]){ var a = pts[i-1], b = pts[i], k = (u-a[0])/(b[0]-a[0] || 1); k = k*k*(3-2*k); return a[1]+(b[1]-a[1])*k; }
  return pts[pts.length-1][1];
}
var DUR = { hop:.45, bighop:.9, shake:.5, fall:1.3, cast:.7, squash:1.3, freeze:1.4, walk:1.5, blast:2.4 };
function motion(a, now){
  var m = a.mot, h = a.rank > 0 ? a.sitH : 0, an = a.anim, name = an && an.name, u = an ? (now-an.t0)/DUR[name] : 2;
  m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1); m.visible = true;
  if (PARAM.dbg){ name = PARAM.dbg[0]; u = PARAM.dbg[1]; }   // 確認用：動きの途中で止める
  a.u = u;
  if (u >= 1){ a.anim = null; return null; }
  if (name === 'hop'){ m.position.y = K(u, [[0,0],[.3,.36],[.6,0]]); var s = K(u, [[0,1],[.3,1.06],[.6,.9],[1,1]]); m.scale.set(2-s, s, 2-s); }
  else if (name === 'bighop'){ m.position.y = K(u, [[0,0],[.35,.9],[.65,.9],[.85,0]]); m.rotation.y = K(u, [[0,0],[.85,Math.PI*2]]); var b = K(u, [[0,.8],[.3,1],[.7,1],[.85,.8],[1,1]]); m.scale.set(1.5-b*.5, b, 1.5-b*.5); }
  else if (name === 'shake'){ var w = Math.sin(u*Math.PI*5)*(1-u*.4); m.position.x = w*.14; m.rotation.z = -w*.1; }
  else if (name === 'fall'){ var fz = K(u, [[0,0],[.15,.35],[.3,-1.5],[.8,-1.5],[1,0]]); if (h){ m.rotation.z = fz*.16; m.rotation.x = K(u, [[0,0],[.3,-.2],[.8,-.2],[1,0]]); } else { m.rotation.z = fz; m.position.y = K(u, [[0,0],[.3,.12],[.8,.12],[1,0]]); } }   // 椅子の上ではのけぞるだけ
  else if (name === 'cast'){ var c = K(u, [[0,1],[.4,1.22],[1,1]]); m.scale.set(c, c, c); }
  else if (name === 'squash'){ var q = K(u, [[0,1],[.12,.22],[.75,.22],[1,1]]); m.scale.set(1+(1-q)*.6, q, 1+(1-q)*.6); }
  else if (name === 'freeze'){ m.scale.setScalar(1.02); }
  else if (name === 'walk'){ m.position.y = Math.abs(Math.sin(u*DUR.walk*11))*.05; }
  else if (name === 'blast'){
    m.position.x = K(u, [[0,0],[.08,0],[.3,.5],[.55,1],[.56,0]]); m.position.y = K(u, [[0,0],[.08,0],[.3,4.4],[.55,7],[.78,5],[.88,0]]);
    m.rotation.z = K(u, [[0,0],[.08,0],[.55,-18.8],[.56,0]]);
    var sy = K(u, [[0,1],[.08,.7],[.3,.7],[.55,.4],[.78,1],[.88,.6],[1,1]]), sx = K(u, [[0,1],[.08,1.3],[.3,.7],[.55,.4],[.78,1],[.88,1.2],[1,1]]); m.scale.set(sx, sy, sx);
    m.visible = !(u > .56 && u < .78);
  }
  if (h && name !== 'blast' && name !== 'walk' && name !== 'bighop'){   // 座面の高さの点が動かないようにする（つぶれても椅子にめり込まない）
    var rz = m.rotation.z, sy = m.scale.y; m.position.x += Math.sin(rz)*sy*h; m.position.y += h-Math.cos(rz)*sy*h; m.position.z += Math.sin(m.rotation.x)*sy*h*-1;
  }
  return name;
}
function frame(ms){
  raf = requestAnimationFrame(frame);
  if (!renderer || !actors.length || !canvas.offsetParent || (RS && RS.on)) return;
  var stage = canvas.parentNode, sr = stage.getBoundingClientRect(), w = Math.round(sr.width), h = Math.round(sr.height); if (!w || !h) return;
  if (w !== W || h !== H){ W = w; H = h; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); cam.right = w; cam.top = h; cam.updateProjectionMatrix(); }
  var now = ms/1000;
  for (var i = 0; i < actors.length; i++){
    var a = actors[i]; if (!a.g) continue;
    var ar = a.el.getBoundingClientRect(), f = a.fig, fh = f.offsetHeight, x = ar.left-sr.left+f.offsetLeft+f.offsetWidth/2, y = sr.bottom-(ar.top+f.offsetTop+fh);
    var s = fh/PARAM.href; a.hold.position.set(x, y, a.me ? 60 : 0); a.hold.scale.setScalar(s);
    var rank = +a.el.dataset.rank || 0, dh = a.dais ? a.dais.offsetHeight : 0;
    if (rank !== a.rank || Math.abs(dh-a.dh) > 1){   // 役職が変わったら座るものを替える（ぽんと出る）
      if (a.seat) a.tilt.remove(a.seat);
      if (rank !== a.rank) a.st0 = now; a.rank = rank; a.dh = dh; a.seat = buildSeat(rank, a.sitH, dh/s, a.fit); a.tilt.add(a.seat);
    }
    var sp = Math.min(1, (now-a.st0)/.28); sp = 1+Math.sin(sp*Math.PI)*.16; a.seat.userData.body.scale.y = 1/sp; a.seat.scale.set(sp, 1, sp);
    if (a.seat.userData.gem) a.seat.userData.gem.rotation.y = now*(a.glow && now-a.glow < 1.8 ? 9 : 1.5);
    if (a.glow){   // 就任：玉座の後ろに金色の光が広がって消える
      var gu = (now-a.glow)/1.8;
      if (!a.halo){ a.halo = new T.Mesh(new T.CircleGeometry(1, 40), new T.MeshBasicMaterial({ color:0xffe27a, transparent:true, depthWrite:false })); a.tilt.add(a.halo); }
      if (gu >= 1 || rank !== 6){ a.halo.visible = false; a.glow = 0; }
      else { a.halo.visible = true; a.halo.position.set(0, a.sitH+.7, -.45); a.halo.scale.setScalar(.4+1.3*(1-Math.pow(1-gu, 3))); a.halo.material.opacity = (gu < .15 ? gu/.15 : 1-(gu-.15)/.85)*.85; }
    }
    a.hold.rotation.y = (w/2-x)/w*PARAM.turn*2+(PARAM.yaw || 0);   // 少しだけ真ん中を向く
    var an = motion(a, now), cl = a.el.classList, mood = a.av.dataset.mood, t = now+a.seed;
    var pose = an === 'walk' ? 'walk' : an === 'bighop' ? 'wave' : cl.contains('yami') ? 'shy' : cl.contains('stun') ? 'bow' : mood === 'happy' ? 'laugh' : mood === 'shock' ? 'surprise' : 'idle';
    if (pose !== a.pose){ a.pose = pose; a.pt0 = now; }
    if (an === 'freeze') t = a.ft; else a.ft = t;
    var up = (an === 'fall' && rank === 0) || an === 'blast' || an === 'walk' || an === 'bighop', pt = pose === 'surprise' ? now-a.pt0 : t;   // 吹っ飛ぶ・歩く・大ジャンプは立つ
    if (up) C.pose(a.g, pose, pt); else sit(a, pose, pt, rank === 0);
    prop(a, up);   // たなかっぱの大鎌：座っている間は背もたれに刺さるのでしまう
    a.g.rotation.y = !up && rank === 0 ? (x < w/2 ? .75 : -.75) : 0; a.g.position.z = !up && rank === 0 ? -.12 : 0; a.g.position.y = an === 'blast' ? (a.u < .56 ? a.sitH : 0) : up && rank > 0 ? a.sitH : 0;   // 歩く・大ジャンプは座面の上に立つ   // ござは横向きに足を投げ出す（足が名札に隠れない）
    var hp = Math.round((a.top+a.g.userData.rig.J.body.position.y)*s); if (Math.abs(hp-a.hp) > 1){ a.hp = hp; f.style.setProperty('--hp', hp+'px'); }   // 頭のてっぺんの高さ（王冠・雨雲を置く）
    var face = pose === 'idle' && (mood === 'tired' || mood === 'yami') ? 'sad' : an === 'fall' || an === 'squash' || an === 'blast' ? 'surprise' : null;
    if (face !== a.face){ a.face = face; a.g.userData.setFace(face); }
  }
  if (vacHold){
    vacHold.visible = vacant && !!actors.length;
    if (vacHold.visible){ var f0 = actors[0].fig.offsetHeight/PARAM.href*.82; vacHold.position.set(w/2, h*.3, -900); vacHold.scale.setScalar(f0*(1+Math.sin(now*2.2)*.015)); vacHold.userData.gem.rotation.y = now*1.5; }
  }
  renderer.render(scene, cam);
}

/* ---------- 結果画面：別のキャンバスにキャラを並べる ----------
 * STAGE3D.showcase(canvas, [{ id, el, pose, sit, face }])
 *   el の下辺の真ん中が足元、el の高さが身長の目安。sit に役職を入れると、その椅子に座る
 *   el に 'on' クラスが付いたときに、ぽんと出てくる。読めたキャラの el には g3 を付ける
 */
function showcase(cv, list){
  if (dead) return;
  hideShowcase(); var my = ++rgen;
  libs().then(function(){
    if (my !== rgen || !cv.isConnected) return;
    var r = new T.WebGLRenderer({ canvas:cv, antialias:true, alpha:true }); r.setClearColor(0, 0);
    var sc = new T.Scene(); sc.add(new T.HemisphereLight(0xffffff, 0xc2ccda, .66)); var l = new T.DirectionalLight(0xfff2de, .55); l.position.set(-6, 13, 9); sc.add(l);
    var cm = new T.OrthographicCamera(0, 1, 1, 0, .1, 6000); cm.position.z = 3000;
    RS = { on:true, r:r, sc:sc, cm:cm, cv:cv, W:0, H:0, slots:[] };
    list.forEach(function(o, i){
      var id = GID[o.id] || o.id;
      C.load(id).then(function(ok){
        if (my !== rgen || !ok) return;
        var g = C.make(id, PARAM.heads); if (!g.userData.isGLB) return;
        var hold = new T.Group(), tilt = new T.Group(), mot = new T.Group(); tilt.rotation.x = PARAM.tilt; hold.add(tilt); tilt.add(mot); mot.add(g);
        var sh = new T.Mesh(new T.CircleGeometry(.42, 24), new T.MeshBasicMaterial({ color:0x0b0920, transparent:true, opacity:.35, depthWrite:false })); sh.rotation.x = -Math.PI/2; sh.position.y = .004; tilt.add(sh);
        var rg = g.userData.rig, kk = rg.H/1.7; C.pose(g, 'type', 0);
        var a = { g:g, rank:o.sit == null ? -1 : o.sit, sitH:Math.max(.2, rg.L+rg.J.body.position.y-PARAM.sink*kk), fit:{ th:Math.abs(rg.J.lKn.position.y), sh:+rg.shX || .12, k:kk } };
        if (o.sit != null){ var seat = buildSeat(o.sit, a.sitH, 0, a.fit); tilt.add(seat); a.seat = seat; }
        if (o.face) g.userData.setFace(o.face);
        prop(a, o.sit == null);
        hold.visible = false; sc.add(hold);
        RS.slots.push({ o:o, a:a, hold:hold, mot:mot, t0:-1, seed:i*1.3 }); o.el.classList.add('g3');
      });
    });
    var loop = function(ms){
      if (!RS || RS.r !== r) return;
      if (!cv.isConnected){ hideShowcase(); return; }
      requestAnimationFrame(loop);
      var cr = cv.getBoundingClientRect(), w = Math.round(cr.width), h = Math.round(cr.height); if (!w || !h) return;
      if (w !== RS.W || h !== RS.H){ RS.W = w; RS.H = h; r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); r.setSize(w, h, false); cm.right = w; cm.top = h; cm.updateProjectionMatrix(); }
      var now = ms/1000;
      RS.slots.forEach(function(s){
        var el = s.o.el, on = el.classList.contains('on') && el.offsetParent; s.hold.visible = !!on; if (!on){ s.t0 = -1; return; }
        if (s.t0 < 0) s.t0 = now;
        var er = el.getBoundingClientRect(), fh = er.height, x = er.left-cr.left+er.width/2, y = cr.bottom-er.bottom, k = fh/PARAM.href*(s.o.scale || 1);
        var u = Math.min(1, (now-s.t0)/.35), pop = u < 1 ? .2+.8*(1-Math.pow(1-u, 3))+Math.sin(u*Math.PI)*.15 : 1;
        s.hold.position.set(x, y, 0); s.hold.scale.setScalar(k*pop);
        var t = now+s.seed;
        if (s.a.rank >= 0) sit(s.a, s.o.pose || 'idle', t, s.a.rank === 0); else C.pose(s.a.g, s.o.pose || 'idle', t);
      });
      r.render(sc, cm);
    };
    requestAnimationFrame(loop);
  }).catch(function(){});
}
function hideShowcase(){ rgen++; if (RS){ RS.on = false; try{ RS.r.dispose(); RS.r.forceContextLoss(); }catch(e){} RS = null; } }

/* ---------- 出し入れ ---------- */
function clear(){ actors.forEach(function(a){ if (a.hold) scene.remove(a.hold); a.el.classList.remove('g3'); }); actors = []; }
function attach(list){
  hideShowcase();
  if (dead) return;
  var my = ++gen;
  document.getElementById('stage').classList.add('s3d');
  return libs().then(function(){
    if (my !== gen) return; clear();
    if (!vacHold){ vacHold = new T.Group(); var vt = new T.Group(); vt.rotation.x = PARAM.tilt; var vs = buildSeat(6, .46, 0, null); vt.add(vs); vacHold.add(vt); vacHold.userData.gem = vs.userData.gem; vacHold.visible = false; scene.add(vacHold); }
    actors = list.map(function(o, i){ return { id:GID[o.id] || o.id, el:o.el, fig:o.fig, av:o.av, dais:o.el.querySelector('.dais'), me:o.el.classList.contains('me'), rank:-1, dh:0, st0:-9, seat:null, hp:0, g:null, anim:null, pose:'', face:null, seed:i*1.7, pt0:0, ft:0 }; });
    if (!raf) raf = requestAnimationFrame(frame);
    return Promise.all(actors.map(function(a){
      return C.load(a.id).then(function(ok){
        if (my !== gen || !ok) return;
        var g = C.make(a.id, PARAM.heads); if (!g.userData.isGLB) return;
        var hold = new T.Group(), tilt = new T.Group(), mot = new T.Group(); tilt.rotation.x = PARAM.tilt; hold.add(tilt); tilt.add(mot); mot.add(g);
        var sh = new T.Mesh(new T.CircleGeometry(.42, 24), new T.MeshBasicMaterial({ color:0x0b0920, transparent:true, opacity:.4, depthWrite:false })); sh.rotation.x = -Math.PI/2; sh.position.y = .004; tilt.add(sh);
        a.top = g.userData.eyeY+g.userData.rig.hr*PARAM.topK; C.pose(g, 'type', 0); var rg = g.userData.rig, kk = rg.H/1.7; a.sitH = Math.max(.2, rg.L+rg.J.body.position.y-PARAM.sink*kk); a.fit = { th:Math.abs(rg.J.lKn.position.y), sh:+rg.shX || .12, k:kk };
        a.g = g; a.hold = hold; a.tilt = tilt; a.mot = mot; scene.add(hold); a.el.classList.add('g3');
      }).catch(function(){});
    }));
  }).catch(function(){});   // 読めなくても止めない（絵のまま遊ぶ）
}
function glow(k){ var a = actors[k]; if (a) a.glow = performance.now()/1000; }
function anim(k, name){ var a = actors[k]; if (a && a.g && DUR[name]) a.anim = { name:name, t0:performance.now()/1000 }; }
function detach(){ hideShowcase(); gen++; vacant = false; if (vacHold) vacHold.visible = false; if (scene) clear(); if (renderer && W){ renderer.clear(); } }

window.STAGE3D = { glow:glow, showcase:showcase, hideShowcase:hideShowcase, vacant:function(v){ vacant = !!v; }, attach:attach, anim:anim, detach:detach, PARAM:PARAM, get actors(){ return actors; }, preload:function(ids){ if (dead) return; libs().then(function(){ (ids || []).forEach(function(id){ C.load(GID[id] || id).catch(function(){}); }); }).catch(function(){}); } };
})();
