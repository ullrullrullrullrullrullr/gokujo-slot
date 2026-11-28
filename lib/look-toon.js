/* 極上株式会社 — look-toon.js（見本の描き方。three.js r128 で動く。ポストプロセスなし・1 パス）
 *
 * 使い方：GLB を読んだ後のグループに 1 回だけ
 *     GOKUJO_LOOK.apply(root)
 *   root の中の SkinnedMesh の材質をこの描き方に差し替え、輪郭線の殻（userData.isOutline）も作り直す。
 *   chars-glb.js が作ったグループ（make() の戻り値）にも、GLTFLoader の生の scene にも使える。
 *   顔の材質は chars-glb.js の表情切り替え（material.userData.off の UV ずらし）をそのまま受け継ぐ。
 *
 * 描き方の中身
 *   影   … 半ランバートを 2 段（影・深い影）で切る。影は灰色にせず、素材ごとの「影の色」（肌は赤み、白は薄紫、髪は青紫）を掛ける。
 *          太陽の影（shadow map）もトゥーンで切る。顔は「頭の正面」の向きで光を受け、影がほとんど落ちない。
 *   縁の光 … 光の来る側の輪郭に細く明るい帯（リムライト）。小さく見える見下ろしでも、床から体が浮いて見える。
 *   髪   … 天使の輪（視線と上向きの間の向きに、ぎざぎざの明るい帯）。根元→毛先の色はテクスチャ（gklook.py）。
 *   輪郭 … 黒一色でなく素材の色を暗くした色。カメラから遠いほど少し太く（見下ろしでも線が消えない）。
 * 重さ：材質は素材ごとに 1 つ（顔だけ 1 体ごと）。フラグメントの追加はテクスチャ読み 0 回・数十命令。輪郭は今と同じ裏面法の 1 パス。
 */
(function(){
'use strict';
var T = window.THREE;
if (!T || window.GOKUJO_LOOK) return;

function C(h){ return new T.Color(h); }
/* 素材ごとの設定。shade / deep は「元の色に掛ける色」、ol は輪郭の太さ（m）、olc は輪郭の色（元の色に掛ける） */
var KIND = {
  skin:  { shade:'#f7cfcb', deep:'#e0a4a6', th:.42, soft:.035, th2:.12, rim:.55, ol:.0045, olc:'#7a3f3c', shadow:.85 },
  face:  { shade:'#f6cdc2', deep:'#e3a8a2', th:.3,  soft:.05,  th2:.0,  rim:.35, ol:.004,  olc:'#7a3f3c', shadow:0 },
  hair:  { shade:'#bcc2ee', deep:'#979dd6', th:.5,  soft:.03,  th2:.18, rim:.7,  ol:.0045, olc:'#3a3f7a', shadow:.9, ring:1 },
  cloth: { shade:'#c2bde0', deep:'#9a93c4', th:.48, soft:.03,  th2:.16, rim:.5,  ol:.0055, olc:'#3b3550', shadow:.9 },
  white: { shade:'#d3d4f2', deep:'#aeb0dc', th:.5,  soft:.03,  th2:.2,  rim:.45, ol:.004,  olc:'#4a4c78', shadow:.9 },
  dark:  { shade:'#b4b4d8', deep:'#8c8cbc', th:.48, soft:.03,  th2:.16, rim:.8,  ol:.005,  olc:'#3a3a52', shadow:.9 },
  pink:  { shade:'#e7b9d6', deep:'#c98fb8', th:.48, soft:.03,  th2:.16, rim:.5,  ol:.004,  olc:'#6a2f4c', shadow:.9 },
  metal: { shade:'#c9a27a', deep:'#9a7552', th:.55, soft:.02,  th2:.25, rim:.9,  ol:.0025, olc:'#4a3218', shadow:.9 },
  baked: { shade:'#e6e5ea', deep:'#cfcdd6', th:.48, soft:.05,  th2:.16, rim:.3,  ol:.0022, olc:'#3a3940', shadow:.6 }   // 陰影を描き込んだテクスチャ（Tripo などで作ったモデル）：影はうすく灰色、輪郭は細く
};
/* 材質の名前 → 種類（なければ cloth） */
/* 原神式（apply(root, { style:'g' })）：参考の影色の倍率（肌 .92/.78/.75、服 .68/.67/.78、髪 .70/.74/.86）と、やわらかい境目（段の 12% ほど） */
var KIND_G = {
  skin:  { shade:'#ebc7bf', deep:'#d4a8a4', soft:.06 },
  face:  { shade:'#f2d6cc', deep:'#e6bfb6', soft:.08, th:.36, faceN:.45 },   // 斜めのとき奥の頬にだけ薄い影
  hair:  { shade:'#b3bcdb', deep:'#8f97c0', soft:.06, ringW:.55, ringT:.955, ringUp:.62, ol:.003, olc:'#4f569a', olTaper:1 },   // 天使の輪は細く控えめに（参考はスフィアでうっすら）
  cloth: { shade:'#adaac7', deep:'#8a86ab', soft:.025 },
  white: { shade:'#c5c6dd', deep:'#a3a5c6', soft:.025 },
  dark:  { shade:'#a9a9c4', deep:'#85859f', soft:.025 },
  pink:  { shade:'#dcb3c8', deep:'#bf8faa', soft:.025 },
  metal: { soft:.04 },
  baked: { shade:'#e8e7ec', deep:'#d3d1da', soft:.06, ol:.0022 }
};
var DS_G = /^(hair|haircap|bangs|hairin|cardi|cardi_s|skirt|frill|frill2|white)$/;   // 原神式は布と髪を両面描画の 1 枚で作る
function kindParams(kind, style){ var k = Object.assign({}, KIND[kind] || KIND.cloth); if (style === 'g' && KIND_G[kind]) Object.assign(k, KIND_G[kind]); return k; }
var BYNAME = { eyeA:'face', eyeB:'face', neck:'skin', skin:'skin', hands:'skin', face:'face', hair:'hair', haircap:'hair', hairsheet:'hair', white:'white', frill:'white', frill2:'white', pink:'pink', bow:'pink', ribbon:'pink',
               dark:'dark', skirt:'dark', shoe:'dark', button:'dark', gold:'metal', silver:'metal', tripo:'baked' };
var OL_W = { gold:.0022, button:.0025, dark:.0035, pink:.004, white:.0035, hands:.0022, gloves:.0022 };   // 手は細い線（指の間が黒くつぶれない）
var P = { bright:.97, olRef:2.4, olMin:.8, olMax:2.3, ringOn:1 };   // 全体の明るさ、輪郭の太りかた（カメラ距離 olRef で等倍）

var FRAG_HEAD = [
  'uniform vec3 gkShade; uniform vec3 gkDeep; uniform float gkTh; uniform float gkSoft; uniform float gkTh2;',
  'uniform float gkRim; uniform float gkShadowAmt; uniform float gkRing; uniform float gkBright; uniform float gkRingW; uniform float gkRingT; uniform float gkRingUp; uniform float gkFaceN;',
  'varying vec3 gkFwd; varying vec3 gkUp;'
].join('\n');
var FRAG_BODY = [
  '{',
  '  vec3 N = normalize( normal );',
  '  vec3 Vd = normalize( vViewPosition );',
  '  vec3 Ld = normalize( vec3( -.35, .75, .55 ) ); vec3 lc = vec3( 1. ); float sh = 1.;',
  '  #if NUM_DIR_LIGHTS > 0',
  '    Ld = directionalLights[ 0 ].direction; lc = directionalLights[ 0 ].color;',
  '    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0',
  '      DirectionalLightShadow gkS = directionalLightShadows[ 0 ];',
  '      if ( receiveShadow ) sh = getShadow( directionalShadowMap[ 0 ], gkS.shadowMapSize, gkS.shadowBias, gkS.shadowRadius, vDirectionalShadowCoord[ 0 ] );',
  '    #endif',
  '  #endif',
  '  #ifdef GK_FACE',
  '    vec3 Nl = normalize( N * gkFaceN + normalize( gkFwd ) * .75 + normalize( gkUp ) * .08 );',   // 顔：頭の正面の向きで光を受ける（影が顔を横切らない）
  '  #else',
  '    vec3 Nl = N;',
  '  #endif',
  '  float hl = dot( Nl, Ld ) * .5 + .5;',
  '  float sht = smoothstep( .3, .7, mix( 1., sh, gkShadowAmt ) );',
  '  float lit = smoothstep( gkTh - gkSoft, gkTh + gkSoft, hl ) * sht;',
  '  float deep = smoothstep( gkTh2 - gkSoft, gkTh2 + gkSoft, hl );',
  '  vec3 alb = diffuseColor.rgb;',
  '  vec3 lcol = mix( vec3( 1. ), lc / max( max( lc.r, max( lc.g, lc.b ) ), 1e-3 ), .4 );',
  '  vec3 col = mix( mix( alb * gkDeep, alb * gkShade, deep ), alb * lcol, lit );',
  '  float fr = 1. - clamp( dot( N, Vd ), 0., 1. );',
  '  float side = dot( normalize( N.xy + 1e-5 ), normalize( Ld.xy + 1e-5 ) );',
  '  float rim = smoothstep( .6, .66, fr ) * smoothstep( .15, .6, side ) * gkRim * ( .45 + .55 * sht );',
  '  #ifdef DOUBLE_SIDED',
  '    if ( ! gl_FrontFacing ) rim = 0.;',
  '  #endif',
  '  col += mix( alb, vec3( 1. ), .6 ) * rim * .5;',
  '  #ifdef GK_HAIR',
  '    vec3 Hh = normalize( Vd + vec3( 0., .7, 0. ) + Ld * .25 );',
  '    float sp = dot( N, Hh );',
  '    float jag = sin( vUv.x * 60. ) * .5 + .5;',
  '    float t0 = gkRingT - .035 * jag;',
  '    float upw = dot( N, normalize( ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz ) );',
  '    float ring = smoothstep( t0 - .012, t0, sp ) * ( 1. - smoothstep( .985, .995, sp ) ) * smoothstep( .45, .7, vUv.y ) * smoothstep( gkRingUp, gkRingUp + .12, upw ) * ( 1. - smoothstep( .88, .97, upw ) );',   // 頭頂のてっぺん（真上向き）には出さず、弧の帯にする   // 輪は頭頂の弧だけ（前髪には出さない）
  '    col = mix( col, mix( alb, vec3( 1. ), gkRingW ), ring * gkRing * ( .45 + .55 * lit ) );',
  '    col *= 1. - .1 * smoothstep( t0 - .08, t0 - .015, sp ) * ( 1. - ring ) * smoothstep( .45, .7, vUv.y );',
  '  #endif',
  '  #ifdef DOUBLE_SIDED',
  '    if ( ! gl_FrontFacing ) col *= .85;',   // 裏面（髪の内側・布の裏）は少し暗く
  '  #endif',
  '  outgoingLight = col * gkBright;',
  '}'
].join('\n');

function toonMaterial(base, kind, opts){
  var k = kindParams(kind, opts && opts.style), m = new T.MeshToonMaterial(base);
  var U = { gkShade:{ value:C(k.shade) }, gkDeep:{ value:C(k.deep) }, gkTh:{ value:k.th }, gkSoft:{ value:k.soft }, gkTh2:{ value:k.th2 },
            gkRim:{ value:k.rim }, gkShadowAmt:{ value:k.shadow }, gkRing:{ value:(k.ring || 0) * P.ringOn }, gkBright:{ value:P.bright },
            gkFwdL:{ value:new T.Vector3(0, 0, 1) }, gkUpL:{ value:new T.Vector3(0, 1, 0) },
            gkRingW:{ value:k.ringW != null ? k.ringW : .82 }, gkRingT:{ value:k.ringT != null ? k.ringT : .93 }, gkRingUp:{ value:k.ringUp != null ? k.ringUp : .25 }, gkFaceN:{ value:k.faceN != null ? k.faceN : .3 } };
  m.userData.gk = U; m.userData.gkKind = kind;
  m.defines = m.defines || {};
  if (kind === 'face') m.defines.GK_FACE = '';
  if (kind === 'hair' && base.map) m.defines.GK_HAIR = '';
  var faceOff = opts && opts.faceOff;
  m.onBeforeCompile = function(sh){
    for (var key in U) sh.uniforms[key] = U[key];
    var vh = 'varying vec3 gkFwd; varying vec3 gkUp;\n';
    if (faceOff){ sh.uniforms.faceOff = { value:faceOff }; vh += 'uniform vec2 faceOff;\n'; sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvUv += faceOff;'); }
    // 頭の正面・上の向き：メッシュの座標での向き（apply が求める）を、骨の回転（skinMatrix）とモデルビューで回す
    sh.uniforms.gkFwdL = U.gkFwdL; sh.uniforms.gkUpL = U.gkUpL; vh += 'uniform vec3 gkFwdL; uniform vec3 gkUpL;\n';
    sh.vertexShader = vh + sh.vertexShader.replace('#include <defaultnormal_vertex>',
      'vec3 gkF = gkFwdL; vec3 gkU = gkUpL;\n#ifdef USE_SKINNING\n\tgkF = ( skinMatrix * vec4( gkF, 0. ) ).xyz; gkU = ( skinMatrix * vec4( gkU, 0. ) ).xyz;\n#endif\n\tgkFwd = normalMatrix * gkF; gkUp = normalMatrix * gkU;\n#include <defaultnormal_vertex>');
    var OUTF = 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );';   // r128 はこの 1 行（新しい版は #include <output_fragment>）
    var fs = sh.fragmentShader;
    fs = fs.indexOf(OUTF) >= 0 ? fs.replace(OUTF, FRAG_BODY + '\n' + OUTF) : fs.replace('#include <output_fragment>', FRAG_BODY + '\n#include <output_fragment>');
    sh.fragmentShader = FRAG_HEAD + '\n' + fs;
  };
  m.customProgramCacheKey = function(){ return 'gk-' + kind + (faceOff ? '-off' : '') + (base.morphTargets ? '-m' : '') + (base.side === T.DoubleSide ? '-ds' : ''); };
  return m;
}

var olCache = {};
function outlineMaterial(name, kind, src, morph, style){
  var k = kindParams(kind, style), w = (style === 'g' && KIND_G[kind] && KIND_G[kind].ol) ? k.ol : (OL_W[name] || k.ol);
  var key = name + '|' + (src.map ? src.map.uuid : src.color.getHexString()) + (morph ? '|m' : '') + '|' + (style || '');
  if (olCache[key]) return olCache[key];
  var oc = C(k.olc), p = { side:T.BackSide, skinning:true, morphTargets:!!morph };
  if (src.map){ p.map = src.map; p.color = oc; }
  else { var c = src.color.clone().multiply(oc).lerp(C('#1b2130'), .25); p.color = c; }
  var m = new T.MeshBasicMaterial(p), U = { olw:{ value:w }, olRef:{ value:P.olRef }, olMin:{ value:P.olMin }, olMax:{ value:P.olMax } };
  m.userData.gk = U;
  m.onBeforeCompile = function(sh){
    for (var key2 in U) sh.uniforms[key2] = U[key2];
    sh.vertexShader = 'uniform float olw; uniform float olRef; uniform float olMin; uniform float olMax;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      'vec4 gkMv = modelViewMatrix * vec4( position, 1. );\n\tfloat gkK = clamp( -gkMv.z / olRef, olMin, olMax );\n' + (k.olTaper && src.map ? '\tgkK *= mix( .3, 1., smoothstep( 0., .45, uv.y ) );\n' : '') + '\tvec3 transformed = position + normalize( normal ) * olw * gkK;');   // 髪は毛先（v = 0）へ線を細く
  };
  m.customProgramCacheKey = function(){ return 'gk-ol' + (morph ? '-m' : '') + (k.olTaper && src.map ? '-tp' : ''); };
  return (olCache[key] = m);
}

function kindOf(name){ return BYNAME[name] || BYNAME[name.replace(/[0-9_].*$/, '')] || 'cloth'; }
function prepMap(tex, face){
  tex.encoding = T.LinearEncoding; tex.format = T.RGBAFormat;
  tex.generateMipmaps = true; tex.minFilter = T.LinearMipmapLinearFilter; tex.anisotropy = face ? 8 : 4; tex.needsUpdate = true; return tex;
}
var matCache = {};
function apply(root, opts){
  opts = opts || {}; var style = opts.style || '';
  var meshes = [];
  root.traverse(function(o){ if (o.isSkinnedMesh) meshes.push(o); });
  meshes.forEach(function(o){ if (o.userData.isOutline && o.parent) o.parent.remove(o); });
  meshes = meshes.filter(function(o){ return !o.userData.isOutline; });
  var faceOff = null;     // 目の層（eyeA / eyeB）は顔と同じ UV ずらしで表情が切り替わる
  meshes.forEach(function(o){ var n = o.userData.mat || o.material.name; if (n === 'face') faceOff = (o.material.userData && o.material.userData.off) || (faceOff = new T.Vector2(0, 0)); });
  meshes.forEach(function(m){
    var src = m.material, name = m.userData.mat || src.name;
    if (name === 'lens'){ return; }
    var kind = kindOf(name), base = { skinning:true }, srcColor, morph = !!(m.geometry.morphAttributes && m.geometry.morphAttributes.position);
    if (morph) base.morphTargets = true;   // 顔の形のシェイプキー（卵型・丸顔など）
    if (style === 'g' && DS_G.test(name)) base.side = T.DoubleSide;
    if (src.map){ base.map = src.map.userData && src.map.userData.gkPrepped ? src.map : prepMap(src.map, kind === 'face'); base.map.userData = base.map.userData || {}; base.map.userData.gkPrepped = true; base.color = C('#ffffff'); }
    else base.color = src.isMeshToonMaterial ? src.color.clone() : src.color.clone().convertLinearToSRGB();
    var mat;
    if (name === 'eyeA' || name === 'eyeB'){
      base.transparent = true; base.depthWrite = false; base.alphaTest = .02; base.polygonOffset = true; base.polygonOffsetFactor = -3; base.polygonOffsetUnits = -4;
      mat = toonMaterial(base, 'face', { faceOff:faceOff || new T.Vector2(0, 0), style:style }); mat.userData.off = faceOff; mat.name = name;
      m.material = mat; m.userData.mat = name; m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; m.renderOrder = name === 'eyeA' ? 1 : 2;
      return;     // 輪郭線は付けない
    }
    if (kind === 'face'){
      var off = (src.userData && src.userData.off) || faceOff || new T.Vector2(0, 0);
      mat = toonMaterial(base, 'face', { faceOff:off, style:style }); mat.userData.off = off; mat.name = 'face';
      root.updateMatrixWorld(true);   // 置いた時（バインド姿勢）にキャラは +z を向いている。それをメッシュの座標へ戻す
      var inv = new T.Matrix4().copy(m.matrixWorld).invert();
      mat.userData.gk.gkFwdL.value.set(0, 0, 1).transformDirection(inv); mat.userData.gk.gkUpL.value.set(0, 1, 0).transformDirection(inv);
    } else {
      var key = name + '|' + (base.map ? base.map.uuid : base.color.getHexString()) + (morph ? '|m' : '') + '|' + style;
      mat = matCache[key] || (matCache[key] = toonMaterial(base, kind, { style:style })); mat.name = name;
    }
    m.material = mat; m.userData.mat = name; m.castShadow = !/^frill/.test(name); m.receiveShadow = true; m.frustumCulled = false;     // フリルのギザギザは脚に縞の影を落とすので落とさない
    var h = new T.SkinnedMesh(m.geometry, outlineMaterial(name, kind, mat, morph, style));
    h.userData.isOutline = true; h.userData.mat = name; h.frustumCulled = false;
    if (morph){ h.morphTargetInfluences = m.morphTargetInfluences; h.morphTargetDictionary = m.morphTargetDictionary; }   // 輪郭の殻も同じ形に
    h.bindMatrix.copy(m.bindMatrix); h.bindMatrixInverse.copy(m.bindMatrixInverse); h.skeleton = m.skeleton; m.parent.add(h);
  });
  if (root.userData && root.userData._faceMat){   // chars-glb.js の make() のグループ：表情の材質を差し替え後のものへ
    root.traverse(function(o){ if (o.isSkinnedMesh && !o.userData.isOutline && o.material.name === 'face') root.userData._faceMat = o.material; });
  }
  return root;
}
function setRound(root, v){   // 0 = シュッと（素の形）、1 = 卵型、2 = 丸顔。間は線形に混ぜる
  v = Math.max(0, Math.min(2, +v || 0));
  root.traverse(function(o){
    var d = o.morphTargetDictionary; if (!d || o.userData.isOutline) return;
    if (d.egg != null) o.morphTargetInfluences[d.egg] = v <= 1 ? v : 2 - v;
    if (d.round != null) o.morphTargetInfluences[d.round] = v <= 1 ? 0 : v - 1;
  });
}
window.GOKUJO_LOOK = { apply:apply, setRound:setRound, KIND:KIND, params:P, toonMaterial:toonMaterial };
})();
