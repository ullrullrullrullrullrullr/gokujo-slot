/* 極上株式会社 — chars-glb.js（Blender 製 GLB モデル版の GOKUJO_CHARS）
 *
 * 使い方：three.js r128 → GLTFLoader → chars.js → chars-glb.js の順に読む。同じ API を window.GOKUJO_CHARS_GLB に出す（chars.js の window.GOKUJO_CHARS は残る）。
 *   GOKUJO_CHARS_GLB.ready                … 全 GLB の先読みが終わると解決する Promise（失敗した id は図形モデルに戻すので reject しない）
 *   GOKUJO_CHARS_GLB.onProgress = fn      … fn(done, total, id, ok)。読み込みは次のタスクで始まるので、script の直後に代入すれば間に合う
 *   make(id, heads)                   … ready の後は GLB の group を同期で返す。ready の前や読めなかった id は chars.js の図形モデル
 *   pose(group, name, t)              … chars.js の pose() をそのままボーンに当てる（ボーンの rest 回転は単位行列）
 *   group.userData.setFace(name)      … 'normal' | 'closed' | 'wink' | 'laugh' | 'surprise' | 'shy' | 'sad'。null で自動（ポーズに合わせる）に戻す
 *   group.userData.setProp(name, on)  … def.parts にある小物（たなかっぱの scythe）を出す／消す
 *   group.userData.props              … phone / tablet / file（ポーズが出し入れ）、harisen（stage が visible を切り替える）
 *   GOKUJO_CHARS_GLB.primitive            … 元の chars.js の API（比較用）。GOKUJO_CHARS_GLB.failed … GLB を読めなかった id
 * 設定（任意、読み込み前に）：window.GOKUJO_GLB = { base:'models/', ids:[...] }
 * Artifact は .glb を配信できないので、models/<id>.glb.txt（base64 の 1 行）を先に試し、だめなら .glb を読む。
 */
(function(){
'use strict';
var T = window.THREE, BASE = window.GOKUJO_CHARS;
if (!T || !BASE || BASE.isGLB || window.GOKUJO_CHARS_GLB) return;
var CFG = window.GOKUJO_GLB || {}, DIR = CFG.base || 'models/';
function GC(at, i, k){ return k === 0 ? at.getX(i) : k === 1 ? at.getY(i) : k === 2 ? at.getZ(i) : at.getW(i); }   // three r128 には BufferAttribute.getComponent が無い（r146 から）
var IDS = CFG.ids || Object.keys(BASE.DEFS);
var STATES = ['normal','closed','wink','laugh','surprise','shy','sad'], CS = 341/1024;
var OUT = 0x1b2130, PI = Math.PI;

/* ---------- 材質 ---------- */
var grad = BASE.toonMat('#ffffff').gradientMap;
var skinGrad = (function(){ var d = new Uint8Array([236,204,206, 255,255,255, 255,255,255]), g = new T.DataTexture(d, 3, 1, T.RGBFormat); g.minFilter = g.magFilter = T.NearestFilter; g.generateMipmaps = false; g.needsUpdate = true; return g; })();
var HULL_W = { face:.0055, hair:.005, silver:.0018, glass:.003, gold:.0025, star:.003, pink:.004, aqua:.003, lav:.004, white:.004, button:.003, dark:.004, hatin:.004, red:.003, cyan:.002, stick:.0015, flower:.002, earin:.002, bat:.003, bow:.004, ribbon:.004, rpink:.004, mint:.004, mintL:.003, fur:.005, tie:.003, obi:.003, orange:.003, plush:.003, blue:.004, tripo:.0022, _:.0065 };   // tripo：陰影を描き込んだ細かいモデル（まほろ）は細い輪郭
var hullMats = {};
function hullMat(w){
  if (hullMats[w]) return hullMats[w];
  var m = new T.MeshBasicMaterial({ color:OUT, side:T.BackSide, skinning:true });
  m.onBeforeCompile = function(sh){ sh.uniforms.olw = { value:w }; sh.vertexShader = 'uniform float olw;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize( normal ) * olw;'); };
  return (hullMats[w] = m);
}
function prepTex(tex, face){ tex.encoding = T.LinearEncoding; tex.format = T.RGBAFormat; if (face){ tex.minFilter = T.LinearFilter; tex.generateMipmaps = false; } else tex.anisotropy = 4; tex.needsUpdate = true; return tex; }
var DS = /^(haircap|bangs|hairin|cardi|cardi_s|skirt|frill\d*|.*_ds)$/;   // 原神式：髪の殻・布は両面描画の 1 枚
function toToon(src){
  if (src.name === 'lens') return new T.MeshBasicMaterial({ color:0xeaf6ff, transparent:true, opacity:.2, depthWrite:false, skinning:true, name:'lens' });
  var p = { gradientMap:src.name === 'skin' ? skinGrad : grad, skinning:true };
  if (src.map){ p.map = prepTex(src.map, false); p.color = new T.Color(0xffffff); } else p.color = src.color.clone().convertLinearToSRGB();
  if (DS.test(src.name)) p.side = T.DoubleSide;
  var m = new T.MeshToonMaterial(p); m.name = src.name; return m;
}
function eyeMat(map, off, morph){   // 原神式の目の層（eyeA：瞳とハイライト / eyeB：まつげと眉）。顔と同じ UV ずらしで表情が変わる。顔に沈まないよう polygonOffset
  var m = new T.MeshToonMaterial({ map:map, gradientMap:skinGrad, skinning:true, morphTargets:!!morph, transparent:true, depthWrite:false, alphaTest:.02, polygonOffset:true, polygonOffsetFactor:-3, polygonOffsetUnits:-4 });
  m.name = 'eye'; m.userData.off = off;
  m.onBeforeCompile = function(sh){ sh.uniforms.faceOff = { value:off }; sh.vertexShader = 'uniform vec2 faceOff;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvUv += faceOff;'); };
  m.customProgramCacheKey = function(){ return 'glb-eye' + (morph ? '-m' : ''); };
  return m;
}
function faceMat(map){   // 顔は 1 体ごとに材質を持ち、UV のずらしで表情を切り替える（テクスチャは共有）
  var m = new T.MeshToonMaterial({ map:map, gradientMap:skinGrad, skinning:true }), off = new T.Vector2(0, 0);
  m.name = 'face'; m.userData.off = off;
  m.onBeforeCompile = function(sh){ sh.uniforms.faceOff = { value:off }; sh.vertexShader = 'uniform vec2 faceOff;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvUv += faceOff;'); };
  return m;
}

/* ---------- 読み込み ---------- */
var cache = {}, failed = [], state = { done:0, total:IDS.length }, api;
function b64ToBuffer(s){ var bin = atob(s.replace(/\s+/g, '')), n = bin.length, a = new Uint8Array(n); for (var i = 0; i < n; i++) a[i] = bin.charCodeAt(i); return a.buffer; }
function fetchBuffer(id){
  return fetch(DIR + id + '.glb.txt').then(function(r){ if (!r.ok) throw 0; return r.text(); }).then(b64ToBuffer)
    .catch(function(){ return fetch(DIR + id + '.glb').then(function(r){ if (!r.ok) throw new Error(id + '.glb ' + r.status); return r.arrayBuffer(); }); });
}
function prepare(id, gltf){   // 1 回だけ：材質をトゥーンにし、輪郭の殻を足し、骨格を 1 つにまとめる
  var scene = gltf.scene, meshes = [], bones = null, inv = null, faceMap = null, eyeMap = null;
  scene.traverse(function(o){ if (o.isSkinnedMesh) meshes.push(o); });
  var mats = {};
  meshes.forEach(function(m){
    var name = m.material.name;
    if (!bones){ bones = m.skeleton.bones; inv = m.skeleton.boneInverses; }
    if (name === 'eyeA' || name === 'eyeB'){ eyeMap = eyeMap || prepTex(m.material.map, true); m.userData.mat = name; m.frustumCulled = false; m.castShadow = false; m.renderOrder = name === 'eyeA' ? 1 : 2; return; }   // 目の層：輪郭線なし、材質は make() で 1 体ごと
    if (name === 'face'){ faceMap = prepTex(m.material.map, true); m.material = faceMat(faceMap); }
    else m.material = mats[name] || (mats[name] = toToon(m.material));
    m.frustumCulled = false; m.castShadow = name !== 'lens'; m.userData.mat = name;
    if (name === 'lens'){ m.renderOrder = 2; return; }
    var h = new T.SkinnedMesh(m.geometry, hullMat(HULL_W[name] || HULL_W[name.replace(/[0-9_].*$/, '')] || HULL_W._));
    h.userData.isOutline = true; h.frustumCulled = false; h.bindMatrix.copy(m.bindMatrix); h.bindMatrixInverse.copy(m.bindMatrixInverse); h.skeleton = m.skeleton; m.parent.add(h);
  });
  cache[id] = { scene:scene, faceMap:faceMap, eyeMap:eyeMap, inv:inv, order:bones.map(function(b){ return b.name; }) };
}
function loadOne(id){
  return fetchBuffer(id).then(function(buf){
    return new Promise(function(res, rej){ new T.GLTFLoader().parse(buf, '', function(g){ try { prepare(id, g); res(true); } catch (e){ rej(e); } }, rej); });
  }).catch(function(e){ failed.push(id); if (window.console) console.warn('[chars-glb] ' + id + ' は図形モデルに戻します', e); return false; })
    .then(function(ok){ state.done++; if (typeof api.onProgress === 'function') try { api.onProgress(state.done, state.total, id, ok); } catch (e){} return ok; });
}
var ready = new Promise(function(resolve){
  setTimeout(function(){
    if (!T.GLTFLoader || !window.fetch){ Array.prototype.push.apply(failed, IDS); state.done = state.total; resolve(api); return; }
    var q = IDS.slice(), running = 0;
    (function next(){ if (!q.length && !running){ resolve(api); return; } while (running < 4 && q.length){ running++; loadOne(q.shift()).then(function(){ running--; next(); }); } })();
  }, 0);
});

/* ---------- 小物（手のボーンに付ける実体。寸法と位置は chars.js と同じ） ---------- */
var gBox = new T.BoxGeometry(1, 1, 1), gCyl = new T.CylinderGeometry(1, 1, 1, 10), gFan = null;
function box(parent, mat, x, y, z, sx, sy, sz, ol){ var m = new T.Mesh(gBox, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); if (ol){ BASE.outline(m, ol); m.castShadow = true; } return m; }
function flat(hex){ return new T.MeshBasicMaterial({ color:new T.Color(hex) }); }
function fanGeo(){   // ハリセン：蛇腹に折った紙（先へ広がる）
  if (gFan) return gFan;
  var n = 10, pos = [], idx = [], L = 1, w0 = .09, w1 = .34, d = .03;
  for (var i = 0; i <= n; i++){ var f = i/n - .5, z = (i % 2 ? d : -d); pos.push(f*w0, 0, z*.4, f*w1, L, z); }
  for (i = 0; i < n; i++){ var a = i*2; idx.push(a, a+2, a+1, a+1, a+2, a+3); }
  gFan = new T.BufferGeometry(); gFan.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); gFan.setIndex(idx); gFan.computeVertexNormals(); return gFan;
}
function buildProps(J, u){
  var k = u.H/1.7, hR = u.hR, P = {};
  var ph = new T.Group(); ph.position.set(0, -hR*.8, 0); J.rHand.add(ph); var phm = new T.Group(); phm.position.y = .035*k; ph.add(phm);
  box(phm, BASE.toonMat('#2a2d3a'), 0,0,0, .072*k,.15*k,.014*k, .006); box(phm, flat('#8fd0ff'), 0,0,.008*k, .058*k,.125*k,.003*k); P.phone = ph;
  var tb = new T.Group(); tb.position.set(0, -hR*.8, 0); J.lHand.add(tb); var tbm = new T.Group(); tbm.position.set(.07*k, .07*k, .012*k); tb.add(tbm);
  box(tbm, BASE.toonMat('#3a3f52'), 0,0,0, .19*k,.26*k,.014*k, .007); box(tbm, flat('#bfe6ff'), 0,0,.008*k, .165*k,.23*k,.003*k); P.tablet = tb;
  var fl = new T.Group(); fl.position.set(0, u.TL*.5, u.frontZ(u.TL*.5)+.03*u.H); fl.rotation.x = -.1; J.spine.add(fl);
  box(fl, BASE.toonMat('#3d7edb'), 0,0,0, .24*k,.31*k,.04*k, .008); box(fl, BASE.toonMat('#ffffff'), 0,.05*k,.021*k, .13*k,.07*k,.004*k); box(fl, BASE.toonMat('#f6f1e2'), 0,.004*k,-.002*k, .225*k,.315*k,.028*k); P.file = fl;
  var hs = new T.Group(); hs.position.set(0, -hR*.9, .01); hs.rotation.x = 1.9; J.rHand.add(hs);   // 腕を下ろすと前上へ向く
  var hd = new T.Mesh(gCyl, BASE.toonMat('#d8443a')); hd.scale.set(.016*k, .13*k, .016*k); hd.position.y = -.02*k; hs.add(hd); BASE.outline(hd, .005);
  var fan = new T.Mesh(fanGeo(), BASE.toonMat('#fbf6e6', { side:T.DoubleSide })); fan.scale.set(k*.5, k*.5, k*.5); fan.position.y = .04*k; fan.castShadow = true; hs.add(fan);
  var fo = new T.Mesh(fanGeo(), new T.MeshBasicMaterial({ color:OUT, side:T.BackSide })); fo.scale.set(1.06, 1.02, 1.6); fo.position.y = -.008; fo.userData.isOutline = true; fan.add(fo);
  hs.visible = false; P.harisen = hs;
  ph.visible = tb.visible = fl.visible = false;
  return P;
}

/* ---------- make ---------- */
var rigNum = {};
function numbers(id){   // ポーズ計算に使う寸法は chars.js の図形モデル（6 頭身）から 1 回だけ取る。GLB の骨格も同じ式で置いてある
  if (rigNum[id]) return rigNum[id];
  var g = BASE.make(id, 6), u = g.userData.rig, n = { eyeY:g.userData.eyeY, legL:g.userData.legL, handX:g.userData.handX, propKeys:Object.keys(g.userData.props) };
  ['def','H','L','U','F','hr','TL','shX','wR','zs','hR','armOut','seed','frontZ','shY','hc','eyeBase','blushOn','cuffR','cuffExt'].forEach(function(k){ n[k] = u[k]; });
  return (rigNum[id] = n);
}
/* ---------- 頭の表面までの距離の表（顔や頭に手を当てるポーズが、頭の大きさ・丸さ・髪・帽子に合わせて止まるように） ----------
   頭の中心（chars.js の headPt の原点）から外へ向かう線が、最後にメッシュを抜ける距離。skin：顔（頭）のメッシュだけ、all：髪・帽子・耳当ても。
   頭の骨に付いた三角形だけを使う（垂れた長い髪・ツインテールなどは除く）。1 体につき 1 回だけ計算する */
var HT = { NA:36, NE:17, EL:1.48 };
function headTable(c, n){
  if (c.headTab) return c.headTab;
  var NA = HT.NA, NE = HT.NE, EL = HT.EL, skin = new Float32Array(NA*NE), all = new Float32Array(NA*NE), lim = 1.7*n.hr;
  var rd = n.def.round || 0, wE = rd <= 1 ? rd : 2-rd, wR = rd <= 1 ? 0 : rd-1;
  var v = new T.Vector3(), P = [new T.Vector3(), new T.Vector3(), new T.Vector3()], e1 = new T.Vector3(), e2 = new T.Vector3(), d = new T.Vector3(), pv = new T.Vector3(), tv = new T.Vector3(), qv = new T.Vector3();
  c.scene.traverse(function(o){
    if (!o.isSkinnedMesh || o.userData.isOutline) return; var nm = o.userData.mat; if (nm === 'eyeA' || nm === 'eyeB' || nm === 'lens') return;
    var g = o.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ix = g.index; if (!pos || !si || !sw) return;
    var bones = o.skeleton.bones, hi = -1, hj = -1; for (var b = 0; b < bones.length; b++){ if (bones[b].name === 'head') hi = b; if (bones[b].name === 'hair') hj = b; } if (hi < 0) return;   // hair：垂れる髪・帽子のたれ（頭の近くの分だけ、lim で切る）
    var inv = o.skeleton.boneInverses[hi], tab = nm === 'face' ? skin : all, md = o.morphTargetDictionary, ma = g.morphAttributes && g.morphAttributes.position, rel = g.morphTargetsRelative;
    var N = pos.count, X = new Float32Array(N*3), ok = new Uint8Array(N), i, k;
    for (i = 0; i < N; i++){
      var w = 0; for (k = 0; k < 4; k++){ var bi = GC(si, i, k); if (bi === hi || bi === hj) w += GC(sw, i, k); }
      if (w < .6) continue; ok[i] = 1; v.fromBufferAttribute(pos, i);
      if (ma && md) [['egg', wE], ['round', wR]].forEach(function(m){ var a = ma[md[m[0]]]; if (!a || !m[1]) return; if (rel) v.x += a.getX(i)*m[1], v.y += a.getY(i)*m[1], v.z += a.getZ(i)*m[1]; else v.x += (a.getX(i)-pos.getX(i))*m[1], v.y += (a.getY(i)-pos.getY(i))*m[1], v.z += (a.getZ(i)-pos.getZ(i))*m[1]; });
      v.applyMatrix4(o.bindMatrix).applyMatrix4(inv); X[i*3] = v.x; X[i*3+1] = v.y-n.hc; X[i*3+2] = v.z;
    }
    var nt = ix ? ix.count/3 : N/3;
    for (var t = 0; t < nt; t++){
      var a0 = ix ? ix.getX(t*3) : t*3, a1 = ix ? ix.getX(t*3+1) : t*3+1, a2 = ix ? ix.getX(t*3+2) : t*3+2; if (!ok[a0] || !ok[a1] || !ok[a2]) continue;
      P[0].set(X[a0*3], X[a0*3+1], X[a0*3+2]); P[1].set(X[a1*3], X[a1*3+1], X[a1*3+2]); P[2].set(X[a2*3], X[a2*3+1], X[a2*3+2]);
      var az0 = 9, az1 = -9, el0 = 9, el1 = -9, azs = [];
      for (k = 0; k < 3; k++){ var l = P[k].length() || 1e-9, az = Math.atan2(P[k].x, P[k].z), el = Math.asin(P[k].y/l); azs.push(az); el0 = Math.min(el0, el); el1 = Math.max(el1, el); }
      var wrap = Math.max(azs[0], azs[1], azs[2])-Math.min(azs[0], azs[1], azs[2]) > PI;
      for (k = 0; k < 3; k++){ var z = wrap && azs[k] < 0 ? azs[k]+2*PI : azs[k]; az0 = Math.min(az0, z); az1 = Math.max(az1, z); }
      var pole = el1 > 1.2 || el0 < -1.2, j0 = Math.max(0, Math.floor((el0+EL)/(2*EL)*(NE-1))), j1 = Math.min(NE-1, Math.ceil((el1+EL)/(2*EL)*(NE-1)));
      var i0 = pole ? 0 : Math.floor((az0+PI)/(2*PI)*NA), i1 = pole ? NA-1 : Math.ceil((az1+PI)/(2*PI)*NA);
      e1.subVectors(P[1], P[0]); e2.subVectors(P[2], P[0]);
      for (var j = j0; j <= j1; j++){ var elr = -EL+j*2*EL/(NE-1), ce = Math.cos(elr), se = Math.sin(elr);
        for (var ii = i0; ii <= i1; ii++){ var i2 = ((ii % NA)+NA) % NA, azr = -PI+i2*2*PI/NA; d.set(Math.sin(azr)*ce, se, Math.cos(azr)*ce);
          pv.crossVectors(d, e2); var det = e1.dot(pv); if (Math.abs(det) < 1e-12) continue; var id = 1/det;
          tv.copy(P[0]).multiplyScalar(-1); var uu = tv.dot(pv)*id; if (uu < -1e-4 || uu > 1.0001) continue;
          qv.crossVectors(tv, e1); var vv = d.dot(qv)*id; if (vv < -1e-4 || uu+vv > 1.0001) continue;
          var tt = e2.dot(qv)*id; if (tt > 1e-4 && tt <= lim && tt > tab[j*NA+i2]) tab[j*NA+i2] = tt; } }
    }
  });
  for (var q = 0; q < NA*NE; q++) if (skin[q] > all[q]) all[q] = skin[q];
  return (c.headTab = { skin:skin, all:all });
}
function headRFn(c, n){   // (x, y, z, all) → 頭の半径を 1 とした距離。向きは頭の座標の単位ベクトル
  var tab = headTable(c, n), NA = HT.NA, NE = HT.NE, EL = HT.EL;
  return function(x, y, z, all){
    var t = all ? tab.all : tab.skin, ell = 1/Math.sqrt(x*x/(.94*.94)+y*y+z*z/(.96*.96));
    var fa = (Math.atan2(x, z)+PI)/(2*PI)*NA, fe = (Math.max(-EL, Math.min(EL, Math.asin(Math.max(-1, Math.min(1, y)))))+EL)/(2*EL)*(NE-1);
    var i0 = Math.floor(fa), j0 = Math.min(NE-2, Math.floor(fe)), ka = fa-i0, ke = fe-j0, r = 0;
    for (var dj = 0; dj < 2; dj++) for (var di = 0; di < 2; di++){ var val = t[(j0+dj)*NA+((i0+di) % NA)]/n.hr; if (!(val > .3)) val = ell; r += val*(di ? ka : 1-ka)*(dj ? ke : 1-ke); }
    return r;
  };
}
function dummy(){ return new T.Object3D(); }
function make(id, heads){
  heads = heads || 6;
  var c = cache[id];
  if (!c){ var fb = BASE.make(id, heads); fb.userData.setFace = function(){}; fb.userData.isGLB = false; return fb; }
  var n = numbers(id), inner = c.scene.clone(true), J = {}, face = null, sk = null;
  inner.traverse(function(o){ if (o.isBone) J[o.name] = o; });
  var skel = new T.Skeleton(c.order.map(function(nm){ return J[nm]; }), c.inv);
  inner.traverse(function(o){
    if (!o.isSkinnedMesh) return;
    o.skeleton = skel; o.frustumCulled = false;
    if (o.material.name === 'face' && !o.userData.isOutline){ o.material = faceMat(c.faceMap); face = o.material; }
  });
  if (c.eyeMap && face) inner.traverse(function(o){ if (o.isSkinnedMesh && (o.userData.mat === 'eyeA' || o.userData.mat === 'eyeB')) o.material = eyeMat(c.eyeMap, face.userData.off, !!(o.geometry.morphAttributes && o.geometry.morphAttributes.position)); });
  var hs = 6/heads; J.head.scale.setScalar(hs);
  var root = new T.Group(); root.add(inner);
  var u = { def:n.def, J:J, H:n.H, L:n.L, U:n.U, F:n.F, hr:n.hr*hs, TL:n.TL, shX:n.shX, wR:n.wR, zs:n.zs, hR:n.hR, armOut:n.armOut, seed:n.seed, frontZ:n.frontZ, shY:n.shY, hc:n.hc*hs, cuffR:n.cuffR, cuffExt:n.cuffExt,
            eyeBase:n.eyeBase, blushOn:n.blushOn, fx:{}, eyes:[dummy(), dummy()], mouth:dummy(), blush:[dummy(), dummy()], skirtUp:J.skirt || null, skirtLow:null, hang:J.hair || null, spk:null, handX:n.handX };
  try { u.headR = c.headR || (c.headR = headRFn(c, n)); } catch (e){ if (window.console) console.warn('[chars-glb] headR', id, e); }   // 頭の表面までの距離（chars.js の touchHead が使う）
  var props = buildProps(J, u);
  n.propKeys.forEach(function(k){ if (!props[k]) props[k] = dummy(); });   // 図形版にだけある飾り（羽・房など）は GLB では本体に含む
  if (n.def.sparkles){   // まほろのキラキラ（pose() が動かす）
    var spk = new T.Group(), gO = new T.OctahedronGeometry(1, 0), ym = flat('#ffe37a'), wm = flat('#ffffff'); u.spk = [];
    for (var i = 0; i < 7; i++){ var g2 = new T.Group(), m1 = new T.Mesh(gO, i % 2 ? wm : ym), m2 = new T.Mesh(gO, i % 2 ? wm : ym); m1.scale.set(.35, 1, .35); m2.scale.set(1, .35, .35); g2.add(m1, m2); spk.add(g2); u.spk.push(g2); }
    root.add(spk); props.sparkles = spk;
  }
  u.props = props;
  var ud = root.userData = { id:id, def:n.def, J:J, H:n.H, legL:n.legL, props:props, heads:heads, handX:n.handX, eyeY:n.eyeY + n.hr*.9*(hs-1), rig:u, isGLB:true, face:null, faceAuto:'normal' };
  ud.setFace = function(name){ ud.face = (name && STATES.indexOf(name) >= 0) ? name : null; applyFace(ud, face); };
  ud._faceMat = face;
  ud.setProp = function(name, on){   // 小物の出し入れ（def.parts の材質名のメッシュと、その輪郭線・影ごと）。例：たなかっぱの大鎌 setProp('scythe', false)
    var mats = (n.def.parts || {})[name]; if (!mats){ if (props[name] && props[name].isObject3D) props[name].visible = !!on; return; }
    root.traverse(function(o){ if (o.isSkinnedMesh && mats.indexOf(o.userData.mat) >= 0) o.visible = !!on; }); };
  if (window.GOKUJO_LOOK && CFG.look !== false){   // look-toon.js を読んでいれば、その描き方に（原神式は def.g、顔の丸さは def.round）
    try { window.GOKUJO_LOOK.apply(root, { style:n.def.g ? 'g' : '' }); if (n.def.round != null && window.GOKUJO_LOOK.setRound) window.GOKUJO_LOOK.setRound(root, n.def.round); } catch (e){ if (window.console) console.warn('[chars-glb] look', id, e); }
  }
  pose(root, n.def.defaultPose || 'idle', 0);
  return root;
}
function applyFace(ud, mat){
  if (!mat) return; var i = STATES.indexOf(ud.face || ud.faceAuto); if (i < 0) i = 0;
  mat.userData.off.set((i % 3)*CS, Math.floor(i/3)*CS);
}
function autoFace(u, name, t){
  var fx = u.fx, f = u.def.face || {};
  if (f.wink && (name === 'laugh' || name === 'wave')) return 'wink';
  if (fx.eyes < .5) return name === 'laugh' ? 'laugh' : 'closed';
  if (fx.eyes > 1.2) return 'surprise';
  if (((t + u.seed) % 3.4) < .11) return 'closed';
  if (fx.blush) return 'shy';
  if (name === 'refuse') return 'sad';
  return 'normal';
}
function pose(g, name, t){
  BASE.pose(g, name, t);
  var ud = g && g.userData; if (!ud || !ud.isGLB) return;
  var u = ud.rig, J = u.J;
  // ハリセンを持って立っている・歩いているとき：右腕は「持つ」形にする（立ち方ごとの右手のしぐさ（胸に手・ポケット・あごに手）のままだと、ハリセンが体に刺さる）
  var har = u.props && u.props.harisen;
  if (har && har.visible && (name === 'idle' || name === 'walk')){ var sw = name === 'walk' ? Math.sin((t || 0)*7)*.18 : 0; J.rSh.rotation.set(-.22-sw, 0, -(u.armOut+.06)); J.rEl.rotation.set(-.55, 0, 0); J.rHand.rotation.set(0, 0, 0); }
  if (u.hang) u.hang.rotation.y = -(J.head.rotation.y + J.neck.rotation.y)*.75;   // 長い髪と耳当ては首の回転に付いて回らず、肩を突き抜けない
  ud.faceAuto = autoFace(u, name, t || 0); applyFace(ud, ud._faceMat);
}

var pend = {};
function loadLater(id){   // あとから 1 体だけ読む（極上ファイターの選手を、選ばれてから読むため）。読めたら true
  if (cache[id]) return Promise.resolve(true);
  if (!pend[id]){ state.total++; pend[id] = ready.then(function(){ return cache[id] ? true : loadOne(id); }); }
  return pend[id];
}
api = { load:loadLater, endInfo:BASE.endInfo, jointCheck:BASE.jointCheck, DEFS:BASE.DEFS, PLAYERS:BASE.PLAYERS, HEROINES:BASE.HEROINES, POSES:BASE.POSES, FACES:STATES, make:make, pose:pose, toonMat:BASE.toonMat, outline:BASE.outline,
        ready:ready, onProgress:CFG.onProgress || null, progress:state, failed:failed, primitive:BASE, isGLB:true, hasGLB:function(id){ return !!cache[id]; } };
window.GOKUJO_CHARS_GLB = api;                       // game.html はこの名前を見る。window.GOKUJO_CHARS（図形モデル）はそのまま残す
if (CFG.replace) window.GOKUJO_CHARS = api;          // 完全に差し替えたいときは window.GOKUJO_GLB = { replace:true }
})();
