/* 極上株式会社 — chars.js（キャラのモデルとポーズ）  window.GOKUJO_CHARS
 *
 * ── stage 担当へのメモ ─────────────────────────────────────────
 * 単位はメートル。make(id, heads) の戻り値は足元 y=0・正面 +z・キャラの左が +x。
 * ・ルートの Group（戻り値）の position / rotation / scale は stage のもの。pose() は触らない。
 *   pose() が動かすのは内側の J.body 以下だけ（跳ねる・しゃがむ・椅子に座るのも J.body.position.y）。
 * ・pose(group, name, t) は毎フレーム全関節を初期化してから組み直す。前フレームの状態は持たないので、
 *   ポーズの切替はいつでもよい。知らない name は idle になる。
 * ・影の丸（blob）は入れていない。必要なら stage 側で足元に置く。castShadow は主要パーツだけ true。
 * ・outline(mesh, width) の width はワールド単位の厚み（m）。省略時 0.011。mesh.scale を見て軸ごとに殻を広げるので、
 *   scale を決めてから呼ぶこと。toonMat(hex, opt) は色ごとに使い回す（opt を渡すとその組でキャッシュ）。
 * ・def の追加項目: name（表示名）, role（立場）, defaultPose（CONTRACT の既定ポーズ）, color（UI 用の代表色）, stance。
 * ・userData の追加項目: heads, handX（handL/handR で手が届く横の距離 m。2 人の間隔は a.handX + b.handX くらい）,
 *   eyeY（目の高さ m。会話の立ち絵のカメラ合わせ用）, rig（内部用）。
 * ・ペアの置き方:
 *   - tap: 叩く側は相手の方を向く。手は前方 0.30*H・肩の高さあたりに出る。相手との距離は 0.45〜0.55 が目安。
 *   - tapped: 叩かれる側は相手に「背を向けて」置く（相手は -z 側）。左肩（+x）ごしに振り返る。3.2 秒周期で振り返り直す。
 *   - handL / handR: 2 人を同じ向きで横に並べる。+x 側の人が handR、-x 側の人が handL。
 *     任意：group.userData.rig.holdTo に相手の rig を入れておくと、背の差があっても手のひらの高さを合わせる（hug / hugged も相手の背中・腰の高さに合わせる）。無ければ今までどおり。
 *   - hug / hugged: 向かい合わせで距離 0.32 前後。どちらも頭を自分の左（+x）へ傾けるので、頭はぶつからない。
 *     hug は腕が相手の肩〜背中、hugged は相手の腰に回る。背の差が大きい組は hug を背の高い側にすると収まりがいい。
 *   - type: 座面の高さは userData.legL*0.5。椅子と机は stage が置く（手は前方 0.2*H、高さ約 0.43*H）。
 * ・props: phone（右手）, tablet（左手）, file（胸の前）はポーズが表示を切り替える。
 *   badge（たなかっぱの入館証）, lanyard（ひへいの社員証）, sparkles（まほろのキラキラ）は該当キャラで常に表示。
 * ・v2（2026-11-16）: 名前付き 10 人を参考画像に合わせて作り直した。API・関節名・userData・ポーズは v1 のまま。
 *   追加の props（常に表示）: wings・charm（ぺこち）, tassel（しわす）, scythe（たなかっぱの背中の大鎌）。
 * ・描画数の目安は 1 人あたりメッシュ 90〜130（v2 の 10 人は 150〜260）（輪郭の殻を含む）。ジオメトリと材質は全キャラで共有している。
 * ────────────────────────────────────────────────────────── */
(function(){
'use strict';
var T = window.THREE;
if (!T){ window.GOKUJO_CHARS = null; return; }
var PI = Math.PI, PI2 = PI*2, OUT = '#1b2130', OW = 0.011;
var DS = {side:T.DoubleSide};

/* ---------- materials / geometry caches ---------- */
var grad = null, toonC = {}, flatC = {}, geoC = {}, olMat = null;
function toonMat(hex, opt){
  if (!grad){ var a = [118,188,255], d = new Uint8Array(9); a.forEach(function(v,i){ d[i*3] = d[i*3+1] = d[i*3+2] = v; }); grad = new T.DataTexture(d, 3, 1, T.RGBFormat); grad.minFilter = grad.magFilter = T.NearestFilter; grad.generateMipmaps = false; grad.needsUpdate = true; }
  var k = hex + (opt ? JSON.stringify(opt) : '');
  return toonC[k] || (toonC[k] = new T.MeshToonMaterial(Object.assign({color:new T.Color(hex), gradientMap:grad}, opt || {})));
}
function flatMat(hex, opt){ var k = hex + (opt ? JSON.stringify(opt) : ''); return flatC[k] || (flatC[k] = new T.MeshBasicMaterial(Object.assign({color:new T.Color(hex)}, opt || {}))); }
function outline(m, w){   // 輪郭線：裏返した一回り大きい殻。w はワールド単位の厚み
  w = w || OW;
  var g = m.geometry; if (!g.boundingBox) g.computeBoundingBox();
  var b = g.boundingBox, s = m.scale;
  var sx = Math.max((b.max.x-b.min.x)*Math.abs(s.x), 1e-4), sy = Math.max((b.max.y-b.min.y)*Math.abs(s.y), 1e-4), sz = Math.max((b.max.z-b.min.z)*Math.abs(s.z), 1e-4);
  olMat = olMat || new T.MeshBasicMaterial({color:new T.Color(OUT), side:T.BackSide});
  var h = new T.Mesh(g, olMat);
  h.scale.set((sx+2*w)/sx, (sy+2*w)/sy, (sz+2*w)/sz);
  h.position.set((b.max.x+b.min.x)/2*(1-h.scale.x), (b.max.y+b.min.y)/2*(1-h.scale.y), (b.max.z+b.min.z)/2*(1-h.scale.z));
  h.userData.isOutline = true; m.add(h); return h;
}
function geo(k, f){ return geoC[k] || (geoC[k] = f()); }
function gSph(){ return geo('sph', function(){ return new T.SphereGeometry(1,18,14); }); }
function gSphS(){ return geo('sphS', function(){ return new T.SphereGeometry(1,10,8); }); }
function gSphP(ps, pl, ts, tl){ return geo('sp'+[ps,pl,ts,tl].map(function(v){ return v.toFixed(3); }).join('_'), function(){ return new T.SphereGeometry(1,20,10,ps,pl,ts,tl); }); }
function gCyl(q){ return geo('cy'+q.toFixed(2), function(){ return new T.CylinderGeometry(q,1,1,14); }); }
function gTube(q, ts, tl){ return geo('tb'+[q,ts,tl].map(function(v){ return v.toFixed(3); }).join('_'), function(){ return new T.CylinderGeometry(q,1,1,20,1,true,ts,tl); }); }
function gBox(){ return geo('box', function(){ return new T.BoxGeometry(1,1,1); }); }
function gCone(){ return geo('cone', function(){ return new T.ConeGeometry(1,1,10); }); }
function gOct(){ return geo('oct', function(){ return new T.OctahedronGeometry(1,0); }); }
function gTorus(sq, r){ return geo('tor'+(sq?'s':'r')+r, function(){ return sq ? new T.TorusGeometry(r,.03,4,4) : new T.TorusGeometry(r,.03,6,18); }); }

function M(parent, g, mat, x, y, z, sx, sy, sz, ol){
  var m = new T.Mesh(g, mat); m.position.set(x,y,z); m.scale.set(sx,sy,sz); parent.add(m);
  if (ol){ outline(m, ol); m.castShadow = true; }
  return m;
}
function cylM(parent, rTop, rBot, len, mat, zs, ol, y){
  var q = Math.max(.05, Math.round(rTop/rBot*20)/20);
  return M(parent, gCyl(q), mat, 0, y || 0, 0, rBot, len, rBot*(zs || 1), ol);
}
function grp(parent, x, y, z){ var g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; }
function shade(hex, f){ var c = new T.Color(hex); c.multiplyScalar(f); return '#' + c.getHexString(); }

/* ---------- extra geometry (v2) ---------- */
function gTorusT(sq, r, tube){ return geo('tt'+(sq?'s':'r')+r+'_'+tube, function(){ return sq ? new T.TorusGeometry(r,tube,4,4) : new T.TorusGeometry(r,tube,6,20); }); }
function gRing(t){ return geo('rg'+t, function(){ return new T.TorusGeometry(1,t,6,16); }); }
function gArc(r, tube, arc){ return geo('arc'+[r,tube,arc].join('_'), function(){ return new T.TorusGeometry(r,tube,6,18,arc); }); }
function gExt(k, pts, d){ return geo('ex'+k, function(){ var sh = new T.Shape(); pts.forEach(function(p, i){ if (i) sh.lineTo(p[0],p[1]); else sh.moveTo(p[0],p[1]); }); var g = new T.ExtrudeGeometry(sh, {depth:d, bevelEnabled:false}); g.translate(0,0,-d/2); return g; }); }
function gStar(){ var p = []; for (var i = 0; i < 10; i++){ var a = PI/2+i*PI/5, r = i % 2 ? .45 : 1; p.push([Math.cos(a)*r, Math.sin(a)*r]); } return gExt('star', p, 1); }
function gHeart(){ var p = []; for (var i = 0; i < 20; i++){ var t = i/20*PI2, s = Math.sin(t); p.push([16*s*s*s/17, (13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))/17+.15]); } return gExt('heart', p, 1); }
function gArrow(){ return gExt('arrow', [[-.5,.2],[.1,.2],[.1,.45],[.5,0],[.1,-.45],[.1,-.2],[-.5,-.2]], 1); }
function gBatWing(s){ return gExt('bw'+s, [[0,0],[.1,.13],[.27,.17],[.21,.07],[.31,.01],[.19,-.02],[.21,-.12],[.09,-.06],[0,-.1]].map(function(p){ return [p[0]*s, p[1]]; }), .02); }
function gBat(){ return gExt('bat', [[0,.12],[.12,.3],[.2,.12],[.5,.25],[.42,-.05],[.25,0],[.12,-.2],[0,-.05],[-.12,-.2],[-.25,0],[-.42,-.05],[-.5,.25],[-.2,.12],[-.12,.3]], 1); }
// リボン（幅 w・高さ h・厚み d）。tails で垂れを付ける
function bow(parent, mat, x, y, z, w, h, d, ol, tails){
  var g = grp(parent, x, y, z);
  [1,-1].forEach(function(s){ var c = M(g, gCone(), mat, s*w*.27,0,0, h*.5, w*.5, d, ol); c.rotation.z = s*PI/2;
    if (tails){ var t = M(g, gBox(), mat, s*w*.14, -h*.75, 0, w*.14, h*1.1, d*.6, ol); t.rotation.z = s*.3; } });
  M(g, gSph(), mat, 0,0,0, h*.22, h*.26, d*1.2, ol);
  return g;
}

/* ---------- character definitions ---------- */
var SKIN = '#f6d2b4', FAIR = '#fbe3d2';
var DEFS = {
  kunchi: { name:'くんち', role:'社長', g:true, round:.6, H:1.80, sh:.126, waist:.104, depth:.68, limb:1.0, skin:FAIR, color:'#8e9cc4', armOut:.2,
    outfit:{ top:'knit', topCol:'#f1f3f6', up:{L:'#cfc6e6', R:'#34353d'}, low:{L:'#cfc6e6', R:'#34353d'}, armScale:1.55, hem:true, pants:'#26262c', wide:true, shoes:'#3a3a44' },
    hair:{ style:'kuma', color:'#cfd0da', hat:'#8e9cc4', hatIn:'#c3cbe2', star:true, lace:'#26262c' },
    face:{ eye:'mh', iris:'#7fd0e0', sleepy:true, lash:true, brow:.7, glasses:'round', glassR:.31, glassTube:.032, glassCol:'#c9ced8', lens:true }, stance:'slouch', defaultPose:'idle' },
  marokichi: { name:'まろきち', role:'社外監査役', g:true, round:2, gk:{ sh:.85, leg:1.06 }, H:1.76, sh:.118, waist:.094, depth:.64, limb:1.0, color:'#4f9a4a',
    outfit:{ top:'suit', jacket:'#7a4e2c', vest:'#5a3820', pants:'#7a4e2c', shirt:'#f6f0e2', bow:'#b3262e', shoes:'#3a2416' },
    hair:{ style:'curly', color:'#4f9a4a', accent:'#c8242c' },
    face:{ eye:'mh', iris:'#8a5fd6', brow:.3, browCol:'#b8323a', browTilt:-.22, glasses:'square', glassR:.3, glassTube:.05, glassCol:'#2c2c30', glassW:1.2, freckles:true, birth:true, mouthO:true, beard:'#4f9a4a', mic:'#3a3a42', cyanEar:true }, stance:'gent', defaultPose:'bow' },
  hihei: { name:'ひへい', role:'インターン生', g:true, round:.6, H:1.72, sh:.112, waist:.088, depth:.58, limb:.86, skin:FAIR, color:'#f0c9b6', armOut:.17,
    outfit:{ top:'knit', topCol:'#2b2729', armScale:1.4, bell:1.25, hem:true, pants:'#222126', shoes:'#e9cdbf', lanyard:'#e58fa6' },
    hair:{ style:'kuma', color:'#3a3a44', hat:'#f0c9b6', hatIn:'#c9a08e', lace:'#e3c9a4', cover:true },
    face:{ eye:'mh', iris:'#5f8fe6', brow:.7, smile:true, candy:true }, stance:'casual', defaultPose:'wave' },
  mahoro: { name:'まほろ', role:'隠しキャラ', g:true, round:1, gk:{ leg:1.06, sh:.7 }, H:1.84, sh:.116, waist:.080, depth:.56, limb:.9, skin:FAIR, color:'#5a1f33',
    outfit:{ top:'suit', jacket:'#8d8e92', pants:'#2b2c2f', shirt:'#232327', low:'#232327', upScale:1.5, noHem:true, vneck:true, shoes:'#1e1e22' },
    hair:{ style:'swept1', color:'#eceef4' }, face:{ eye:'mh', iris:'#9aa0ae', brow:.6, lash:true, smile:true, kiss:-1 }, stance:'cool', defaultPose:'idle', sparkles:true },
  pekochi: { name:'ぺこち', role:'社員', g:true, round:1, H:1.54, sh:.092, waist:.066, depth:.58, limb:.8, skin:FAIR, color:'#f3a9c0', f:true, stride:.6, armOut:.2,
    outfit:{ top:'cardigan', cardigan:'#f6f5fa', inner:'#f6f5fa', armScale:1.25, bell:1.3, moe:.5, skirt:{ color:'#4b4d5a', len:.5, flare:1.55 }, legs:'#4b4d5a', shoes:'#3e404c' },
    hair:{ style:'hime', color:'#eceaf2', inner:'#a8e6d2', tip:'#a8e6d2', lenH:.44, wavy:true }, face:{ eye:'f', iris:'#e58aa0', brow:.5, hearts:'#f27a9a' }, stance:'timid', defaultPose:'file' },
  kirari: { name:'キラリ', role:'社長秘書', g:true, round:1, H:1.66, sh:.094, waist:.064, depth:.56, limb:.8, color:'#f8a8c0', f:true, stride:.5, armOut:.2,
    outfit:{ top:'dress', dress:'#fff3f1', collar:'#ffffff', sleeveStyle:'puffShort', glove:'#ffffff', skirt:{ color:'#f8c4d2', len:.5, flare:1.8, frill:'#ffffff' }, legs:'#ffffff', shoes:'#f08fb0' },
    hair:{ style:'hime', color:'#d9bd8c', lenH:0, twin:'#f4a9c0', bonnet:true }, face:{ eye:'f', iris:'#e0406e', brow:.5, lip:'#e0607a', kiss:-1, blush:true }, stance:'elegant', defaultPose:'tablet' },
  shiwasu: { name:'しわす', role:'バリキャリ', g:true, round:.9, H:1.68, sh:.098, waist:.066, depth:.56, limb:.8, skin:FAIR, color:'#f5b3c8', f:true, armOut:.24,
    outfit:{ top:'knit', topCol:'#f5c3d1', up:'#f8f6fa', low:'#f8f6fa', armScale:1.3, bell:1.9, moe:.3, skirt:{ color:'#f6f4f8', len:.5, flare:1.25 }, legs:FAIR, sock:{ color:'#f6f4f8', h:.45 }, shoes:'#f2a8c0' },
    hair:{ style:'hime', color:'#dcd6f0', inner:'#8f6fd0', tip:'#9d7fe0', lenH:.17 }, face:{ eye:'f', iris:'#9a5fd0', brow:.5, lip:'#e58a9a', sticker:1 }, stance:'confident', defaultPose:'phone' },
  seki: { name:'せき', role:'社内のお姫様', g:true, round:1, H:1.55, sh:.090, waist:.064, depth:.58, limb:.78, skin:FAIR, color:'#d9b8dc', f:true, stride:.6, armOut:.3,
    outfit:{ top:'knit', topCol:'#faf8fb', armScale:1.15, hem:true, skirt:{ color:'#f6c8d6', len:.5, flare:1.65 }, legs:'#fbfbfb', shoes:'#eaa0b8' },
    hair:{ style:'hime', color:'#d9b8dc', inner:'#e6a6cc', tip:'#e6a6cc', lenH:.3, wavy:true, bows:'#f8d3d8' }, face:{ eye:'f', iris:'#a9a0e0', brow:.5, blush:true, lip:'#f07a8a', flowers:true, mole:[.2,-.62], hoops:'#d9b45a' }, stance:'cute', defaultPose:'idle' },
  naa: { name:'なー', role:'社員', g:true, round:1, H:1.58, sh:.094, waist:.066, depth:.58, limb:.8, skin:FAIR, color:'#9fc4f2', f:true, stride:.75, armOut:.24,
    outfit:{ top:'cardigan', cardigan:'#d8d0e6', inner:'#55545f', innerW:.95, armScale:1.4, bell:1.5, moe:.65, skirt:{ color:'#55545f', len:.5, flare:1.5, frill:'#ffffff' }, legs:FAIR, sock:{ color:'#ffffff', h:.5 }, shoes:'#3c3b46' },
    hair:{ style:'hime', color:'#9fc4f2', inner:'#c9b4f0', lenH:.3, tuft:true, streak:'#f4f0ff' }, face:{ eye:'f', iris:'#5f86e0', brow:.5, blush:true, mole:[-.52,-.2], wink:true, mic:'#3a3a48', earrings:'#e2b23a' }, stance:'hearty', defaultPose:'laugh' },
  tanakappa: { name:'たなかっぱ', role:'取引先', g:true, round:1, gk:{ sh:.8 }, H:1.63, sh:.098, waist:.072, depth:.6, limb:.84, skin:FAIR, color:'#a3183c', f:true,
    outfit:{ top:'knit', topCol:'#f6f5fa', sleeveStyle:'puffShort', skirt:{ color:'#b7bac6', len:.44, flare:1.3 }, thigh:FAIR, legs:FAIR, sock:{ color:'#3a3838', h:.8 }, shoes:'#222226', badge:'#f08a24' },
    hair:{ style:'hime', color:'#eeeef4', inner:'#2f3a8a', lenH:.3, wavy:true, buns:true }, face:{ eye:'f', iris:'#e0303a', brow:.5, paint:'#7a4fc0' }, stance:'quirky', defaultPose:'wave',
    parts:{ scythe:['staff','blade','red'] } },   // parts：出し入れできる小物 → GLB の材質名（chars-glb.js の userData.setProp(名前, 出す？)）
  mob_a: { name:'社員A', role:'社員', g:true, round:0.9, gk:{ sh:.78 }, H:1.70, sh:.110, waist:.086, depth:.6, limb:.95, color:'#bcd3ec', mob:true,
    outfit:{ top:'shirt', shirt:'#bcd3ec', tie:'#5a6a8a', pants:'#5c6170', shoes:'#2c2a2a' },
    hair:{ style:'short', color:'#3a3028' }, face:{ eye:'m', brow:1 }, stance:'plain', defaultPose:'type' },
  mob_b: { name:'社員B', role:'社員', g:true, round:1, H:1.60, sh:.094, waist:.068, depth:.58, limb:.8, color:'#b9b3cf', f:true, mob:true, stride:.6,
    outfit:{ top:'cardigan', cardigan:'#b9b3cf', inner:'#f1ece6', skirt:{ color:'#77798a', len:.56, flare:1.25 }, legs:'#ecc6a8', shoes:'#4a4048' },
    hair:{ style:'pony', color:'#4a372c' }, face:{ eye:'f', brow:.6 }, stance:'plain', defaultPose:'type' },
  mob_c: { name:'社員C', role:'社員', g:true, round:1.02, gk:{ sh:.78 }, H:1.74, sh:.108, waist:.082, depth:.58, limb:.9, color:'#cfe0c8', mob:true,
    outfit:{ top:'shirt', shirt:'#cfe0c8', pants:'#4a3d36', shoes:'#2c2a2a' },
    hair:{ style:'part73', color:'#2c2c30' }, face:{ eye:'m', brow:1 }, stance:'plain', defaultPose:'type' },
  bucho: { name:'部長', role:'部長', g:true, round:0, gk:{ sh:.85, leg:1.0, head:.95, thigh:1.35 }, H:1.68, sh:.126, waist:.128, depth:.82, limb:1.15, skin:'#eec3a0', color:'#8b9099', mob:true, belly:true,
    outfit:{ top:'suit', jacket:'#8b9099', pants:'#8b9099', shirt:'#f4f1ea', tie:'#7a2a34', shoes:'#2a2420' },
    hair:{ style:'thin', color:'#8f9096' }, face:{ eye:'m', brow:1.5, browTilt:.25, mustache:true }, stance:'boss', defaultPose:'idle' },
  knight1: { name:'ナイトA', role:'せきのナイト', g:true, round:0.97, gk:{ sh:.78 }, H:1.78, sh:.120, waist:.088, depth:.6, limb:1.0, color:'#2f6fd6', mob:true,
    outfit:{ top:'vest', vest:'#2f6fd6', shirt:'#f6f6f2', tie:'#1f2c52', pants:'#2a2f45', shoes:'#1d1a18' },
    hair:{ style:'short', color:'#2f2a26' }, face:{ eye:'m', brow:1.3, browTilt:.15 }, stance:'guard', defaultPose:'idle' },
  knight2: { name:'ナイトB', role:'せきのナイト', g:true, round:0.9, gk:{ sh:.78 }, H:1.72, sh:.114, waist:.090, depth:.62, limb:1.0, color:'#2f6fd6', mob:true,
    outfit:{ top:'vest', vest:'#2f6fd6', shirt:'#f6f6f2', tie:'#1f2c52', pants:'#2a2f45', shoes:'#1d1a18' },
    hair:{ style:'mash', color:'#5b4634' }, face:{ eye:'m', brow:1.2, browTilt:.15 }, stance:'guard', defaultPose:'idle' }
};
Object.keys(DEFS).forEach(function(k){ DEFS[k].id = k; });
var PLAYERS = ['kunchi','marokichi','hihei','mahoro'];
var HEROINES = ['pekochi','kirari','shiwasu','seki','naa','tanakappa'];
var POSES = ['idle','walk','sneak','type','phone','shy','laugh','surprise','wave','file','tablet','bow','refuse','tap','tapped','handL','handR','hug','hugged'];
var JN = ['body','hip','spine','neck','head','lSh','lEl','rSh','rEl','lHip','lKn','rHip','rKn','lHand','rHand'];

/* ---------- head (unit space: head radius = 1, centre at origin, face +z) ---------- */
function surfZ(x, y){ return .96*Math.sqrt(Math.max(.01, 1-(x/.94)*(x/.94)-y*y)); }
function onFace(m, x, y, push){ m.position.set(x, y, surfZ(x,y)+(push || 0)); m.rotation.y = Math.asin(Math.max(-1, Math.min(1, x/.94)))*.85; m.rotation.x = -Math.asin(Math.max(-1, Math.min(1, y)))*.8; return m; }

function buildHead(hs, def, hr, u){
  var ow = OW/hr, f = def.face || {}, fem = !!def.f, skin = toonMat(def.skin || SKIN), ink = flatMat(OUT), hair = def.hair || {}, hcol = hair.color || '#333', id = def.id;
  M(hs, gSph(), skin, 0,0,0, .94,1,.96, ow);
  // ears / nose
  [1,-1].forEach(function(s){ M(hs, gSphS(), skin, s*.92,-.1,-.02, .1,.17,.13, 0); });
  onFace(M(hs, gSphS(), skin, 0,0,0, .075,.07,.07, 0), 0, -.26, .01);
  function dec(col, x, y, sx, sy, push, rz){ var m = onFace(M(hs, gSphS(), flatMat(col), 0,0,0, sx,sy,.012, 0), x, y, push || .004); if (rz) m.rotation.z = rz; return m; }
  // あざ・そばかす（眉や眼鏡の下の層）
  if (f.birth){ dec('#e3aaa6', -.5,.44, .3,.25); dec('#e3aaa6', -.64,.14, .2,.26); dec('#e3aaa6', -.3,.3, .2,.16); dec('#cf8088', -.58,-.3, .17,.13, .006); dec('#cf8088', -.44,-.22, .1,.08, .006); }
  if (f.freckles) [[.17,-.19],[.29,-.25],[.43,-.2],[.23,-.31],[.37,-.32],[.5,-.29]].forEach(function(q){ dec('#b98a78', q[0],q[1], .02,.02, .008); dec('#b98a78', -q[0],q[1]-.01, .02,.02, .008); });
  // eyes
  var big = f.eye === 'f', mid = f.eye === 'mh', iris = f.iris;
  var ex = .36, ey = big ? -.1 : -.06, ew = big ? .105 : mid ? .092 : .08, eh = big ? .16 : mid ? .14 : .115;
  if (iris){ ew *= 1.22; eh *= 1.16; }
  u.eyes = [1,-1].map(function(s){
    var e = new T.Group(); hs.add(e); onFace(e, s*ex, ey, .005);
    M(e, gSphS(), ink, 0,0,0, ew,eh,.04, 0);
    if (iris){ M(e, gSphS(), flatMat(iris), 0,-eh*.06,.022, ew*.8,eh*.82,.03, 0); M(e, gSphS(), ink, 0,0,.04, ew*.32,eh*.38,.02, 0); }
    if (big || mid) M(e, gSphS(), flatMat('#ffffff'), s*-.03, eh*.4, iris ? .055 : .03, .034,.04,.02, 0);
    if (big || f.lash){ var soft = iris && big, l = M(e, gBox(), ink, s*.02, eh*(soft ? .88 : .92), .01, ew*(soft ? 1.9 : 2.3), soft ? .03 : .045, .04, 0); l.rotation.z = soft ? 0 : s*.16; var l2 = M(e, gBox(), ink, s*(ew*(soft ? 1.08 : 1.25)), eh*(soft ? .86 : .95), .005, soft ? .075 : .1, soft ? .03 : .04, .035, 0); l2.rotation.z = s*(soft ? .5 : .75); }
    if (f.sleepy){ M(e, gBox(), skin, 0, eh*.8, .05, ew*2.3, eh*.7, .07, 0); M(e, gBox(), ink, 0, eh*.42, .075, ew*2.4,.04,.03, 0); }
    return e;
  });
  u.eyeBase = f.sleepy ? .8 : 1;
  // brows
  var bw = f.brow || 1, bcol = flatMat(f.browCol || shade(hcol, hcol === '#8f9096' ? .75 : fem ? .7 : .6));
  [1,-1].forEach(function(s){ var b = M(hs, gBox(), bcol, 0,0,0, big ? .2 : .24, .035+.02*bw, .04, 0); onFace(b, s*.36, big ? .2 : f.sleepy ? .22 : .17, .012); b.rotation.z = s*((f.browTilt || 0) + (big ? -.08 : 0)); });
  // stubble (under the mouth layer)
  if (f.stubble) M(hs, gSphP(.12*PI, .76*PI, .6*PI, .4*PI), toonMat(f.stubble), 0,0,0, .955,1.012,.975, 0);
  // mouth
  var mg = new T.Group(); hs.add(mg); onFace(mg, 0, f.mustache ? -.56 : -.52, f.stubble ? .025 : .008);
  if (f.mouthO){ M(mg, gSphS(), flatMat('#c9566a'), 0,0,0, .1,.125,.03, 0); M(mg, gSphS(), flatMat('#f4b0b0'), 0,-.01,.02, .065,.08,.02, 0); }
  else M(mg, gSphS(), flatMat(f.lip || (fem ? '#c8605a' : '#9a5546')), 0,0,0, f.lip ? .13 : f.smile ? .15 : .11, f.lip ? .05 : .035, .03, 0);
  u.mouth = mg;
  if (f.mustache){ var mc = toonMat(hcol); [1,-1].forEach(function(s){ var m = M(hs, gSphS(), mc, 0,0,0, .16,.06,.06, 0); onFace(m, s*.11, -.4, .03); m.rotation.z = s*-.28; }); }
  if (f.beard){ var bm0 = toonMat(f.beard); [[0,-1.02,.5,.2,.44],[.22,-.97,.44,.15,.34],[-.22,-.97,.44,.15,.34]].forEach(function(q){ var c = M(hs, gCone(), bm0, q[0],q[1],q[2], q[3],q[4],q[3]*.8, ow*.7); c.rotation.x = PI; }); }
  if (f.candy){ var cs = M(hs, gCyl(1), toonMat('#6a4a4a'), -.19,-.555,1.05, .028,.44,.028, 0); cs.rotation.set(1.75, 0, .5); }
  // blush / cheek marks
  u.blush = [1,-1].map(function(s){ return onFace(M(hs, gSphS(), flatMat('#f79a9a'), 0,0,0, .15,.09,.02, 0), s*.56, -.34, .004); });
  u.blushOn = !!f.blush;
  if (f.kiss){ var kx = f.kiss*.6, km = '#e8308a'; dec(km, kx-.035,-.275, .05,.035, .012, .35); dec(km, kx+.035,-.275, .05,.035, .012, -.35); dec(km, kx,-.33, .075,.035, .012); }
  if (f.hearts) [1,-1].forEach(function(s){ var h = M(hs, gHeart(), flatMat(f.hearts), 0,0,0, .1,.1,.02, 0); onFace(h, s*.56, -.36, .014); });
  if (f.mole) dec(OUT, f.mole[0], f.mole[1], .024,.024, .012);
  if (f.flowers) [1,-1].forEach(function(s){ dec('#ffffff', s*.6,-.27, .035,.035, .012); dec('#ffd3e2', s*.67,-.2, .025,.025, .012); dec('#ffffff', s*.52,-.3, .02,.02, .012); });
  if (f.sticker){ dec('#9fe6d8', .5,-.34, .04,.04, .012); dec('#ffffff', .58,-.28, .03,.03, .012); dec('#c9b4f0', .44,-.4, .028,.028, .012); }
  if (f.paint){ dec(f.paint, .4,-.34, .022,.03, .012); dec(f.paint, .4,-.42, .02,.02, .012); dec(f.paint, .47,-.39, .016,.016, .012); }
  // glasses
  if (f.glasses){ var sq = f.glasses === 'square', gr = f.glassR || (sq ? .27 : .25), gz = surfZ(ex, ey)+.1, gm = flatMat(f.glassCol || OUT), gw = f.glassW || 1;
    [1,-1].forEach(function(s){ var g = M(hs, gTorusT(sq, gr, f.glassTube || .03), gm, s*(ex+(gw-1)*.06), ey, gz, 1,1,1, 0); if (sq){ g.rotation.z = PI/4; g.scale.set(gw*.5+.5, gw*.5+.5, 1); g.rotation.z = PI/4; }
      g.rotation.y = s*.18;
      if (f.lens) M(hs, gSphS(), flatMat('#e4f4ff', {transparent:true, opacity:.3, depthWrite:false}), s*ex, ey, gz, gr,gr,.01, 0).rotation.y = s*.18; });
    M(hs, gBox(), gm, 0, ey+.03, gz+.02, .2,.04,.04, 0);
    [1,-1].forEach(function(s){ var a = M(hs, gBox(), gm, s*.78, ey+.02, gz-.42, .035,.035,.8, 0); a.rotation.y = s*.22; }); }
  if (f.earrings) [1,-1].forEach(function(s){ M(hs, gSphS(), toonMat(f.earrings), s*.95,-.42,.02, .075,.095,.075, 0); });
  if (f.hoops) [1,-1].forEach(function(s){ var r = M(hs, gRing(.14), toonMat(f.hoops), s*.97,-.55,.06, .12,.12,.12, 0); r.rotation.y = s*.5; M(hs, gSphS(), toonMat('#ffffff'), s*.97,-.72,.06, .05,.05,.05, 0); });
  if (f.cyanEar) [1,-1].forEach(function(s){ M(hs, gBox(), toonMat('#1d2a33'), s*1.0,-.72,.06, .1,.46,.06, ow*.5); M(hs, gBox(), flatMat('#4fe6e0'), s*1.0,-.72,.06, .05,.38,.075, 0); });
  if (f.mic){ var dk = toonMat(f.mic); M(hs, gBox(), dk, 1.0,-.1,0, .1,.26,.2, 0); var bm = M(hs, gBox(), dk, .86,-.4,.42, .035,.035,.75, 0); bm.rotation.set(.45,-.3,0); M(hs, gSphS(), dk, .66,-.56,.74, .08,.08,.08, 0); }

  // hair
  var hm = toonMat(hcol, DS), st = hair.style, him = toonMat(hair.inner || shade(hcol, .86), DS), htm = toonMat(hair.tip || hcol, DS);
  function cap(r, th, tx, tz, sx){ var m = M(hs, gSphP(0,PI2,0,th), hm, 0,0,0, r*(sx || .97), r, r, ow); m.rotation.set(tx, 0, tz || 0); return m; }
  function back(r, t0, t1){ return M(hs, gSphP(PI, PI, t0*PI, (t1-t0)*PI), hm, 0,0,0, r*.96, r, r, ow); }
  function blob(x, y, z, sx, sy, sz, rz, ry, mat){ var m = M(hs, gSph(), mat || hm, x,y,z, sx,sy,sz, ow); m.rotation.set(0, ry || 0, rz || 0); return m; }
  function shell(mat, r, p0, p1, t0, t1, rz, noOl){ var m = M(hs, gSphP(p0*PI, (p1-p0)*PI, t0*PI, (t1-t0)*PI), mat, 0,0,0, r*.97, r, r, noOl ? 0 : ow); if (rz) m.rotation.z = rz; return m; }
  function pt(r, x, y, z){ var l = Math.sqrt(x*x+y*y+z*z) || 1; return [x/l*r, y/l*r, z/l*r]; }
  function curtain(parent, mat, arcDeg, y0, y1, r0, r1, zsc, noOl){ var arc = arcDeg*PI/180, q = Math.round(r0/r1*20)/20; return M(parent, gTube(q, PI-arc/2, arc), mat, 0,(y0+y1)/2,0, r1, y0-y1, r1*(zsc || 1), noOl ? 0 : ow); }
  var hang = null;
  if (st === 'short'){ cap(1.07, .5*PI, -.32); back(1.05, .3, .72); blob(.1,.86,.5, .6,.2,.36, -.1); }
  else if (st === 'thin'){ cap(1.035, .5*PI, -.55); back(1.035, .3, .7); }
  else if (st === 'part73'){ cap(1.07, .5*PI, -.3, .1); back(1.05, .3, .72); blob(.34,.82,.3, .62,.26,.66, -.28); blob(-.5,.72,.42, .34,.2,.5, .5); }
  else if (st === 'mash'){ cap(1.13, .53*PI, -.1); back(1.1, .3, .74); blob(0,.5,.74, .8,.36,.34, 0); }
  else if (st === 'pony'){ cap(1.07, .5*PI, -.3); back(1.06, .3, .76); blob(-.2,.6,.74, .6,.18,.3, .3); blob(0,.3,-1.1, .3,.3,.3); var pt0 = M(hs, gCone(), hm, 0,-.55,-1.22, .3,1.3,.3, ow); pt0.rotation.x = PI-.15; }
  else if (st === 'curly'){   // まろきち：緑のもこもこ
    cap(1.06, .5*PI, -.4); back(1.05, .3, .74);
    var i, a;
    for (i = 0; i < 11; i++){ a = i/11*PI2+.28; var fr = Math.sin(a) > .3; blob(Math.cos(a)*.98, (fr ? .7 : .42)+.08*Math.sin(i*2.3), Math.sin(a)*(fr ? .8 : .98), .36,.34,.36); }
    for (i = 0; i < 6; i++){ a = i/6*PI2+.5; blob(Math.cos(a)*.56, 1.0, Math.sin(a)*.56-.05, .38,.34,.38); }
    blob(0,1.16,-.05, .36,.3,.36);
    var am = toonMat(hair.accent || '#c8242c');
    [[-1.05,.55,-.6,1.0],[1.05,.55,-.6,-1.0],[-.6,1.05,-.8,.6],[.6,1.05,-.8,-.6],[0,.5,-1.25,0]].forEach(function(q){ var c = M(hs, gCone(), am, q[0],q[1],q[2], .2,.62,.14, ow); c.rotation.set(q[3] ? 0 : -1.2, 0, q[3]); });
    [['#2a2a2e',0],['#f4f4f4',1]].forEach(function(q){ var p = pt(1.46, .8, .78-q[1]*.34, .5), c = M(hs, gArrow(), toonMat(q[0]), p[0],p[1],p[2], .34,.3,.07, ow*.6); c.rotation.set(0, .6, q[1] ? -1.9 : -1.2); });
  }
  else if (st === 'kuma'){   // クマ耳帽子（くんち・ひへい）
    cap(1.06, .5*PI, hair.cover ? -.25 : -.1); back(1.05, .3, .74);
    if (hair.cover){ shell(hm, 1.085, .62, .95, .2, .6, -.42); blob(-.4,.4,.88, .5,.2,.2, .3, -.3); }
    else { blob(.3,.42,.86, .5,.2,.22, -.42, .25); blob(-.42,.44,.82, .4,.18,.22, .42, -.35); blob(.74,.18,.62, .14,.3,.2, -.1); blob(-.74,.18,.62, .14,.3,.2, .1); }
    var hat = toonMat(hair.hat, DS), hin = toonMat(hair.hatIn), lace = toonMat(hair.lace), dk2 = toonMat('#3a3238');
    var hc = M(hs, gSphP(0,PI2,0,.47*PI), hat, 0,0,0, 1.2,1.2,1.2, ow); hc.rotation.x = -.5;
    [1,-1].forEach(function(s){
      M(hs, gSph(), hat, s*.82,1.04,-.12, .38,.38,.25, ow);
      if (hair.star) M(hs, gStar(), toonMat('#f6f6f0'), s*.82,1.05,.13, .19,.19,.06, 0);
      else M(hs, gSph(), hin, s*.82,1.04,.07, .2,.2,.12, 0);
      var fg = grp(hs, s*1.1, .22, .1); fg.rotation.z = s*.12;
      M(fg, gCyl(.8), hat, 0,-.72,0, .3,1.44,.2, ow);
      M(fg, gSph(), hat, 0,-1.44,0, .3,.27,.2, ow);
      for (var n = 0; n < 4; n++){ var r = M(fg, gCyl(1), lace, 0,-.36-n*.27,0, .285,.05,.21, 0); r.rotation.z = (n % 2 ? 1 : -1)*.34; }
      bow(fg, lace, s*.12, -1.42, .2, .34, .2, .05, ow*.6, true);
    });
    var p1 = pt(1.2, 0,.86,.62), mz = M(hs, gSph(), hin, p1[0],p1[1],p1[2], .24,.17,.14, ow*.6); mz.rotation.x = -.95;
    p1 = pt(1.35, 0,.9,.66); M(hs, gSph(), dk2, p1[0],p1[1],p1[2], .075,.055,.055, 0);
    [1,-1].forEach(function(s){ var p = pt(1.27, s*.46,.92,.5); M(hs, gSph(), dk2, p[0],p[1],p[2], .1,.1,.1, 0); });
    if (id === 'hihei'){ var sp = pt(1.12, .52,.4,.84); M(hs, gStar(), toonMat('#b9a6e8'), sp[0],sp[1],sp[2], .1,.1,.04, ow*.5).rotation.y = .5;
      var fl = toonMat('#f6b3c6'); for (var k = 0; k < 5; k++){ a = k/5*PI2; M(hs, gSphS(), fl, -.9, -.44+Math.sin(a)*.06, .3+Math.cos(a)*.06, .035,.045,.045, 0); } }
    if (id === 'kunchi') [1,-1].forEach(function(s){ var em = toonMat('#f7b6d2'); M(hs, gSphS(), em, s*.86,-.52,.34, .06,.07,.06, 0); M(hs, gSphS(), em, s*.84,-.4,.34, .02,.06,.02, 0); M(hs, gSphS(), em, s*.89,-.4,.34, .02,.06,.02, 0); });
  }
  else if (st === 'swept1'){   // まほろ：流した前髪で片目が隠れる
    cap(1.08, .5*PI, -.34); back(1.07, .3, .8);
    shell(hm, 1.1, .5, .95, .14, .58, -.2); shell(hm, 1.09, .08, .5, .14, .38, .2);
    [1,-1].forEach(function(s){ var c = M(hs, gCone(), hm, s*1.04,-.4,.28, .13,.5,.1, ow); c.rotation.z = PI+s*.5; var c2 = M(hs, gCone(), hm, s*.96,-.5,-.3, .13,.5,.1, ow); c2.rotation.z = PI+s*.4; });
    blob(0,-.72,-.92, .17,.3,.17); M(hs, gCyl(1), toonMat('#3a1522'), 0,-.52,-.92, .19,.08,.19, 0);
    M(hs, gBox(), toonMat('#c9ccd6'), .96,-.6,.08, .035,.3,.035, 0); M(hs, gSphS(), toonMat('#c9ccd6'), .96,-.42,.08, .06,.06,.06, 0);
  }
  else if (st === 'hime'){   // ぱっつん前髪 + ロング
    cap(1.1, .5*PI, -.2);
    shell(hm, 1.105, .05, .24, .3, .74); shell(hm, 1.105, .76, .95, .3, .74);
    if (hair.streak){ shell(toonMat(hair.streak, DS), 1.112, .3, .37, .1, .44, 0, true); shell(toonMat('#f6c3dc', DS), 1.112, .6, .65, .1, .44, 0, true); }
    hang = grp(hs);
    var yEnd = -(hair.lenH || 0)*def.H/hr;
    curtain(hang, him, 232, .1, -1.26, 1.06, 1.02, 1, true);
    curtain(hang, hm, 232, .15, -1.3, 1.11, 1.09);
    if (yEnd < -1.7){
      var yt = hair.tip ? yEnd+(-yEnd-1.2)*.22 : yEnd;
      curtain(hang, hm, 150, -1.2, yt, 1.1, 1.22, .86);
      if (hair.tip) curtain(hang, htm, 150, yt+.03, yEnd, 1.22, 1.25, .86);
      if (hair.wavy) [-1.05,-.55,0,.55,1.05].forEach(function(x, n){ M(hang, gSph(), htm, x, yEnd-.02+(n % 2)*.1, -Math.sqrt(Math.max(.05, 1.56-x*x))*.86, .3,.3,.24, ow); });
      if (hair.inner) curtain(hang, him, 150, -1.2, yEnd+.1, 1.04, 1.16, .86, true);
    }
    if (hair.twin){   // キラリ：低いツインテールを肩の前へ
      var tm2 = toonMat(hair.twin);
      [1,-1].forEach(function(s){ var tg = grp(hs, s*1.0, -.42, -.05); tg.rotation.set(-.42, 0, s*.08);
        M(tg, gSph(), hm, 0,-.95,0, .3,.95,.3, ow); M(tg, gSph(), hm, s*.04,-1.75,0, .22,.4,.22, ow);
        bow(tg, tm2, 0, -.05, .18, .5, .26, .07, ow*.6, true); });
    }
    if (hair.bonnet){ var wm = toonMat('#fffaf4'), bg = grp(hs, 0, .1, -.12); bg.rotation.x = -.12;
      M(bg, gArc(1.2, .15, PI), wm, 0,0,0, 1,1,.8, ow);
      for (var j = 0; j < 9; j++){ a = (j+.5)/9*PI; M(bg, gSph(), wm, Math.cos(a)*1.36, Math.sin(a)*1.36, .02, .14,.14,.09, ow); }
      var pk = toonMat('#f4a9c0'); [1,-1].forEach(function(s){ bow(bg, pk, s*1.24, .12, .14, .36, .2, .06, ow*.6, true); });
      var hp = pt(1.13, .5,.5,.8), hh = M(hs, gHeart(), toonMat('#e02a3c'), hp[0],hp[1],hp[2], .11,.11,.06, ow*.5); hh.rotation.set(-.3,.5,-.2); }
    if (hair.bows){ var bwm = toonMat(hair.bows); [1,-1].forEach(function(s){ var bp2 = pt(1.2, s*1.0,.66,.32), b = bow(hs, bwm, bp2[0],bp2[1],bp2[2], .86, .52, .1, ow, true); b.rotation.set(0, s*.75, s*-.4); blob(s*.9,.6,-.05, .2,.26,.3); }); }
    if (hair.tuft){ blob(-.86,.95,.1, .16,.34,.16, .7); var cp = pt(1.13, -.62,.6,.6), cg = grp(hs, cp[0],cp[1],cp[2]); cg.rotation.set(-.3,-.6,.2);
      M(cg, gSph(), toonMat('#f6b3c8'), 0,0,0, .2,.13,.05, ow*.5); [.5,-.5].forEach(function(r){ M(cg, gBox(), flatMat('#55545f'), 0,0,.05, .24,.03,.02, 0).rotation.z = r; }); }
    if (hair.buns){ [1,-1].forEach(function(s){ blob(s*1.0,.52,-.12, .27,.27,.27);
        var eg = grp(hs, s*.52, 1.12, -.12); eg.rotation.z = s*-.28; M(eg, gSph(), toonMat('#ffffff'), 0,.12,0, .17,.36,.09, ow); M(eg, gSph(), toonMat('#e3dcf6'), 0,.1,.06, .08,.22,.05, 0); });
      var bp = pt(1.13, -.66,.42,.62), bt = M(hs, gBat(), toonMat('#26262c'), bp[0],bp[1],bp[2], .3,.3,.05, ow*.4); bt.rotation.set(0,-.7,.2); }
    if (id === 'pekochi'){ var mint = toonMat('#8fd9c4'), pkm = toonMat('#f3a9c0');
      M(hs, gArc(1.16, .07, PI), toonMat('#bfeee0'), 0,-.05,-.05, 1,1,1, ow*.7);
      [1,-1].forEach(function(s){ M(hs, gSph(), pkm, s*1.08,-.1,-.02, .17,.32,.32, ow);
        var hg = grp(hs, s*.52, .98, .12); hg.rotation.z = s*-.55; M(hg, gCone(), mint, 0,.22,0, .17,.5,.17, ow); var tp = M(hg, gCone(), mint, s*-.07,.52,0, .1,.3,.1, ow); tp.rotation.z = s*.6; });
    }
  }
  u.hang = hang;
}

/* ---------- body ---------- */
function make(id, heads){
  var def = DEFS[id] || DEFS.mob_a; heads = heads || 6;
  var H = def.H, hh = H/heads, hr = hh*.475, L = H*(.40+.012*heads), neckLen = .028*H;
  var spY = .02*H, TL = (H-hh-neckLen)-(L+spY);
  var limb = def.limb || 1, o = def.outfit || {}, zs = def.depth || .6;
  var shX = def.sh*H, wR = def.waist*H, rTop = shX*.9;
  var U = .158*H, F = .158*H, armR = .027*H*limb, hR = .025*H*Math.sqrt(limb);
  var thR = .043*H*(limb*.5+.5), knR = thR*.8, anR = thR*.6, hipX = thR*1.08, shoeH = .02*H;
  if (o.wide){ thR *= 1.12; knR = thR; anR = thR*1.05; hipX = thR*1.04; }
  if (def.g){   // 原神式の体（blender/gkg.py の G・g_builder と同じ式。片方を変えたら必ずもう片方も）：頭を少し小さく、股下を長く、肩幅を細く、腕を少し短く（上腕 .14H・前腕 .13H）、手は細身
    var gk = def.gk || {};   // gk：キャラごとに原神式の比率を変える任意項目（sh：肩幅の倍率、leg：股下の倍率、head：頭身の倍率（小さいほど頭が大きい）、thigh：脚の太さの倍率）。無ければ .65 / 1.161 / 1.0583 / 1（gkg.py の g_builder(sh_k, leg_k, heads_k, th_k) と同じ）
    hh = H/(heads*(gk.head || 1.0583)); hr = hh*.475; L = H*(.40+.012*heads)*(gk.leg || 1.161); TL = (H-hh-neckLen)-(L+spY);
    shX = def.sh*H*(gk.sh || .65); rTop = shX*.9; U = .14*H; F = .13*H; armR = .02875*H*limb; hR = .032*H*Math.sqrt(limb);   // hR は手の半径（手の長さは約 2.85×hR、幅は約 1.45×hR）。長さの値を入れると手が大きくなりすぎる
    thR = .04*H*(limb*.5+.5)*(gk.thigh || 1); knR = thR*.8; anR = thR*.6; hipX = thR*1.3;
    if (o.wide){ thR *= 1.12; knR = thR; anR = thR*1.05; hipX = thR*1.2; }
  }
  var skinM = toonMat(def.skin || SKIN);
  var topCol = o.topCol || (o.top === 'suit' ? o.jacket : o.top === 'cardigan' ? o.cardigan : o.top === 'sweater' ? o.sweater : o.top === 'dress' ? o.dress : o.top === 'vest' ? o.vest : o.shirt);
  var sleeveCol = o.top === 'vest' ? o.shirt : topCol;
  var topM = toonMat(topCol), slM = toonMat(sleeveCol);
  var botCol = o.skirt ? o.skirt.color : o.pants, botM = toonMat(botCol), legM = toonMat(o.skirt ? o.legs : o.pants), thM = o.skirt ? (o.thigh ? toonMat(o.thigh) : botM) : legM, shoeM = toonMat(o.shoes || '#222');

  var root = new T.Group(), J = {}, props = {}, u = { def:def, J:J, H:H, L:L, U:U, F:F, hr:hr, TL:TL, shX:shX, wR:wR, zs:zs, hR:hR, armOut:def.armOut || .09, props:props, fx:{} };
  var s0 = 0; for (var i = 0; i < id.length; i++) s0 = (s0*31 + id.charCodeAt(i)) % 997; u.seed = s0/997*6.28;
  function frontZ(y){ var f = Math.max(0, Math.min(1, (y+.01*H)/(TL-.025*H))); return (wR+(rTop-wR)*f)*zs; }
  u.frontZ = frontZ;

  J.body = grp(root);
  J.hip = grp(J.body, 0, L, 0);
  M(J.hip, gSph(), botM, 0,-.004*H,0, hipX+thR*.96, .062*H, Math.max(thR*1.12, wR*zs*.98), OW);
  // legs
  [1,-1].forEach(function(s){
    var hp = grp(J.hip, s*hipX, -.012*H, 0), kn = grp(hp, 0, -L/2, 0);
    J[s > 0 ? 'lHip' : 'rHip'] = hp; J[s > 0 ? 'lKn' : 'rKn'] = kn;
    cylM(hp, thR, knR, L/2*(o.skirt ? .96 : 1), thM, 1, OW, -L/4*(o.skirt ? .96 : 1));
    M(kn, gSphS(), legM, 0,0,0, knR,knR,knR, 0);
    var sl = L/2-shoeH;
    if (o.sock){ var hS = o.sock.h, rm = knR+(anR-knR)*(1-hS), l1 = sl*(1-hS); cylM(kn, knR, rm, l1, legM, 1, OW, -l1/2); cylM(kn, rm*1.05, anR*1.05, sl-l1, toonMat(o.sock.color), 1, OW, -l1-(sl-l1)/2); }
    else cylM(kn, knR, anR, sl, legM, 1, OW, -sl/2);
    M(kn, gSph(), shoeM, 0, -L/2+shoeH*.95, .03*H, Math.max(anR*1.25, .026*H), shoeH, .064*H, OW);
  });
  // skirt（両脚の平均の向きに従う）
  var SK = null;
  if (o.skirt){ var sk = o.skirt, hemX = (hipX+thR)*sk.flare, hemZ = sk.tight ? thR*1.5 : hemX*.88, upL = Math.min(sk.len, .5)*L, top = .04*H;
    var up = grp(J.hip), sm = toonMat(sk.color);
    var q = Math.min(1, Math.round(Math.max(wR*1.04, (hipX+thR)*.94)/hemX*20)/20); hemZ = Math.max(hemZ, thR*1.3/q);
    M(up, gCyl(q), sm, 0, (top-upL)/2, 0, hemX, upL+top, hemZ, OW);
    u.skirtUp = up; u.skirtLow = null;
    if (sk.frill) M(up, gCyl(.94), toonMat(sk.frill), 0, -upL+.006*H, 0, hemX*1.07, .03*H, hemZ*1.07, OW);
    if (sk.len > .5){ var lowL = (sk.len-.5)*L, hem2 = hemX*1.1, low = grp(up, 0, -upL, 0); M(low, gSph(), sm, 0,0,0, hemX,hemX*.5,hemZ, 0); var q2 = Math.round(hemX/hem2*20)/20; M(low, gCyl(q2), sm, 0, -lowL/2, 0, hem2, lowL, hemZ*1.1, OW); u.skirtLow = low; }
    SK = { up:up, q:q, hemX:hemX, hemZ:hemZ, upL:upL, top:top };
    SK.f = function(y){ return q+(1-q)*(top-y)/(top+upL); };
    // スカートの面に沿った帯（角度 th0〜th1、高さ y0〜y1、k 倍の半径）
    SK.band = function(mat, th0, th1, y0, y1, k, ol){ var f0 = SK.f(y0), f1 = SK.f(y1); return M(up, gTube(f0/f1, th0, th1-th0), mat, 0,(y0+y1)/2,0, hemX*f1*k, y0-y1, hemZ*f1*k, ol || 0); };
  }

  // spine / torso
  J.spine = grp(J.hip, 0, spY, 0);
  var tl = TL-.025*H;
  cylM(J.spine, rTop, wR, tl, topM, zs, OW, -.01*H+tl/2);
  M(J.spine, gSph(), topM, 0, TL-.035*H, 0, shX*.98, .046*H, rTop*zs, OW);
  if (def.belly) M(J.spine, gSph(), topM, 0, TL*.3, wR*zs*.28, wR*1.02, TL*.36, wR*zs*.98, OW);
  var zsB = Math.max(zs, (thR*1.2)/(wR*1.1));
  if ((o.top === 'suit' || o.top === 'cardigan' || o.top === 'vest' || o.hem) && !o.noHem) cylM(J.spine, wR*1.02, wR*1.1+(o.top === 'cardigan' ? .006*H : 0), .075*H, topM, zsB, OW, -.04*H);
  // fronts
  var bz = def.belly ? wR*zs*.3 : 0;
  function strip(col, w, y0, y1, push, flat){ var yc = (y0+y1)/2; return M(J.spine, gBox(), flat ? flatMat(col) : toonMat(col), 0, yc, frontZ(yc)-.006*H+(push || 0)+(yc < TL*.5 ? bz : bz*.5), w, y1-y0, .014*H, 0); }
  var nkR = .027*H*Math.sqrt(limb);
  if (o.top === 'suit'){
    if (o.vneck) M(J.spine, gExt('vee', [[-1,1],[1,1],[0,-1]], 1), toonMat(o.shirt), 0, TL*.64, frontZ(TL*.64)+.001*H, rTop*.4, TL*.31, .014*H, 0);
    else strip(o.shirt, rTop*.62, TL*.5, TL-.045*H, .002*H);
    if (o.vest) strip(o.vest, rTop*.7, TL*.2, TL*.72, .004*H);
    var lm = toonMat(shade(o.jacket, .82));
    if (!o.vneck) [1,-1].forEach(function(s){ var l = M(J.spine, gBox(), lm, s*rTop*.34, TL*.7, frontZ(TL*.7)+.001*H+bz*.5, rTop*.24, TL*.46, .016*H, 0); l.rotation.z = s*.26; });
    if (o.tie){ strip(o.tie, .03*H, TL*.42, TL-.07*H, .007*H); M(J.spine, gBox(), toonMat(o.tie), 0, TL-.065*H, frontZ(TL-.07*H)+.004*H, .036*H,.026*H,.02*H, 0); }
    if (o.bow){ var bm = toonMat(o.bow); [1,-1].forEach(function(s){ var w = M(J.spine, gCone(), bm, s*.022*H, TL-.062*H, frontZ(TL-.07*H)+.008*H, .017*H,.04*H,.012*H, 0); w.rotation.z = s*PI/2; }); M(J.spine, gSphS(), bm, 0, TL-.062*H, frontZ(TL-.07*H)+.01*H, .009*H,.011*H,.009*H, 0); }
  } else if (o.top === 'cardigan'){
    if (o.inner !== o.cardigan) strip(o.inner, rTop*(o.innerW || .6), -.03*H, TL-.05*H, .002*H);
  } else if (o.top === 'vest'){
    strip(o.shirt, rTop*.5, TL*.6, TL-.045*H, .002*H); strip(o.tie, .028*H, TL*.56, TL-.06*H, .006*H);
  } else if (o.top === 'shirt'){
    if (o.tie){ var t = strip(o.tie, .03*H, TL*.3, TL-(o.tieLoose ? .095 : .065)*H, .004*H); if (o.tieLoose){ t.rotation.z = .07; M(J.spine, gBox(), toonMat(o.tie), .004*H, TL-.092*H, frontZ(TL-.09*H)+.004*H, .036*H,.026*H,.02*H, 0); } }
  } else if (o.top === 'dress'){
    if (o.ribbon){ var rm = toonMat(o.ribbon); [1,-1].forEach(function(s){ var w = M(J.spine, gCone(), rm, s*.022*H, TL-.085*H, frontZ(TL-.09*H)+.006*H, .018*H,.04*H,.012*H, 0); w.rotation.z = s*PI/2; }); }
  }
  // collar
  if (o.top === 'dress' && o.collar) cylM(J.spine, nkR*1.1, nkR*2.5, .022*H, toonMat(o.collar), zs+.15, OW*.7, TL+.0*H);
  else if (o.top === 'sweater') cylM(J.spine, nkR*1.2, nkR*1.35, .04*H, topM, 1, OW*.7, TL+.012*H);
  else if (o.top !== 'knit' && (o.shirt || o.inner)) cylM(J.spine, nkR*1.15, nkR*1.5, .022*H, toonMat(o.shirt || o.inner), 1, 0, TL+.004*H);
  // 社員証・入館証
  if (o.lanyard){ var lg = grp(J.spine), lmm = toonMat(o.lanyard), cy = TL*.36, cz = frontZ(cy)+.012*H;
    [1,-1].forEach(function(s){ var st = M(lg, gBox(), lmm, s*.028*H, (TL-.03*H+cy+.03*H)/2, (frontZ(TL*.8)+cz)/2+.002*H, .01*H, TL-.06*H-cy, .006*H, 0); st.rotation.z = s*.115; });
    M(lg, gBox(), toonMat('#ffffff'), 0, cy, cz, .062*H,.08*H,.008*H, OW*.6); M(lg, gBox(), lmm, 0, cy+.027*H, cz+.004*H, .062*H,.02*H,.004*H, 0); M(lg, gBox(), flatMat('#c9cdd6'), 0, cy-.012*H, cz+.004*H, .03*H,.03*H,.004*H, 0);
    props.lanyard = lg; }
  if (o.badge){ var bg = grp(J.spine, rTop*.45, TL*.6, 0), by = TL*.6; bg.position.z = frontZ(by)+.004*H;
    M(bg, gBox(), toonMat('#ffffff'), 0,0,0, .07*H,.05*H,.008*H, OW*.6); M(bg, gBox(), toonMat(o.badge), 0,.016*H,.004*H, .07*H,.018*H,.004*H, 0); M(bg, gBox(), flatMat('#8d9199'), 0,.032*H,0, .016*H,.016*H,.01*H, 0);
    props.badge = bg; }

  // neck / head
  J.neck = grp(J.spine, 0, TL, 0);
  cylM(J.neck, nkR*.92, nkR, neckLen+hr*.5, skinM, 1, OW, (neckLen+hr*.5)/2-.004*H);
  J.head = grp(J.neck, 0, neckLen, 0);
  var hs = grp(J.head, 0, hr*.97, 0); hs.scale.setScalar(hr);
  u.hc = hr*.97; buildHead(hs, def, hr, u);

  // arms
  var shY = TL-(def.g ? .038 : .03)*H; u.shY = shY;
  var as = o.armScale || 1, upS = as*(o.upScale || 1), bell = o.bell || 0, ext = (o.moe || 0)*hR*(def.g ? 2.2 : 2), puffS = o.sleeveStyle === 'puffShort';
  function pick(v, s){ return v && typeof v === 'object' ? v[s > 0 ? 'L' : 'R'] : v; }
  var endR = armR*(bell ? .9*as*bell : .7*as), endY = -(F+ext);
  u.cuffR = bell ? endR*1.2 : armR*as*.85; u.cuffExt = ext;   // 袖口の半径と、手首から先へ伸びる長さ（顔に手を当てるとき、袖口が顔に入らないように使う）
  [1,-1].forEach(function(s){
    var sh = grp(J.spine, s*shX, shY, 0), el = grp(sh, 0, -U, 0), hd = grp(el, 0, -F, 0);
    J[s > 0 ? 'lSh' : 'rSh'] = sh; J[s > 0 ? 'lEl' : 'rEl'] = el; J[s > 0 ? 'lHand' : 'rHand'] = hd;
    var upM = puffS ? skinM : toonMat(pick(o.up, s) || sleeveCol), lwM = puffS ? skinM : pick(o.low, s) ? toonMat(pick(o.low, s)) : o.sleeve === 'rolled' ? skinM : upM;
    var ur = armR*(puffS ? 1 : upS), lr = armR*(puffS ? 1 : as);
    M(sh, gSph(), puffS ? slM : upM, 0,0,0, ur*1.15,ur*1.15,ur*1.15, OW);
    cylM(sh, ur, ur*.9, U, upM, 1, OW, -U/2);
    if (puffS) M(sh, gSph(), slM, 0,-U*.2,0, armR*2.0,U*.42,armR*2.0, OW);
    M(el, gSphS(), o.sleeve === 'rolled' ? upM : lwM, 0,0,0, lr*.92,lr*.92,lr*.92, 0);
    if (o.sleeve === 'rolled') cylM(el, ur*1.12, ur*1.12, .028*H, upM, 1, OW*.7, .006*H);
    if (bell) cylM(el, lr*.9, lr*.9*bell, F+ext, lwM, 1, OW, -(F+ext)/2);
    else cylM(el, lr*.86, lr*.7, F+ext, lwM, 1, OW, -(F+ext)/2);
    if (def.g) M(hd, gSph(), o.glove ? toonMat(o.glove) : skinM, 0,-hR*1.35,0, hR*.36,hR*1.5,hR*.72, OW);   // 原神式：細身の手（手のひらは体の側、親指が前）
    else M(hd, gSph(), o.glove ? toonMat(o.glove) : skinM, 0,-hR*.75,0, hR*.82,hR*1.15,hR*.62, OW);
  });

  // キャラ別の服の飾り・小物
  var sp = J.spine, EL = [J.lEl, J.rEl];
  function xr(y){ return frontZ(y)/zs; }
  function chest(g, mat, x, y, push, sx, sy, sz, ol){ var w = xr(y); return M(sp, g, mat, x, y, frontZ(y)*Math.sqrt(Math.max(.15, 1-(x/w)*(x/w)))+(push || 0), sx, sy, sz, ol || 0); }
  function ring(parent, mat, r, h, y, z2, ol){ return M(parent, gCyl(1), mat, 0, y, 0, r, h, r*(z2 || 1), ol || 0); }
  var white = toonMat('#ffffff'), silver = toonMat('#c9ccd6'), gold = toonMat('#e6c25a');
  if (id === 'kunchi'){
    var blk = toonMat('#2a2a30');
    cylM(sp, nkR*1.2, nkR*1.75, .03*H, blk, 1, OW*.6, TL+.008*H);
    cylM(sp, nkR*1.8, nkR*2.2, .014*H, toonMat('#dfe3ea'), zs+.2, 0, TL-.006*H);
    var lav = toonMat('#d9cff0'), py = TL*.56, px = -.03*H;   // 羊のもこもこワッペン
    chest(gSph(), lav, px, py, .004*H, .03*H,.026*H,.012*H, OW*.5);
    [[-1,.6],[1,.6],[-1.1,-.3],[1.1,-.3],[0,-.9],[0,.95]].forEach(function(q){ chest(gSph(), lav, px+q[0]*.022*H, py+q[1]*.02*H, .006*H, .014*H,.013*H,.008*H, 0); });
    chest(gSphS(), toonMat('#8fdbe6'), px, py+.002*H, .016*H, .008*H,.008*H,.004*H, 0);
    chest(gBox(), toonMat('#f3b6cf'), .0, TL*.36, .002*H, .085*H,.014*H,.008*H, 0); chest(gBox(), toonMat('#8fdbe6'), .012*H, TL*.29, .002*H, .06*H,.011*H,.008*H, 0);
    var beads = ['#f7b6d2','#9fe0ea','#cdbdf0','#ffffff'];   // ビーズのネックレス + うさぎチャーム（オリジナル）
    for (var n = 0; n < 9; n++){ var a = (n-4)/4*1.15; M(sp, gSphS(), toonMat(beads[n % 4]), Math.sin(a)*nkR*1.75, TL+.004*H-Math.cos(a)*.012*H, Math.cos(a)*nkR*1.75, .0075*H,.0075*H,.0075*H, 0); }
    var cg = grp(sp, 0, TL-.03*H, nkR*1.75+.012*H), pkc = toonMat('#f9c3d8'); M(cg, gSph(), pkc, 0,0,0, .014*H,.012*H,.008*H, OW*.4);
    [1,-1].forEach(function(s){ var e = M(cg, gSph(), pkc, s*.008*H,.016*H,0, .0045*H,.012*H,.004*H, OW*.4); e.rotation.z = s*-.3; }); M(cg, gStar(), toonMat('#9fe0ea'), 0,0,.008*H, .005*H,.005*H,.003*H, 0);
    EL.forEach(function(el, k){ var s = k ? -1 : 1, cm = toonMat(k ? '#e4e6ee' : '#f1eefa'), r = armR*as*.9;   // 市松模様
      for (var row = 0; row < 2; row++) for (var c = 0; c < 4; c++) M(el, gTube(1, (c*2+row)*PI/4, PI/4), cm, 0, -.02*H-row*.03*H, 0, r*(1-row*.07), .03*H, r*(1-row*.07), 0);
      ring(el, toonMat(k ? '#34353d' : '#cfc6e6'), endR*1.12, .03*H, endY+.012*H, 1, OW*.6); });
  }
  else if (id === 'hihei'){
    var eyM = toonMat('#eadfe2'), stM = toonMat('#d9a3b4');
    for (var n2 = 0; n2 < 7; n2++){ var a2 = (n2-3)/3*1.2; chest(gRing(.22), eyM, Math.sin(a2)*.05*H, TL-.04*H-Math.cos(a2)*.035*H, .004*H, .008*H,.008*H,.008*H, 0); }
    cylM(sp, nkR*1.5, nkR*1.9, .012*H, toonMat('#3a3538'), zs+.2, 0, TL-.006*H);
    [J.lSh, J.rSh].forEach(function(sh){ var r = armR*upS*.97; ring(sh, stM, r, .007*H, -U*.5); ring(sh, stM, r*.99, .007*H, -U*.62); });
    EL.forEach(function(el){ ring(el, stM, endR*1.01, .008*H, endY+.02*H); });
  }
  else if (id === 'mahoro'){
    var jk = toonMat(o.jacket), bl = toonMat('#101014');
    cylM(sp, nkR*1.12, nkR*1.3, .04*H, toonMat(o.shirt), 1, OW*.6, TL+.012*H);
    ring(sp, bl, wR*1.07, .024*H, -.012*H, zsB*1.03, OW*.5);
    M(sp, gBox(), silver, 0, -.012*H, wR*1.07*zsB*1.03+.002*H, .03*H,.022*H,.008*H, OW*.4);
    var ch = chest(gRing(.05), flatMat('#c9ccd6'), 0, TL-.085*H, .004*H, .034*H,.055*H,.01*H, 0); ch.rotation.x = -.12;
    [TL*.3, TL*.18].forEach(function(y){ chest(gSphS(), silver, .012*H, y, .002*H, .007*H,.007*H,.004*H, 0); });
    EL.forEach(function(el, k){ ring(el, jk, armR*upS*.95, .034*H, .004*H, 1, OW*.7); M(el, gSphS(), silver, 0, .004*H, armR*upS*.95, .007*H,.007*H,.004*H, 0); });
    ring(J.rEl, silver, endR*1.25, .014*H, endY+.03*H, 1, OW*.4);
  }
  else if (id === 'pekochi'){
    var pk = toonMat('#f6b3c8'), ht = flatMat('#f27a9a');
    cylM(sp, nkR*1.2, nkR*2.8, .02*H, pk, zs+.15, OW*.7, TL-.002*H);
    bow(sp, toonMat('#a9dcf2'), 0, TL-.05*H, frontZ(TL-.05*H)+.012*H, .07*H, .03*H, .008*H, OW*.5, true);
    [.6,.44,.28,.12].forEach(function(k){ chest(gHeart(), ht, 0, TL*k, .003*H, .011*H,.011*H,.006*H, 0); });
    EL.forEach(function(el){ ring(el, toonMat('#e9e7f0'), endR*1.06, .02*H, endY+.01*H, 1, OW*.5); });
    var wg = grp(sp, 0, TL*.72, -(rTop*zs+.004*H)), wm = toonMat('#f4b6c8', DS), wk = H/1.54*.82;   // コウモリの羽
    [1,-1].forEach(function(s){ var w = M(wg, gBatWing(s), wm, s*.03*wk,0,0, wk,wk,1, OW*.7); w.rotation.y = s*.35; });
    props.wings = wg;
    var pg = grp(J.hip, wR*1.25+.02*H, -.035*H, .03*H), pl = toonMat('#f9c9d6');   // ぬいぐるみのチャーム
    M(pg, gBox(), gold, 0,-.012*H,0, .004*H,.03*H,.004*H, 0); M(pg, gSph(), pl, 0,-.05*H,0, .018*H,.022*H,.016*H, OW*.5); M(pg, gSph(), pl, 0,-.022*H,0, .015*H,.014*H,.014*H, OW*.5);
    [1,-1].forEach(function(s){ var e = M(pg, gCone(), pl, s*.009*H,-.008*H,0, .006*H,.012*H,.005*H, 0); e.rotation.z = s*-.3; });
    props.charm = pg;
  }
  else if (id === 'kirari'){
    var mag = toonMat('#c9457e', DS), ppk = toonMat('#f8cdd6');
    for (var n3 = 0; n3 < 8; n3++){ var a3 = n3/8*PI2; M(sp, gSph(), white, Math.sin(a3)*nkR*2.5, TL-.01*H, Math.cos(a3)*nkR*2.5*(zs+.15), .013*H,.009*H,.013*H, OW*.5); }
    chest(gStar(), gold, 0, TL-.062*H, .008*H, .016*H,.016*H,.006*H, OW*.4);
    ring(sp, toonMat('#e0789c'), wR*1.06, .022*H, .0, zsB, OW*.5);
    bow(sp, ppk, 0, .03*H, -(wR*zs+.035*H), .34*H, .15*H, .03*H, OW, true);
    // 重ねスカート：上の白い段、片側のマゼンタのチェック布、金のチェーンベルト
    var S = SK, y1 = -S.upL*.52;
    M(S.up, gCyl(Math.round(S.f(S.top)/S.f(y1)*20)/20), toonMat('#fff3f1'), 0, (S.top+y1)/2, 0, S.hemX*S.f(y1)*1.07, S.top-y1, S.hemZ*S.f(y1)*1.07, OW);
    S.band(mag, 1.2*PI, 1.86*PI, -S.upL*.08, -S.upL*.9, 1.12, OW);
    S.band(toonMat('#e6c36a', DS), 1.2*PI, 1.86*PI, -S.upL*.84, -S.upL*.9, 1.13, 0); S.band(toonMat('#e6c36a', DS), 1.2*PI, 1.86*PI, -S.upL*.44, -S.upL*.48, 1.13, 0);
    [1.42,1.64].forEach(function(th){ S.band(toonMat('#e6c36a', DS), th*PI, (th+.02)*PI, -S.upL*.08, -S.upL*.9, 1.13, 0); });
    var cb = M(S.up, gCyl(1), gold, 0, .012*H, 0, S.hemX*S.f(.012*H)*1.1, .009*H, S.hemZ*S.f(.012*H)*1.1, 0); cb.rotation.z = .1;
    [-.03,.02].forEach(function(x){ M(S.up, gStar(), gold, x*H, -.012*H+x*.2*H, S.hemZ*S.f(-.012*H)*1.09, .012*H,.012*H,.005*H, OW*.4); });
    var pg2 = grp(S.up, S.hemX*S.f(-.08*H)*.92, -.08*H, S.hemZ*S.f(-.08*H)*.5);   // 王冠の飾りのポーチ
    M(pg2, gBox(), toonMat('#d85a8c'), 0,0,0, .04*H,.045*H,.022*H, OW*.6); [-1,0,1].forEach(function(k){ M(pg2, gCone(), gold, k*.011*H, .012*H+(k ? 0 : .003*H), .012*H, .006*H,.014*H,.004*H, 0); }); M(pg2, gBox(), gold, 0,.003*H,.012*H, .034*H,.006*H,.004*H, 0);
    EL.forEach(function(el){ ring(el, white, armR*.95, .016*H, -F+.006*H, 1, OW*.5); });
    [J.lKn, J.rKn].forEach(function(kn){ ring(kn, white, knR*1.08, .014*H, -.012*H, 1, OW*.5); });
  }
  else if (id === 'shiwasu'){
    var wh = toonMat('#f8f6fa'), fur = toonMat('#f6b8cc'), fur2 = toonMat('#fbd6e0'), obi = toonMat('#f2a6bf');
    cylM(sp, nkR*1.1, nkR*1.35, .03*H, wh, 1, OW*.6, TL+.008*H);
    [1,-1].forEach(function(s){ var l = M(sp, gBox(), wh, s*rTop*.2, TL*.74, frontZ(TL*.74)+.001*H, rTop*.16, TL*.42, .014*H, 0); l.rotation.z = s*-.42; });
    [1,-1].forEach(function(s){ chest(gRing(.26), wh, s*.011*H, TL-.082*H, .008*H, .009*H,.009*H,.009*H, 0); }); chest(gSphS(), obi, 0, TL-.082*H, .01*H, .006*H,.006*H,.005*H, 0);
    ring(sp, obi, wR*1.08, .055*H, .012*H, zsB, OW*.6);
    bow(sp, wh, .028*H, .008*H, wR*1.08*zsB+.012*H, .12*H, .055*H, .012*H, OW*.6, true);
    SK.band(toonMat('#f2a6bf', DS), 1.78*PI, 1.86*PI, 0, -SK.upL, 1.02, 0);
    // 羽織：背中の布、ファーの襟、ファーの袖口
    M(sp, gTube(.92, PI-1.3, 2.6), toonMat('#f8f6fa', DS), 0, TL*.38, 0, shX*.97, TL*1.25, rTop*zs*1.45, OW);
    [1,-1].forEach(function(s){
      [[.45,TL+.012*H,-.75,.026,1],[.72,TL+.01*H,-.4,.027,1],[.88,TL+.004*H,.05,.028,1],[.9,TL-.03*H,.5,.027,1.2],[.84,TL-.075*H,.86,.025,1.7],[.78,TL*.56,1.04,.024,1.8],[.72,TL*.36,1.1,.023,1.8]].forEach(function(q, n){ M(sp, gSph(), fur, s*shX*q[0], q[1], rTop*zs*q[2], q[3]*H,q[3]*H*q[4],q[3]*H, OW*.6); if (n > 2) M(sp, gSph(), fur2, s*shX*q[0], q[1], rTop*zs*q[2]+.012*H, q[3]*H*.6,q[3]*H*.35,q[3]*H*.6, 0); }); });
    M(sp, gSph(), fur2, 0, TL+.008*H, -rTop*zs*.95, .032*H,.028*H,.03*H, OW);
    EL.forEach(function(el, k){ M(el, gSph(), fur, 0, endY+.012*H, 0, endR*1.22,.03*H,endR*1.22, OW); M(el, gSph(), fur2, 0, endY+.012*H, 0, endR*1.25,.012*H,endR*1.25, 0); });
    var tg = grp(J.hip, wR*1.2+.012*H, -.01*H, .035*H);   // 房飾り
    [0,1].forEach(function(n){ var r = M(tg, gTorusT(true, 1, .16), silver, 0,-.03*H-n*.034*H,0, .014*H,.014*H,.014*H, 0); r.rotation.y = n*PI/2; });
    M(tg, gOct(), toonMat('#f2a6bf'), 0,-.125*H,0, .012*H,.04*H,.012*H, OW*.5); props.tassel = tg;
  }
  else if (id === 'seki'){
    var gry = toonMat('#c8c8d2'), gry2 = toonMat('#e6e6ec'), dkb = toonMat('#4a4a54');
    cylM(sp, nkR*1.15, nkR*1.3, .038*H, topM, 1, OW*.6, TL+.012*H);
    cylM(sp, nkR*1.35, shX*.92, .034*H, gry, (rTop*zs*1.12)/(shX*.92), OW*.7, TL-.022*H);
    for (var n6 = 0; n6 < 10; n6++){ var a6 = (n6+.5)/10*PI2; M(sp, gSphS(), gry2, Math.sin(a6)*shX*.66, TL-.016*H, Math.cos(a6)*rTop*zs*.8, .009*H,.006*H,.009*H, 0); }
    [1,-1].forEach(function(s){ bow(sp, dkb, s*shX*.42, TL-.05*H, rTop*zs*1.04+.006*H, .04*H, .022*H, .007*H, 0, true); });
    [TL*.42, TL*.22].forEach(function(y){ chest(gSphS(), toonMat('#b9b9c6'), .014*H, y, .002*H, .008*H,.008*H,.005*H, 0); });
    strip(shade(topCol, .9), .004*H, 0, TL*.6, .001*H);
  }
  else if (id === 'naa'){
    var pkn = toonMat('#f2b3c8'), cuff = toonMat(shade(o.cardigan, .92));
    cylM(sp, nkR*1.2, nkR*2.9, .02*H, white, zs+.15, OW*.7, TL-.002*H);
    for (var n4 = 0; n4 < 8; n4++){ var a4 = n4/8*PI2; M(sp, gSph(), white, Math.sin(a4)*nkR*2.9, TL-.012*H, Math.cos(a4)*nkR*2.9*(zs+.15), .012*H,.008*H,.012*H, OW*.4); }
    [.14,.3,.46].forEach(function(k){ [.7,-.7].forEach(function(r){ chest(gBox(), white, 0, TL*k, .004*H, .04*H,.0045*H,.006*H, 0).rotation.z = r; }); });
    var bz2 = frontZ(TL-.09*H)+.016*H;
    bow(sp, pkn, 0, TL-.085*H, bz2, .14*H, .06*H, .012*H, OW*.6, true);
    M(sp, gSph(), toonMat('#5a5964'), 0, TL-.085*H, bz2+.01*H, .014*H,.014*H,.008*H, OW*.4);
    [.78,-.78].forEach(function(r){ M(sp, gBox(), white, 0, TL-.085*H, bz2+.018*H, .016*H,.004*H,.003*H, 0).rotation.z = r; });
    EL.forEach(function(el){ ring(el, cuff, endR*1.05, .03*H, endY+.015*H, 1, OW*.6); });
  }
  else if (id === 'tanakappa'){
    var lav2 = toonMat('#cdbff0'), lavD = toonMat('#e3dbfa', DS), dkk = toonMat('#4a4446');
    cylM(sp, nkR*1.5, nkR*1.95, .012*H, toonMat('#e9e7f2'), zs+.2, 0, TL-.006*H);
    cylM(sp, xr(TL*.34)*1.03, wR*1.04, TL*.35, lav2, zs, OW*.5, TL*.165);
    ring(sp, dkk, wR*1.1, .02*H, -.012*H, zsB, OW*.5);
    var bk = M(sp, gRing(.22), silver, 0, -.012*H, wR*1.1*zsB+.004*H, .015*H,.012*H,.012*H, 0); M(sp, gBox(), silver, .012*H, -.022*H, wR*1.1*zsB+.004*H, .012*H,.005*H,.005*H, 0).rotation.z = -.7;
    var S2 = SK;
    S2.band(lavD, 1.12*PI, 1.9*PI, -S2.upL*.5, -S2.upL*1.32, .97, OW);   // 内側のラベンダーの布（片側だけ長い）
    S2.band(toonMat('#cdbff0', DS), 1.7*PI, 1.9*PI, -S2.upL*.22, -S2.upL*.62, 1.015, 0);   // ダメージ加工
    [.3,.42,.54].forEach(function(k){ S2.band(toonMat('#ffffff', DS), 1.7*PI, 1.9*PI, -S2.upL*k, -S2.upL*(k+.035), 1.025, 0); });
    // 背中の大鎌：コウモリの羽のような赤い刃
    var k2 = H/1.63*.82, sg = grp(sp, .02*k2, TL*.52, -.25*k2), ang = .72; sg.rotation.z = ang;
    var stf = toonMat('#3a3a44');
    M(sg, gCyl(1), stf, 0,.02*k2,0, .014*k2,1.16*k2,.014*k2, OW*.7);
    var sc = M(sg, gCone(), stf, 0,-.6*k2,0, .02*k2,.09*k2,.02*k2, OW*.6); sc.rotation.z = PI;
    [-.38,-.2].forEach(function(y){ M(sg, gSph(), stf, 0,y*k2,0, .024*k2,.03*k2,.024*k2, OW*.5); });
    var bl2 = grp(sg, 0, .6*k2, 0); bl2.rotation.z = -ang;
    M(bl2, gExt('blade', [[-.02,.07],[.24,.19],[.5,.2],[.8,.1],[.52,.11],[.26,.08],[0,-.05]], .018), toonMat('#5c5f68', DS), 0,0,0, k2,k2,1, OW*.7);
    M(bl2, gExt('scy', [[.02,.06],[-.1,.22],[-.3,.25],[-.2,.1],[-.43,.04],[-.26,-.03],[-.37,-.2],[-.18,-.11],[-.08,-.27],[.02,-.1]], .022), toonMat('#a3183c', DS), 0,0,.004, k2,k2,1, OW*.7);
    props.scythe = sg;
  }

  // props
  var k = H/1.7;
  var ph = grp(J.rHand, 0, -hR*.8, 0), phm = grp(ph, 0, .035*k, 0);
  M(phm, gBox(), toonMat('#2a2d3a'), 0,0,0, .072*k,.15*k,.014*k, OW*.7); M(phm, gBox(), flatMat('#8fd0ff'), 0,0,.008*k, .058*k,.125*k,.003*k, 0);
  props.phone = ph;
  var tb = grp(J.lHand, 0, -hR*.8, 0), tbm = grp(tb, .07*k, .07*k, .012*k);
  M(tbm, gBox(), toonMat('#3a3f52'), 0,0,0, .19*k,.26*k,.014*k, OW*.8); M(tbm, gBox(), flatMat('#bfe6ff'), 0,0,.008*k, .165*k,.23*k,.003*k, 0);
  props.tablet = tb;
  var fl = grp(J.spine, 0, TL*.5, frontZ(TL*.5)+.03*H); fl.rotation.x = -.1;
  M(fl, gBox(), toonMat('#3d7edb'), 0,0,0, .24*k,.31*k,.04*k, OW); M(fl, gBox(), toonMat('#ffffff'), 0,.05*k,.021*k, .13*k,.07*k,.004*k, 0); M(fl, gBox(), toonMat('#f6f1e2'), 0,.004*k,-.002*k, .225*k,.315*k,.028*k, 0);
  props.file = fl;
  if (def.sparkles){ var spk = grp(root), ym = flatMat('#ffe37a'), wm2 = flatMat('#ffffff'); u.spk = [];
    for (var n5 = 0; n5 < 7; n5++){ var sg2 = grp(spk); M(sg2, gOct(), n5 % 2 ? wm2 : ym, 0,0,0, .35,1,.35, 0); M(sg2, gOct(), n5 % 2 ? wm2 : ym, 0,0,0, 1,.35,.35, 0); u.spk.push(sg2); }
    props.sparkles = spk; }

  u.handX = shX + Math.sin(.42)*(U+F+hR);
  root.userData = { id:id, def:def, J:J, H:H, legL:L, props:props, heads:heads, handX:u.handX, eyeY:L+spY+TL+neckLen+hr*.9, rig:u };
  pose(root, def.defaultPose || 'idle', 0);
  return root;
}

/* ---------- pose helpers ---------- */
var DOWN = new T.Vector3(0,-1,0), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), v4 = new T.Vector3(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), e1 = new T.Euler();
// s: +1 = left arm, -1 = right arm. shz > 0 は外へ開く、elz > 0 は内へ曲げる
function arm(u, s, shx, shz, elx, elz){ var J = u.J; (s > 0 ? J.lSh : J.rSh).rotation.set(shx, 0, s*shz); (s > 0 ? J.lEl : J.rEl).rotation.set(elx, 0, -s*(elz || 0)); }
// 2 関節 IK：手首を spine 座標の (tx,ty,tz) へ。ひじは (px,py,pz) の方へ張る
function reach(u, s, tx, ty, tz, px, py, pz){
  var J = u.J, sh = s > 0 ? J.lSh : J.rSh, el = s > 0 ? J.lEl : J.rEl, U = u.U, F = u.F;
  v1.set(tx,ty,tz).sub(sh.position); var len = v1.length() || 1e-4, d = Math.max(Math.abs(U-F)+.01, Math.min(U+F-.002, len));
  v1.multiplyScalar(1/len);
  var a = (U*U-F*F+d*d)/(2*d), h = Math.sqrt(Math.max(0, U*U-a*a));
  v2.set(px,py,pz); v2.addScaledVector(v1, -v2.dot(v1)); if (v2.lengthSq() < 1e-6) v2.set(s,0,0); v2.normalize();
  v3.copy(v1).multiplyScalar(a).addScaledVector(v2, h);             // elbow (relative)
  v4.copy(v1).multiplyScalar(d).sub(v3).normalize();                 // forearm dir
  v3.normalize(); q1.setFromUnitVectors(DOWN, v3); sh.quaternion.copy(q1);
  q2.copy(q1).conjugate(); v4.applyQuaternion(q2); el.quaternion.setFromUnitVectors(DOWN, v4);
}
// 頭の座標（頭の半径 = 1）の点を spine 座標へ
function headPt(u, x, y, z){ var J = u.J; J.head.updateMatrix(); J.neck.updateMatrix(); return v1.set(x*u.hr, u.hc+y*u.hr, z*u.hr).applyMatrix4(J.head.matrix).applyMatrix4(J.neck.matrix).clone(); }
function reachHead(u, s, x, y, z, px, py, pz){ var p = headPt(u, x, y, z); reach(u, s, p.x, p.y, p.z, px, py, pz); }
// 手に持った物の向きを spine 座標で決める（手の骨の回転も込み）
function orient(holder, u, s, x, y, z){ var J = u.J; q1.copy((s > 0 ? J.lSh : J.rSh).quaternion).multiply((s > 0 ? J.lEl : J.rEl).quaternion).multiply((s > 0 ? J.lHand : J.rHand).quaternion).conjugate(); q2.setFromEuler(e1.set(x,y,z)); holder.quaternion.copy(q1).multiply(q2); }
/* ---- 手の向きと、頭への当て方（原神式の手：指先 = 手の骨の -Y、手のひら = -s·X、親指 = +Z。腕を下ろすと手のひらが体の側） ---- */
var HB = { m:new T.Matrix4(), q:new T.Quaternion(), x:new T.Vector3(), y:new T.Vector3(), z:new T.Vector3(), f:new T.Vector3(), a:new T.Vector3(), b:new T.Vector3(), c:new T.Vector3(), qh:new T.Quaternion() };
// 手の向き：指先を (fx,fy,fz)、手のひらの面を (nx,ny,nz) へ向ける（spine 座標。手のひらは指先に直交する成分だけ使う）
function handAim(u, s, fx, fy, fz, nx, ny, nz){
  var J = u.J, sh = s > 0 ? J.lSh : J.rSh, el = s > 0 ? J.lEl : J.rEl, hd = s > 0 ? J.lHand : J.rHand;
  var f = HB.y.set(fx,fy,fz).normalize(), n = HB.x.set(nx,ny,nz); n.addScaledVector(f, -n.dot(f)); if (n.lengthSq() < 1e-8) return; n.normalize();
  // 人の可動域に収める。手をまっすぐにしたときの手のひらの向き n0 を出し、①前腕のひねり（中立＝手のひらが体の側）を ±LIM.twist、②手首の掌屈・背屈を ±LIM.flex、橈屈・尺屈を ±LIM.dev に切る
  q1.copy(sh.quaternion).multiply(el.quaternion); var ff = HB.f.set(0,-1,0).applyQuaternion(q1), up = HB.a.set(0,-1,0).applyQuaternion(sh.quaternion);
  HB.q.setFromUnitVectors(f, ff); var n0 = HB.b.copy(n).applyQuaternion(HB.q); n0.addScaledVector(ff, -n0.dot(ff)).normalize();
  var hg = HB.c.crossVectors(up, ff);   // ひじの蝶番の軸。中立の手のひらは s·hg の向き
  if (hg.lengthSq() > .03){ hg.normalize().multiplyScalar(s); var tw = Math.atan2(HB.z.crossVectors(hg, n0).dot(ff), hg.dot(n0));
    if (Math.abs(tw) > LIM.twist){ var t2 = tw > 0 ? LIM.twist : -LIM.twist; HB.z.crossVectors(ff, hg); n0.copy(hg).multiplyScalar(Math.cos(t2)).addScaledVector(HB.z, Math.sin(t2)).normalize(); } }
  var L0 = HB.z.crossVectors(ff, n0), sf = Math.max(-1, Math.min(1, f.dot(n0))), sd = Math.max(-1, Math.min(1, f.dot(L0)));
  var kc = u.cuffExt > .5*u.hR ? LIM.cuff : 1, lf = LIM.flex*kc, ld = LIM.dev*kc;   // 萌え袖（袖口が手首より先まである）：手は袖の筒の中。手首を折ると手が袖の壁を突き抜けるので、曲げをごく小さくする
  var fx = Math.max(-lf, Math.min(lf, Math.asin(sf))), dv = Math.max(-ld, Math.min(ld, Math.asin(sd))); if (f.dot(ff) < 0 && Math.abs(Math.asin(sf)) >= Math.abs(Math.asin(sd))) fx = sf > 0 ? lf : -lf;
  sf = Math.sin(fx)*Math.cos(dv); sd = Math.sin(dv); f.copy(ff).multiplyScalar(Math.sqrt(Math.max(0, 1-sf*sf-sd*sd))).addScaledVector(n0, sf).addScaledVector(L0, sd).normalize();
  HB.q.setFromUnitVectors(ff, f); n.copy(n0).applyQuaternion(HB.q); n.addScaledVector(f, -n.dot(f)).normalize();
  n.multiplyScalar(-s); f.multiplyScalar(-1); HB.z.crossVectors(n, f);
  HB.m.makeBasis(n, f, HB.z); HB.q.setFromRotationMatrix(HB.m);
  q1.copy(sh.quaternion).multiply(el.quaternion).conjugate(); hd.quaternion.copy(q1).multiply(HB.q);
}
var LIM = { flex:1.2, dev:.42, twist:1.48, elbow:2.62, cuff:.22 };   // cuff：萌え袖のときの手首の曲げの倍率   // 【手首の掌屈・背屈】±69°、【橈屈・尺屈】±24°、【前腕のひねり】±85°、【ひじの曲げ】150°（rad）
// 関節の点検（確認用）：いまのポーズで、ひじの曲げ・手首の曲げ（掌屈/背屈・橈屈/尺屈）・前腕のひねりを度で返し、可動域を外れたものを bad に入れる
function jointCheck(g){
  var u = g && g.userData && g.userData.rig, out = { bad:[] }; if (!u) return out; var J = u.J, D = 180/PI;
  [1,-1].forEach(function(s){ var sh = s > 0 ? J.lSh : J.rSh, el = s > 0 ? J.lEl : J.rEl, hd = s > 0 ? J.lHand : J.rHand, nm = s > 0 ? 'L' : 'R';
    var up = new T.Vector3(0,-1,0).applyQuaternion(sh.quaternion), qa = sh.quaternion.clone().multiply(el.quaternion), ff = new T.Vector3(0,-1,0).applyQuaternion(qa), qh = qa.clone().multiply(hd.quaternion);
    var f = new T.Vector3(0,-1,0).applyQuaternion(qh), n = new T.Vector3(-s,0,0).applyQuaternion(qh);
    var elbow = Math.acos(Math.max(-1, Math.min(1, up.dot(ff))))*D, bend = Math.acos(Math.max(-1, Math.min(1, f.dot(ff))))*D;
    var n0 = n.clone().applyQuaternion(new T.Quaternion().setFromUnitVectors(f, ff)); n0.addScaledVector(ff, -n0.dot(ff)).normalize();
    var L0 = new T.Vector3().crossVectors(ff, n0), flex = Math.asin(Math.max(-1, Math.min(1, f.dot(n0))))*D, dev = Math.asin(Math.max(-1, Math.min(1, f.dot(L0))))*D, hg = new T.Vector3().crossVectors(up, ff), tw = null;
    if (hg.lengthSq() > .03){ hg.normalize().multiplyScalar(s); tw = Math.atan2(new T.Vector3().crossVectors(hg, n0).dot(ff), hg.dot(n0))*D; }
    var back = up.z < -.7 && up.y > .15;   // 上腕が後ろ上へ（肩が後ろへねじれる）
    out[nm] = { elbow:Math.round(elbow), bend:Math.round(bend), flex:Math.round(flex), dev:Math.round(dev), twist:tw == null ? null : Math.round(tw) };
    if (elbow > 152) out.bad.push(nm + ' ひじ ' + Math.round(elbow) + '°'); if (Math.abs(flex) > 72 || bend > 76) out.bad.push(nm + ' 手首の曲げ ' + Math.round(flex) + '°'); if (Math.abs(dev) > 27) out.bad.push(nm + ' 手首の横曲げ ' + Math.round(dev) + '°');
    if (tw != null && Math.abs(tw) > 88) out.bad.push(nm + ' 前腕のひねり ' + Math.round(tw) + '°'); if (back) out.bad.push(nm + ' 肩が後ろ上'); });
  return out;
}
// 手のひらだけ向ける（指先は前腕の向きのまま、手首をひねる）。bend：指先を手のひらの向きへ倒す量（0〜1）
function palmTo(u, s, nx, ny, nz, bend){ var J = u.J; q1.copy((s > 0 ? J.lSh : J.rSh).quaternion).multiply((s > 0 ? J.lEl : J.rEl).quaternion); var f = HB.f.set(0,-1,0).applyQuaternion(q1);
  if (bend){ HB.a.set(nx,ny,nz).normalize(); f.addScaledVector(HB.a, bend).normalize(); }
  handAim(u, s, f.x, f.y, f.z, nx, ny, nz); }
// 頭の表面までの距離（頭の半径 = 1、向きは頭の座標）。GLB 版は実際の形の表（chars-glb.js の headTable）、図形版は楕円体。all：髪・帽子・耳当ての外側
function headR(u, x, y, z, all){ var l = Math.sqrt(x*x+y*y+z*z) || 1; x /= l; y /= l; z /= l; return u.headR ? u.headR(x, y, z, all) : 1/Math.sqrt(x*x/(.94*.94)+y*y+z*z/(.96*.96)); }
// spine 座標の点が、頭の表面からどれだけ中に入っているか（m。外なら負）
function headDepth(u, p, C, all){ var J = u.J; HB.qh.copy(J.neck.quaternion).multiply(J.head.quaternion).conjugate(); var d = HB.c.copy(p).sub(C), l = d.length() || 1e-6; d.applyQuaternion(HB.qh); return headR(u, d.x, d.y, d.z, all)*u.hr-l; }
// 手のひらを頭（顔）の表面に当てて止める。頭の大きさ・丸さ・髪・帽子がキャラごとに違っても刺さらない。
//   (dx,dy,dz)：当てる場所（頭の中心からの向き、頭の座標）。(fx,fy,fz)：指先の向き（頭の座標。表面に沿う成分を使う）。(px,py,pz)：ひじを張る向き（spine 座標）
//   opt.gap：表面とのすき間（m。物をはさむときはその厚み）、opt.all：髪や帽子の外側で止める、opt.at：手のどこを当てるか（手首からの距離、hR 単位。既定 .95 = 手のひらの中心）
function touchHead(u, s, dx, dy, dz, fx, fy, fz, px, py, pz, opt){
  opt = opt || {}; var hR = u.hR, all = !!opt.all, at = (opt.at != null ? opt.at : .95)*hR, th = .36*hR+(opt.gap || 0), tipL = 2.7*hR;
  var cuffR = (u.cuffR || .4*hR)+(opt.gap || 0)*.5, cuffE = Math.min(u.cuffExt || 0, 2*hR); at = Math.max(at, cuffE+.75*hR);   // 萌え袖：袖から出ている指で当てる
  var C = headPt(u, 0,0,0), l = Math.sqrt(dx*dx+dy*dy+dz*dz) || 1, r = headR(u, dx, dy, dz, all);
  var P = headPt(u, dx/l*r, dy/l*r, dz/l*r), n = P.clone().sub(C).normalize();
  var f = headPt(u, fx, fy, fz).sub(C); f.addScaledVector(n, -f.dot(n)).normalize();
  var W = new T.Vector3(), X = HB.a, i, dep;
  for (i = 0; i < 7; i++){   // 指先・指の中ほど・手首が頭に入らないよう、手を表面から起こす
    W.copy(P).addScaledVector(n, th).addScaledVector(f, -at);
    X.copy(W).addScaledVector(f, tipL); dep = headDepth(u, X, C, all)+.3*hR;
    if (dep > 0){ f.addScaledVector(n, dep/(tipL-at)).normalize(); continue; }
    X.copy(W).addScaledVector(f, (tipL+at)/2); dep = headDepth(u, X, C, all)+.32*hR;
    if (dep > 0){ f.addScaledVector(n, dep/((tipL-at)/2)).normalize(); continue; }
    X.copy(W).addScaledVector(f, cuffE); dep = headDepth(u, X, C, all)+cuffR;   // 袖口が顔に入らないよう、手首の側を離す
    if (dep > 0 && at-cuffE > .2*hR){ f.addScaledVector(n, -Math.min(dep/(at-cuffE), 1.2)).normalize(); continue; }
    break;
  }
  var sh0 = (s > 0 ? u.J.lSh : u.J.rSh).position, dmin = Math.sqrt(u.U*u.U+u.F*u.F-2*u.U*u.F*Math.cos(PI-LIM.elbow))+.004;   // ひじを 150° より深く畳まない：手首が肩に近すぎるなら、当てる所を指先の側へ寄せる（手のひら → 指で当てる）
  for (i = 0; i < 8 && W.distanceTo(sh0) < dmin && at < 2.5*hR; i++){ at += .22*hR; W.copy(P).addScaledVector(n, th).addScaledVector(f, -at); }
  var lift = 0; for (i = 0; i < 10 && W.distanceTo(sh0) < dmin; i++){ lift += .2*hR; W.copy(P).addScaledVector(n, th+lift).addScaledVector(f, -at); }   // それでも近いなら、手を表面から少し浮かせる
  th += lift;
  for (i = 0; i < 3; i++){   // 手首の可動域：前腕の向きを出してから手を向け、切られたぶん手首の位置を取り直す
    reach(u, s, W.x, W.y, W.z, px, py, pz); handAim(u, s, f.x, f.y, f.z, -n.x, -n.y, -n.z);
    q1.copy((s > 0 ? u.J.lSh : u.J.rSh).quaternion).multiply((s > 0 ? u.J.lEl : u.J.rEl).quaternion).multiply((s > 0 ? u.J.lHand : u.J.rHand).quaternion); X.set(0,-1,0).applyQuaternion(q1);
    if (X.dot(f) > .995) break; f.copy(X); W.copy(P).addScaledVector(n, th).addScaledVector(f, -at);
    X.copy(W).addScaledVector(f, tipL); dep = headDepth(u, X, C, all)+.3*hR; if (dep > 0) W.addScaledVector(n, dep);
    X.copy(W).addScaledVector(f, cuffE); dep = headDepth(u, X, C, all)+cuffR; if (dep > 0) W.addScaledVector(n, dep); }
  return W;
}
function onHip(u, s, up){ reach(u, s, s*(u.wR*1.22+.016*u.H+.36*u.hR), (up || .07)*u.H, .004*u.H, s, -.15, -.75); handAim(u, s, -s*.1,-.72,.68, -s,0,0); }   // 腰に手：手のひらを腰に、指先は前下へ
function relax(u, s, t){ arm(u, s, Math.sin(t*1.9+u.seed)*.015, u.armOut, -.14, 0); }
function legs(u, lh, lk, rh, rk){ var J = u.J; J.lHip.rotation.x = lh; J.lKn.rotation.x = lk; J.rHip.rotation.x = rh; J.rKn.rotation.x = rk; }
function ease(x){ x = Math.max(0, Math.min(1, x)); return x*x*(3-2*x); }

/* ---------- idle stances ---------- */
var STANCE = {
  plain: function(u, t){},
  slouch: function(u, t){ var J = u.J; J.spine.rotation.x = .05; J.neck.rotation.x = .05; J.head.rotation.z = .1+Math.sin(t*.9)*.02; J.hip.rotation.z = -.02; J.lHip.rotation.z = .05; J.rHip.rotation.z = -.05; J.rKn.rotation.x = .1; J.rHip.rotation.x = -.05; },
  arms: function(u, t){ var J = u.J, H = u.H, y = u.TL*.56, z = u.frontZ(y);
    // 腕組み：手首は反対の腕の内側へ（肩幅に合わせる）。左手は右の二の腕をつかみ、右手は左腕の下にしまう
    reach(u, 1, -u.shX*.62, y+.014*H, z+.034*H, 1,-1,.35); handAim(u, 1, -1,.45,-.35, .1,-.2,-1);
    reach(u, -1, u.shX*.5, y-.016*H, z+.05*H, -1,-1,.35); handAim(u, -1, 1,.2,-.5, 0,.3,-1);
    J.lHip.rotation.z = .075; J.rHip.rotation.z = -.075; J.neck.rotation.x = -.04; },
  guard: function(u, t){ STANCE.arms(u, t); u.J.head.rotation.y = Math.sin(t*.7+u.seed)*.35; },
  gent: function(u, t){ var H = u.H, y = u.TL*.62;
    reach(u, 1, -.01*H, .05*H, -(u.wR*u.zs+.03*H), 1,-.3,-.6); handAim(u, 1, -1,-.2,0, 0,0,1);
    reach(u, -1, -.045*H, y, u.frontZ(y)+.012*H+.4*u.hR, -1,-.8,.1); handAim(u, -1, 1,.35,0, 0,0,-1);   // 右手を胸に（手のひらを胸へ）、左手は腰の後ろ
    u.J.head.rotation.z = Math.sin(t*.8)*.03; },
  casual: function(u, t){ var J = u.J; onHip(u, 1); J.hip.rotation.z = .035; J.spine.rotation.z = -.07; J.rHip.rotation.z = -.07; J.head.rotation.z = .09;
    J.rKn.rotation.x = .12; J.rHip.rotation.x = -.06; J.spine.rotation.x += Math.sin(t*2.6)*.015; J.head.rotation.y = Math.sin(t*1.1)*.12; },
  cool: function(u, t){ var J = u.J, H = u.H; reach(u, -1, -(u.wR+.006*H+.3*u.hR), -.025*H, .035*H, -1,0,-.7); handAim(u, -1, .15,-.8,.55, 1,0,-.2);
    J.rKn.rotation.x = .2; J.rHip.rotation.x = -.13; J.hip.rotation.z = -.03; J.spine.rotation.z = .05; J.head.rotation.z = -.07; J.head.rotation.y = .16; J.neck.rotation.x = -.03; },
  timid: function(u, t){ var J = u.J, H = u.H, z = u.frontZ(0)+.02*H+.4*u.hR;   // 体の前で手を重ねる（左手が下、右手を上に重ねる。手のひらは体へ）
    reach(u, 1, .03*H, -.02*H, z, 1,-.3,.1); handAim(u, 1, -.75,-.66,0, 0,0,-1); reach(u, -1, -.03*H, -.012*H, z+.75*u.hR, -1,-.3,.1); handAim(u, -1, .75,-.66,0, 0,0,-1);
    J.neck.rotation.x = .14; J.head.rotation.z = Math.sin(t*1.2)*.04; J.spine.rotation.z = Math.sin(t*1.2)*.02; J.lHip.rotation.z = -.02; J.rHip.rotation.z = .02; },
  elegant: function(u, t){ var J = u.J, H = u.H, y = u.TL*.1, z = u.frontZ(y)+.02*H+.4*u.hR;   // おへその前で手を重ねる
    reach(u, 1, .032*H, y, z, 1,-.4,.1); handAim(u, 1, -.8,-.6,0, 0,0,-1); reach(u, -1, -.032*H, y+.01*H, z+.75*u.hR, -1,-.4,.1); handAim(u, -1, .8,-.6,0, 0,0,-1);
    J.head.rotation.z = -.06; J.neck.rotation.x = -.02; J.rHip.rotation.x = -.05; },
  confident: function(u, t){ var J = u.J; onHip(u, 1); J.hip.rotation.z = .045; J.spine.rotation.z = -.08; J.rHip.rotation.z = -.11; J.lHip.rotation.z = -.02; J.neck.rotation.x = -.07; J.head.rotation.y = -.1; },
  cute: function(u, t){ var J = u.J, H = u.H, y = u.TL*.62, z = u.frontZ(y)+.06*H, sw = Math.sin(t*2.1);
    // 胸の前で手を合わせる（手のひらどうし、指先は上）
    reach(u, 1, .4*u.hR, y-.02*H, z, 1,-.8,.2); handAim(u, 1, -.12,1,.3, -1,0,0); reach(u, -1, -.4*u.hR, y-.02*H, z, -1,-.8,.2); handAim(u, -1, .12,1,.3, 1,0,0);
    J.rKn.rotation.x = 1.05+sw*.12; J.rHip.rotation.x = .12; J.spine.rotation.z = sw*.05; J.head.rotation.z = -sw*.09-.05; },
  hearty: function(u, t){ var J = u.J; onHip(u, 1, .08); onHip(u, -1, .08); J.lHip.rotation.z = .1; J.rHip.rotation.z = -.1; J.spine.rotation.x = -.05; J.neck.rotation.x = -.04; },
  quirky: function(u, t){ var J = u.J, H = u.H, y = u.TL*.4; J.head.rotation.z = .26+Math.sin(t*1.3)*.04; J.spine.rotation.z = .04;
    touchHead(u, -1, -.3,-.8,.5, .3,.9,.25, -.25,-1,.45, {at:2.0});   // あごに手：ひじは下・前、前腕が下から上がり、手は前腕の延長のまま、指をあごの横に添える（手首を折らない）
    reach(u, 1, -.045*H, y, u.frontZ(y)+.012*H+.4*u.hR, 1,-.7,.1); handAim(u, 1, -1,.1,0, 0,0,-1); J.lHip.rotation.z = .05; J.rHip.rotation.z = -.05; },
  boss: function(u, t){ var J = u.J, H = u.H, z = -(u.wR*u.zs+.025*H); reach(u, 1, -.012*H, .04*H, z, 1,-.3,-.5); handAim(u, 1, -1,-.2,0, 0,0,1); reach(u, -1, .012*H, .05*H, z-.7*u.hR, -1,-.3,-.5); handAim(u, -1, 1,-.2,0, 0,0,1);
    J.spine.rotation.x = -.07; J.lHip.rotation.z = .08; J.rHip.rotation.z = -.08; J.head.rotation.y = Math.sin(t*.6+u.seed)*.3; }
};

/* ---------- poses ---------- */
var P = {
  idle: function(u, t){ var J = u.J, b = Math.sin(t*1.9+u.seed);
    J.spine.rotation.x = b*.012; J.lSh.position.y = J.rSh.position.y = u.shY+b*.004*u.H;
    (STANCE[u.def.stance] || STANCE.plain)(u, t); },
  walk: function(u, t){ var J = u.J, p = t*7, st = u.def.stride || 1, s = Math.sin(p), c = Math.cos(p), A = .55*st;
    legs(u, -s*A, Math.max(0, c)*.95*st+.05, s*A, Math.max(0, -c)*.95*st+.05);
    arm(u, 1, s*.5*st, u.armOut, -.25-Math.max(0, -s)*.35, 0); arm(u, -1, -s*.5*st, u.armOut, -.25-Math.max(0, s)*.35, 0);
    J.spine.rotation.x = .06; J.spine.rotation.y = s*.09; J.head.rotation.y = -s*.07; J.spine.rotation.z = c*.015; },
  sneak: function(u, t){ var J = u.J, p = t*4.2, s = Math.sin(p), c = Math.cos(p);
    legs(u, -.85-s*.32, 1.3+Math.max(0, c)*.45, -.85+s*.32, 1.3+Math.max(0, -c)*.45);
    J.spine.rotation.x = .5; J.neck.rotation.x = -.3; J.head.rotation.x = -.1; J.head.rotation.y = Math.sin(t*1.7)*.6;
    arm(u, 1, -.4+s*.12, .18, -2.0, .1); arm(u, -1, -.4-s*.12, .18, -2.0, .1); palmTo(u, 1, 0,-.3,1); palmTo(u, -1, 0,-.3,1); u.fx.eyes = 1.15; },
  type: function(u, t){ var J = u.J; legs(u, -PI/2, 1.5, -PI/2, 1.5); J.lHip.rotation.z = .05; J.rHip.rotation.z = -.05;
    J.spine.rotation.x = .1; J.neck.rotation.x = .16; J.head.rotation.x = .05+Math.sin(t*1.1+u.seed)*.02;
    arm(u, 1, -.5, .1, -1.05+Math.sin(t*17+u.seed)*.07, .12); arm(u, -1, -.5, .1, -1.05+Math.cos(t*15+u.seed)*.07, .12); palmTo(u, 1, 0,-1,0); palmTo(u, -1, 0,-1,0); },   // 手のひらを下へ（キーボード）
  phone: function(u, t){ var J = u.J; J.head.rotation.z = .13; J.head.rotation.y = -.12; J.head.rotation.x = Math.sin(t*2.3)*.04; J.spine.rotation.z = .03; J.hip.rotation.z = -.02;
    // 電話：耳の横（髪・帽子の外側）に電話をはさんで、手のひらを当てる。頭の大きさや帽子が違っても頭に入らない
    var kp = u.H/1.7, ph = u.props.phone, pc = Math.max(1.2*u.hR, (u.cuffExt || 0)+.045*kp);   // 萌え袖は、袖から出た指先で持つ（電話が袖に隠れない）
    touchHead(u, -1, -1,-.42,.3, -.1,.5,-.85, -.45,-1,.6, {all:true, gap:.02*kp, at:pc/u.hR}); onHip(u, 1);   // 手は前から：指先は後ろ上へ、手首はあごの横、ひじは前下（指先を真上にすると手首が肩に寄り、ひじを畳みすぎる）
    ph.visible = true; ph.position.set(.36*u.hR+.011*kp, -pc-.035*kp, .05*u.hR); ph.rotation.set(0, PI/2, 0);
    u.fx.mouth = 1+Math.max(0, Math.sin(t*9))*1.1; },
  shy: function(u, t){ var J = u.J, sw = Math.sin(t*2.6);
    J.neck.rotation.x = .2; J.head.rotation.x = .12; J.head.rotation.z = sw*.07; J.body.rotation.y = sw*.2; J.spine.rotation.x = .05;
    legs(u, -.06, .14, -.06, .14); J.lHip.rotation.z = -.03; J.rHip.rotation.z = .03;
    touchHead(u, 1, .6,-.4,.7, .1,1,-.05, .5,-1,.4); touchHead(u, -1, -.6,-.4,.7, -.1,1,-.05, -.5,-1,.4);   // 顔をおおう：両手のひらを頬の表面に当てて止める
    u.fx.eyes = .2; u.fx.blush = true; },
  laugh: function(u, t){ var J = u.J, k = Math.abs(Math.sin(t*9)), H = u.H, y = u.TL*.3;
    J.spine.rotation.x = -.26-.06*k; J.neck.rotation.x = -.24; J.head.rotation.x = -.1-.04*k; J.head.rotation.z = .05;
    legs(u, -.1-.04*k, .2+.1*k, -.1-.04*k, .2+.1*k); J.lHip.rotation.z = .07; J.rHip.rotation.z = -.07; J.body.position.z = .035*H;
    reach(u, 1, -.03*H, y, u.frontZ(y)+.012*H+.4*u.hR, 1,-.4,.3); handAim(u, 1, -1,.1,0, 0,0,-1); arm(u, -1, -.35, .4+.1*k, -1.9-.15*k, .15); palmTo(u, -1, 1,0,.3);
    u.fx.eyes = .2; u.fx.mouth = 2+.7*k; u.fx.mouthW = 1.25; },
  surprise: function(u, t){ var J = u.J, ph = ((t % 2)+2) % 2, j = ph < .45 ? Math.sin(ph/.45*PI) : 0, k = ease(ph/.12)*(1-.35*ease((ph-1.5)/.5)), ld = ph >= .45 && ph < .75 ? Math.sin((ph-.45)/.3*PI) : 0;
    u.jump = j*.075*u.H; legs(u, -.12*ld-.1*j, .26*ld+.25*j, -.12*ld-.1*j, .26*ld+.25*j); J.lHip.rotation.z = .06; J.rHip.rotation.z = -.06;
    arm(u, 1, -.2*k, .1+1.85*k, -.2*k, -.85*k); arm(u, -1, -.2*k, .1+1.85*k, -.2*k, -.85*k); if (k > .3){ palmTo(u, 1, 0,0,1); palmTo(u, -1, 0,0,1); }
    J.spine.rotation.x = -.12*k; J.neck.rotation.x = -.1*k; u.fx.eyes = 1.3; u.fx.mouth = 1+1.3*k; u.fx.mouthW = 1-.25*k; },
  wave: function(u, t){ var J = u.J; arm(u, -1, -.15, 1.95, 0, -(1.0+Math.sin(t*9)*.45)); palmTo(u, -1, 0,0,1);
    J.spine.rotation.z = -.05; J.head.rotation.z = -.09; J.hip.rotation.z = .02; u.fx.mouth = 1.6; u.fx.mouthW = 1.3; },
  file: function(u, t){ var J = u.J, H = u.H, y = u.TL*.36, z = u.frontZ(u.TL*.5)+.055*H, k = H/1.7;
    u.props.file.visible = true; z = u.frontZ(u.TL*.5)+.03*H+.024*k+.4*u.hR;   // ファイルの下の角を、前から手のひらで押さえる
    var wx = .15*k+Math.min(u.cuffExt || 0, 1.6*u.hR)*.75;   // 抱えて持つ：ひじを横へ張り、前腕が外から内へ向く。手は前腕の延長のまま本の前に置く（萌え袖は袖口ごと本にかぶせ、指先だけ出す）
    reach(u, 1, wx, y-.02*k, z, 1,-.45,-.15); handAim(u, 1, -1,.2,-.1, 0,0,-1); reach(u, -1, -wx, y-.05*k, z, -1,-.45,-.15); handAim(u, -1, 1,.2,-.1, 0,0,-1);
    J.spine.rotation.z = Math.sin(t*1.5)*.02; J.head.rotation.z = .06+Math.sin(t*1.5)*.03; J.neck.rotation.x = .05; },
  tablet: function(u, t){ var J = u.J, H = u.H, y = u.TL*.4, z = u.frontZ(y)+.13*H, k = H/1.7;
    reach(u, 1, .075*H, y, z, 1,-.9,-.2); handAim(u, 1, -.5,.25,.8, 0,1,-.35); u.props.tablet.visible = true; orient(u.props.tablet, u, 1, .95, PI, 0);
    reach(u, -1, -.01*H, y+.085*k+Math.abs(Math.sin(t*5))*.014*H, z+.05*k, -1,-.7,-.1); palmTo(u, -1, 0,-1,.3, .5);
    J.neck.rotation.x = .24; J.head.rotation.x = .1; J.head.rotation.z = -.04; },
  bow: function(u, t){ var J = u.J, H = u.H, k = .82+.18*Math.sin(t*1.7), y = u.TL*.62;
    J.spine.rotation.x = .8*k; J.neck.rotation.x = .12*k; J.body.position.z = -.05*H*k;
    reach(u, -1, -.03*H, y, u.frontZ(y)+.012*H+.4*u.hR, -1,-.5,.15); handAim(u, -1, 1,.3,0, 0,0,-1); reach(u, 1, -.01*H, .06*H, -(u.wR*u.zs+.03*H), 1,-.2,-.6); handAim(u, 1, -1,-.2,0, 0,0,1);
    legs(u, -.06*k, 0, .2*k, .12*k); u.fx.eyes = .2; },
  refuse: function(u, t){ var J = u.J, H = u.H, sh = Math.sin(t*11)*.012*H, y = u.shY-.01*H;
    J.spine.rotation.x = -.24; J.head.rotation.y = .85; J.head.rotation.x = .1; J.neck.rotation.z = -.06; J.body.position.z = -.03*H;
    reach(u, -1, -.07*H+sh, y-.05*H, .27*H, -.9,-1,0); handAim(u, -1, .1,1,.12, 0,0,1); arm(u, 1, .3, .14, -.25, 0);   // 「待って」：手のひらを前へ、指先は上
    legs(u, .22, .06, -.1, .1); u.fx.eyes = .2; u.fx.mouthW = .7; },
  tap: function(u, t){ var J = u.J, pat = Math.max(0, Math.sin(t*7));
    arm(u, -1, -1.42, .04, -.15-pat*.5, 0); palmTo(u, -1, 0,-1,0, .25); J.spine.rotation.x = .08; J.spine.rotation.y = .15; J.head.rotation.y = -.12; J.head.rotation.z = -.07;
    // 任意：u.tapTo（相手の rig）があれば、相手の肩の上に手を置く（背の低い相手の頭をなでないように）。無ければ今までどおり
    var o = u.tapTo; if (o){ var H = u.H, ty = o.L+.02*o.H+o.shY+.012*o.H-(u.L+.02*H); if (ty < u.shY-.03*H){ reach(u, -1, -o.shX*.75, ty+.4*u.hR+pat*.025*H, Math.min(.44, .3*H), -1,-.6,-.3); handAim(u, -1, 0,-.35,1, 0,-1,-.2); } }   // 手のひらを下にして、相手の肩に置く
    legs(u, .1, .05, -.14, .08); u.fx.mouth = 1.6; u.fx.mouthW = 1.2; },
  tapped: function(u, t){ var J = u.J, H = u.H, ph = ((t % 3.2)+3.2) % 3.2, k = ease(ph/.35), y = u.TL*.6, sw = Math.sin(t*2.4)*k;
    u.jump = (ph < .3 ? Math.sin(ph/.3*PI) : 0)*.025*H;
    J.spine.rotation.y = .7*k; J.neck.rotation.y = .45*k; J.head.rotation.y = .6*k; J.head.rotation.x = .08*k; J.head.rotation.z = -.08*k+sw*.04; J.spine.rotation.z = sw*.02;
    J.lSh.position.y = J.rSh.position.y = u.shY+.012*H*k;
    if (k > .5){ reach(u, 1, u.shX*.2, u.shY-.075*H, u.frontZ(u.shY-.08*H)+.012*H+.4*u.hR, 1,-1,.3); handAim(u, 1, -.75,.65,0, 0,0,-1); }   // 振り返って胸もとに手（肩に手を置くと、ひじを畳みすぎる）
    u.fx.blush = k > .5; u.fx.eyes = k > .5 ? .9 : 1.3; },
  handL: function(u, t){ hand(u, t, 1); },
  handR: function(u, t){ hand(u, t, -1); },
  hug: function(u, t){ var J = u.J, H = u.H, D = .32, q = Math.sin(t*1.6);
    J.spine.rotation.x = .14; J.neck.rotation.x = .12; J.head.rotation.z = -.22; J.head.rotation.y = -.1; J.spine.rotation.z = q*.025;
    // 任意：u.holdTo（相手の rig）があれば、相手の背中（肩の少し下）の高さと厚みに合わせて腕を回す
    var o = u.holdTo, y1 = u.shY-.09*H, y2 = u.shY-.17*H, zb = D+.1;
    if (o){ var ys = o.L+.02*o.H+o.shY-(u.L+.02*H); y1 = Math.min(u.shY-.02*H, ys-.03*o.H); y2 = y1-.07*H; zb = D+.01+o.shX*.9*o.zs+.4*u.hR; }
    reach(u, 1, -.05*H, y1, zb, 1,-.25,.4); handAim(u, 1, -1,-.25,.1, 0,0,-1); reach(u, -1, .03*H, y2, zb+.012, -1,-.3,.4); handAim(u, -1, 1,-.2,.1, 0,0,-1);
    u.fx.eyes = .2; u.fx.blush = true; },
  hugged: function(u, t){ var J = u.J, H = u.H, D = .32, q = Math.sin(t*1.6+.6);
    J.spine.rotation.x = .1; J.neck.rotation.x = .26; J.head.rotation.z = -.25; J.spine.rotation.z = q*.025;
    var o = u.holdTo, y1 = u.TL*.28, y2 = u.TL*.2, zb = D+.08;   // 任意：u.holdTo があれば、相手の腰の高さと厚みに合わせる
    if (o){ var yw = o.L+.02*o.H+o.TL*.3-(u.L+.02*H); y1 = Math.max(u.TL*.1, Math.min(u.shY-.03*H, yw)); y2 = y1-.05*H; zb = D+.01+o.wR*o.zs*1.15+.4*u.hR; }
    reach(u, 1, -.04*H, y1, zb, 1,-.5,.15); handAim(u, 1, -1,-.15,.1, 0,0,-1); reach(u, -1, .04*H, y2, zb+.012, -1,-.5,.15); handAim(u, -1, 1,-.15,.1, 0,0,-1);
    u.fx.eyes = .2; u.fx.blush = true; }
};
function palmY(u){ return u.L+.02*u.H+u.shY-Math.cos(.42)*(u.U+u.F+u.hR); }   // 手をつなぐ腕（.42 rad 開く）の、手のひらの高さ（床から）
function hand(u, t, s){ var J = u.J, o = u.holdTo, hR = u.hR; arm(u, s, Math.sin(t*1.8)*.06, .42, -.05, 0);
  // 任意：u.holdTo（相手の rig）があれば、2 人の手のひらを同じ高さ・同じ場所で重ねる（背の差があっても手が合う）。無ければ今までどおりの角度
  if (o){ var lo = Math.max(u.L+.02*u.H+u.shY-(u.U+u.F), o.L+.02*o.H+o.shY-(o.U+o.F))+.012, ym = Math.max((palmY(u)+palmY(o))/2, lo)+Math.sin(t*1.8)*.006*u.H;
    var mx = s*(u.handX != null ? u.handX : u.shX+Math.sin(.42)*(u.U+u.F+hR)), my = ym-(u.L+.02*u.H), mz = -s*.34*hR;   // 右手（s = -1）が前、左手が後ろで、手のひらを合わせる
    v1.set(mx-s*u.shX, my-u.shY, mz).normalize(); var dx = v1.x, dy = v1.y, dz = v1.z;
    reach(u, s, mx-dx*hR, my-dy*hR, mz-dz*hR, -s*.15,-1,-.7); handAim(u, s, dx,dy,dz, 0,0,s); }   // ひじは下・少し後ろへ（相手の側へ張ると、背の低い側のひじが跳ね上がる）
  else palmTo(u, s, 0,0,s);
  if (u.cheer){   // 任意（案）：決めポーズ。外側の腕を高く上げて手のひらを前へ、体を相手の側へ少し倒し、外側のひざを軽く曲げる。rig.cheer = true のときだけ
    var k = Math.sin(t*3.2)*.5+.5; arm(u, -s, -.2, 2.25+.12*k, 0, -(.55+.25*k)); palmTo(u, -s, 0,0,1);
    J.spine.rotation.z = -s*.09; J.spine.rotation.y = s*.12; J.hip.rotation.z = s*.03; J.head.rotation.z = -s*.2; J.head.rotation.y = s*.08; J.neck.rotation.x = -.05;
    if (u.def.f){ (s > 0 ? J.rKn : J.lKn).rotation.x = .9; (s > 0 ? J.rHip : J.lHip).rotation.x = .1; } else { (s > 0 ? J.rHip : J.lHip).rotation.z = s*.1; }
    u.fx.mouth = 1.8; u.fx.mouthW = 1.25; u.fx.blush = true; return; }
  J.head.rotation.z = -s*.17; J.spine.rotation.z = -s*.04; J.head.rotation.y = s*.12; J.neck.rotation.x = .06; J.body.rotation.z = Math.sin(t*1.8)*.012; u.fx.blush = true; }


/* ---------- エンディングの決めポーズ（ヒロインごと。endH：ヒロイン、endP：相手の操作キャラ） ----------
 * 置き方：二人を同じ向きで横に並べる。間隔は endInfo(ヒロインの id, ヒロインの rig, 相手の rig).gap（m）。
 * 置く前に、二人の rig に holdTo（相手の rig）・endKind（ヒロインの id）・endSide（相手のいる側。+1 = 自分の左 +x）・endGap（間隔）を入れる。
 * 相手の体の点は partnerPt が自分の spine 座標へ直す（背の差・自分の背骨の傾きを込みで）。関節は handAim の可動域の中。 */
var EP = { v:new T.Vector3(), q:new T.Quaternion() };
function endCtx(u){ var o = u.holdTo, s = u.endSide || 1, D = u.endGap || (o ? u.handX+o.handX : .6); return { o:o, s:s, D:D, dy:o ? (o.L+.02*o.H)-(u.L+.02*u.H) : 0 }; }
// 相手の spine 座標の点（相手はまっすぐ立っているとみなす）→ 自分の spine 座標。先に自分の J.spine.rotation を決めておく
function partnerPt(u, e, x, y, z){ EP.q.copy(u.J.spine.quaternion).conjugate(); return EP.v.set(e.s*e.D+x, e.dy+y, z).applyQuaternion(EP.q).clone(); }
function ownPt(u, x, y, z){ EP.q.copy(u.J.spine.quaternion).conjugate(); return EP.v.set(x, y, z).applyQuaternion(EP.q).clone(); }
function reachP(u, s, p, px, py, pz){ reach(u, s, p.x, p.y, p.z, px, py, pz); }
function cheerArm(u, s, t, hi){ var k = Math.sin(t*3.2)*.5+.5; arm(u, s, -.2, (hi || 2.25)+.1*k, 0, -(.5+.25*k)); palmTo(u, s, 0,0,1); }   // 腕を高く上げて、手のひらを前へ
var END = {
  // ぺこち：照れて、外側の手で頬をかくす。内側の手はしっかりつなぐ。相手は頭をかいて笑う
  pekochi: { faces:['shy','laugh'], wide:1.75,
    H:function(u, t, e){ var J = u.J, s = e.s; hand(u, t, s); J.spine.rotation.z = -s*.05; J.neck.rotation.x = .16; J.head.rotation.set(.06, -s*.3, s*.1);
      touchHead(u, -s, -s*.62,-.36,.68, -s*.05,1,-.05, -s*.5,-1,.4); (s > 0 ? J.rKn : J.lKn).rotation.x = .28; (s > 0 ? J.rHip : J.lHip).rotation.set(-.1, 0, -s*.06); u.fx.eyes = .2; u.fx.blush = true; },
    P:function(u, t, e){ var J = u.J, s = e.s; hand(u, t, s); J.spine.rotation.z = -s*.07; J.spine.rotation.y = s*.14; J.head.rotation.set(-.04, s*.28, -s*.1);
      touchHead(u, -s, -s*.8,.3,-.52, s*.35,1,.1, -s*1,.25,.15, {all:true}); u.fx.mouth = 1.7; u.fx.mouthW = 1.25; u.fx.blush = true; } },
  // なー：豪快に相手の肩を組み、外側の手でガッツポーズ。相手は引き寄せられて体を傾け、外側の手を上げる
  naa: { faces:['wink','laugh'], wide:1.75, gap:function(h, p){ return h.shX+p.shX+.25; },
    H:function(u, t, e){ var J = u.J, s = e.s, o = e.o, k = Math.abs(Math.sin(t*4))*.04; J.spine.rotation.set(-.06, s*.1, -s*.1); J.head.rotation.set(-.08, s*.1, -s*.12); J.lHip.rotation.z = .13; J.rHip.rotation.z = -.13;
      if (o){ reachP(u, s, partnerPt(u, e, -s*o.shX*.15, o.shY+.035*o.H, -.05*o.H), s*.2,.6,-1); handAim(u, s, s,-.25,.2, 0,-1,.1); } else arm(u, s, 0, 1.3, 0, 0);
      arm(u, -s, .12, 1.55+k, 0, -(1.75+k)); palmTo(u, -s, s,0,.2); u.fx.mouth = 2.2; u.fx.mouthW = 1.3; },
    P:function(u, t, e){ var J = u.J, s = e.s, o = e.o; J.spine.rotation.set(.04, -s*.05, -s*.11); J.neck.rotation.z = s*.05; J.head.rotation.set(0, s*.15, s*.06); legs(u, -.16, .34, -.16, .34); J.lHip.rotation.z = .09; J.rHip.rotation.z = -.09;
      if (o){ reachP(u, s, partnerPt(u, e, s*o.shX*.5, o.TL*.45, -(o.shX*.9*o.zs+.07)), 0,-.4,-1); handAim(u, s, s,-.1,.3, 0,0,1); }
      cheerArm(u, -s, t, 2.05); u.fx.mouth = 1.8; u.fx.mouthW = 1.25; u.fx.blush = true; } },
  // キラリ：スカートをつまんで一礼しつつ寄り添う。相手は胸に手を当てて礼を返す
  kirari: { faces:['laugh','laugh'], wide:1.75,
    H:function(u, t, e){ var J = u.J, s = e.s, H = u.H; hand(u, t, s); J.spine.rotation.set(.17, s*.12, -s*.05); J.neck.rotation.x = -.12; J.head.rotation.set(-.02, s*.16, -s*.14);
      reachP(u, -s, ownPt(u, -s*(u.wR*2.0+.05*H), -.085*H, .03*H), -s,.1,-.5); handAim(u, -s, -s*.5,-.85,.1, s,0,0);
      (s > 0 ? J.rHip : J.lHip).rotation.set(.3, 0, s*.1); (s > 0 ? J.rKn : J.lKn).rotation.x = .55; (s > 0 ? J.lKn : J.rKn).rotation.x = .22; (s > 0 ? J.lHip : J.rHip).rotation.x = -.12; u.fx.blush = true; },
    P:function(u, t, e){ var J = u.J, s = e.s, H = u.H, y = u.TL*.62; hand(u, t, s); J.spine.rotation.set(.14, s*.14, -s*.04); J.neck.rotation.x = -.08; J.head.rotation.set(0, s*.22, -s*.08);
      reachP(u, -s, ownPt(u, -s*.03*H, y, u.frontZ(y)+.012*H+.4*u.hR), -s,-.8,.1); handAim(u, -s, s,.35,0, 0,0,-1); u.fx.mouth = 1.5; u.fx.mouthW = 1.2; } },
  // しわす：相手の腕に抱きつく。相手は照れて、外側の手で頬をかく
  shiwasu: { faces:['laugh','shy'], wide:1.6, gap:function(h, p){ return h.shX+p.shX+.085+(h.cuffR || 0)*.5; },
    H:function(u, t, e){ var J = u.J, s = e.s, o = e.o; J.spine.rotation.set(.03, s*.22, -s*.13); J.head.rotation.set(.02, s*.05, -s*.24); (s > 0 ? J.rKn : J.lKn).rotation.x = .3; (s > 0 ? J.rHip : J.lHip).rotation.x = -.1;
      if (o){ var ax = -s*(o.shX+.012*o.H), fz = .045*o.H+(u.cuffR || 0)*.6;
        reachP(u, s, partnerPt(u, e, ax, o.shY-o.U*.95, fz), s*.2,-1,-.3); handAim(u, s, s*.8,.3,-.5, s*.2,0,-1);
        reachP(u, -s, partnerPt(u, e, ax-s*.01, o.shY-o.U*.5, fz+.02), -s*.6,-1,.3); handAim(u, -s, s*.9,.25,-.35, 0,0,-1); }
      u.fx.mouth = 1.7; u.fx.mouthW = 1.2; u.fx.blush = true; },
    P:function(u, t, e){ var J = u.J, s = e.s; arm(u, s, .04, .07, -.1, 0); J.spine.rotation.z = -s*.03; J.head.rotation.set(-.03, -s*.22, s*.06); J.neck.rotation.x = -.04;
      touchHead(u, -s, -s*.6,-.42,.7, s*.15,1,-.1, -s*.5,-1,.4, {at:2.45}); u.fx.blush = true; u.fx.eyes = .9; } },
  // せき：お姫様らしく手を差し出し、相手がその手を下から取って礼をする
  seki: { faces:['laugh','closed'], wide:1.75, gap:function(h, p){ return (h.handX+p.handX)*.98; },
    pt:function(h){ return [h.shX+(h.U+h.F)*.8, h.shY-.085*h.H, .07*h.H]; },   // 差し出した手首（ヒロインの spine 座標。x は相手の側を +）
    H:function(u, t, e){ var J = u.J, s = e.s, q = END.seki.pt(u); J.spine.rotation.set(-.04, s*.1, s*.03); J.head.rotation.set(-.06, s*.22, s*.12);
      reachP(u, s, ownPt(u, s*q[0], q[1], q[2]), 0,-1,-.3); handAim(u, s, s,-.18,.05, 0,-1,0);
      touchHead(u, -s, -s*.2,-.58,.82, s*.5,.85,.1, -s*.5,-1,.4, {at:2.3, gap:.012}); (s > 0 ? J.rKn : J.lKn).rotation.x = .85; (s > 0 ? J.rHip : J.lHip).rotation.x = .1; u.fx.blush = true; },
    P:function(u, t, e){ var J = u.J, s = e.s, o = e.o, H = u.H; J.spine.rotation.set(.3, s*.5, 0); J.neck.rotation.x = -.2; J.head.rotation.set(-.05, s*.25, 0); J.body.position.z = -.03*H;
      (s > 0 ? J.rHip : J.lHip).rotation.x = .28; (s > 0 ? J.rKn : J.lKn).rotation.x = .3; (s > 0 ? J.lHip : J.rHip).rotation.x = -.2; (s > 0 ? J.lKn : J.rKn).rotation.x = .25;
      if (o){ var q = END.seki.pt(o), w = partnerPt(u, e, -s*(q[0]+1.7*o.hR)+0, q[1]-.42*o.hR-.4*u.hR, q[2]); w.x -= s*1.0*u.hR; reachP(u, s, w, -s*.2,-1,-.2); handAim(u, s, s,.12,0, 0,1,0); }
      reachP(u, -s, ownPt(u, s*.01*H, .05*H, -(u.wR*u.zs+.03*H)), -s,-.3,-.6); handAim(u, -s, s,-.2,0, 0,0,1); u.fx.eyes = .2; u.fx.mouth = 1.3; } },
  // たなかっぱ：平然と手をつなぎ、外側の手はいつものあごに手。顔だけ少し赤い。相手は外側の腕を高く上げる
  tanakappa: { faces:['shy','laugh'], wide:1.8,
    H:function(u, t, e){ var J = u.J, s = e.s; hand(u, t, s); J.spine.rotation.z = -s*.03; J.head.rotation.set(0, s*.06, -s*.2+Math.sin(t*1.3)*.03);
      touchHead(u, -s, -s*.3,-.8,.5, s*.3,.9,.25, -s*.25,-1,.45, {at:2.0}); u.fx.blush = true; },
    P:function(u, t, e){ var J = u.J, s = e.s; hand(u, t, s); J.spine.rotation.z = -s*.08; J.spine.rotation.y = s*.1; J.head.rotation.set(-.05, s*.12, -s*.14);
      cheerArm(u, -s, t); (s > 0 ? J.rHip : J.lHip).rotation.z = s*.09; u.fx.mouth = 1.9; u.fx.mouthW = 1.3; u.fx.blush = true; } }
};
// エンディングの置き方：{ gap：二人の間隔（m）, faces：[ヒロインの表情, 相手の表情], wide：カメラの横幅（m） }
function endInfo(hid, rh, rp){ var E = END[hid] || END.pekochi; return { gap:E.gap && rh && rp ? E.gap(rh, rp) : (rh && rp ? rh.handX+rp.handX : .6), faces:E.faces, wide:E.wide || 1.7 }; }
// 拍手：胸の前で両手を打ち合わせる（手のひらどうし、指先は前上）。社内公認カップルのエンディングで、フロアの全員が使う
P.clap = function(u, t){ var J = u.J, H = u.H, ph = t*9+u.seed, k = Math.max(0, Math.sin(ph)), open = (.25+2.6*k)*u.hR, y = u.TL*.6, z = u.frontZ(y)+.11*H;
  J.spine.rotation.x = -.04; J.neck.rotation.x = -.06; J.head.rotation.z = Math.sin(t*1.7+u.seed)*.07; J.body.position.y = 0; u.jump = Math.max(0, Math.sin(t*4.5+u.seed))*.012*H;
  reach(u, 1, .36*u.hR+open, y, z, 1,-.8,.1); handAim(u, 1, -.15,.75,.65, -1,0,0); reach(u, -1, -(.36*u.hR+open), y+.01*H, z, -1,-.8,.1); handAim(u, -1, .15,.75,.65, 1,0,0);
  u.fx.mouth = 1.7; u.fx.mouthW = 1.25; u.fx.eyes = .2; };
P.endH = function(u, t){ var e = endCtx(u); (END[u.endKind] || END.pekochi).H(u, t, e); };
P.endP = function(u, t){ var e = endCtx(u); (END[u.endKind] || END.pekochi).P(u, t, e); };

function drop(u, h, k){ var a = u.J.hip.rotation.x+h; return u.L/2*(Math.cos(a)+Math.cos(a+k)); }
function pose(g, name, t){
  var u = g && g.userData && g.userData.rig; if (!u) return;
  if (!P[name]) name = 'idle';
  var J = u.J, i, pr = u.props, fx = u.fx; t = t || 0;
  for (i = 0; i < JN.length; i++) J[JN[i]].rotation.set(0,0,0);
  J.body.position.set(0,0,0); J.lSh.position.y = J.rSh.position.y = u.shY;
  pr.phone.visible = pr.tablet.visible = pr.file.visible = false;
  fx.eyes = 1; fx.mouth = 1; fx.mouthW = 1; fx.blush = false; u.jump = 0;
  relax(u, 1, t); relax(u, -1, t);
  (P[name] || P.idle)(u, t);
  // 接地：低い方の足を床に付ける
  J.body.position.y = Math.max(drop(u, J.lHip.rotation.x, J.lKn.rotation.x), drop(u, J.rHip.rotation.x, J.rKn.rotation.x))-u.L+u.jump;
  if (u.skirtUp){ u.skirtUp.rotation.x = (J.lHip.rotation.x+J.rHip.rotation.x)/2; if (u.skirtLow) u.skirtLow.rotation.x = (J.lKn.rotation.x+J.rKn.rotation.x)/2; }
  if (u.hang){ u.hang.rotation.x = -(J.neck.rotation.x+J.head.rotation.x)*.85-Math.max(0, J.spine.rotation.x)*.5; u.hang.rotation.z = -(J.neck.rotation.z+J.head.rotation.z)*.85; }
  // 顔
  var bl = ((t+u.seed) % 3.4) < .11 ? .12 : 1, ey = fx.eyes*bl*(u.eyeBase || 1);
  u.eyes[0].scale.y = u.eyes[1].scale.y = ey;
  if (u.def.face && u.def.face.wink && (name === 'laugh' || name === 'wave')){ u.eyes[0].scale.y = bl; u.eyes[1].scale.y = .14; }   // なーのウインク（右目を閉じる） u.mouth.scale.set(fx.mouthW, fx.mouth, 1);
  u.blush[0].visible = u.blush[1].visible = u.blushOn || fx.blush;
  if (u.spk){ var H = u.H; for (i = 0; i < u.spk.length; i++){ var s = u.spk[i], a = t*.7+i*PI2/u.spk.length*2.3, tw = Math.max(0, Math.sin(t*2.6+i*1.9));
      s.position.set(Math.cos(a)*(.3+.07*Math.sin(i*2.1))*H/1.8, H*(.3+.75*((i*.37+t*.05) % 1)), Math.sin(a)*(.3+.07*Math.cos(i*1.3))*H/1.8); s.scale.setScalar(.012+.04*tw); s.rotation.z = t*1.2+i; } }
}

window.GOKUJO_CHARS = { DEFS:DEFS, PLAYERS:PLAYERS, HEROINES:HEROINES, POSES:POSES, make:make, pose:pose, toonMat:toonMat, outline:outline, jointCheck:jointCheck, LIM:LIM, endInfo:endInfo };
})();
