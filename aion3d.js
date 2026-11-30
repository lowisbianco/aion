/* AION em 3D: o modelo do AION original (GLB com esqueleto) animado por código, com o rosto de luz desenhado no visor.
   Uso: AION3D.load(THREE, '/media/aion.glb', {cor}).then(A => { scene.add(A.root); ... A.update(dt, {state, level, gesture, look}); }) */
(function(){
'use strict';
const VISOR = {center: [0.0009, 0.9683, 0.0144], radius: 0.1612, forward: [-0.088, -0.115, 0.989], yaw: 66, up: 33, down: 36};
const CORE = [-0.0025, 0.6377, 0.0994];

function load(THREE, url, opts){
  opts = opts || {};
  return new Promise((ok, fail) => new THREE.GLTFLoader().load(url, g => { try { ok(build(THREE, g, opts)); } catch(e){ fail(e); } }, undefined, fail));
}

function build(THREE, gltf, opts){
  const V3 = THREE.Vector3, Q = THREE.Quaternion, E = THREE.Euler, PI = Math.PI;
  const root = new THREE.Group(); root.name = 'AION';
  const model = gltf.scene; root.add(model);
  let led = new THREE.Color(opts.cor || '#43dcff');
  let skinned = null;
  model.traverse(o => {
    if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; skinned = o;
      const m = o.material; m.envMapIntensity = 1.15; m.emissive = led.clone(); m.emissiveIntensity = 1.2; m.needsUpdate = true; }
  });
  model.updateMatrixWorld(true);
  const bones = {}; model.traverse(o => { if (o.isBone) bones[o.name] = o; });

  /* ---------- pose de referência (bind) de cada osso, no espaço do personagem ---------- */
  const B = {};
  Object.values(bones).forEach(b => { B[b.name] = {b, w0: b.getWorldQuaternion(new Q()), pos: b.getWorldPosition(new V3())}; });
  const dirOf = (a, b) => B[b].pos.clone().sub(B[a].pos).normalize();
  const DOWN = new V3(0, -1, 0);
  const alignDown = v => new Q().setFromUnitVectors(v, DOWN);   // gira o segmento até ficar apontando para baixo
  const AL = {
    upL: alignDown(dirOf('LeftArm', 'LeftForeArm')), faL: alignDown(dirOf('LeftForeArm', 'LeftHand')),
    upR: alignDown(dirOf('RightArm', 'RightForeArm')), faR: alignDown(dirOf('RightForeArm', 'RightHand'))
  };
  // cada osso recebe um giro absoluto D (no espaço do personagem); o local sai de q = Wp0⁻¹ · Dp⁻¹ · D · W0
  const D = {}; Object.keys(B).forEach(n => D[n] = new Q());
  const order = []; (function walk(o){ if (o.isBone) order.push(o.name); o.children.forEach(walk); })(model);
  const hipsParentInv = B.Hips.b.parent.getWorldQuaternion(new Q()).invert();
  function applyPose(){
    for (const n of order){
      const s = B[n], b = s.b, p = b.parent && b.parent.isBone ? b.parent.name : null;
      if (!p){ b.quaternion.copy(hipsParentInv).multiply(D[n]).multiply(s.w0); continue; }
      b.quaternion.copy(B[p].w0).invert().multiply(D[p].clone().invert()).multiply(D[n]).multiply(s.w0);
    }
  }

  /* ---------- rosto de luz no visor (canvas animado sobre uma calota da esfera do visor) ---------- */
  const fc = document.createElement('canvas'); fc.width = 1024; fc.height = 512; const fg = fc.getContext('2d');
  const faceTex = new THREE.CanvasTexture(fc); faceTex.encoding = THREE.sRGBEncoding; faceTex.anisotropy = 4;
  const faceMat = new THREE.MeshBasicMaterial({map: faceTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false});
  const yaw = VISOR.yaw * PI / 180, up = VISOR.up * PI / 180, dn = VISOR.down * PI / 180;
  const face = new THREE.Mesh(new THREE.SphereGeometry(VISOR.radius * 1.04, 64, 32, PI / 2 - yaw, 2 * yaw, PI / 2 - up, up + dn), faceMat); face.renderOrder = 5;
  const faceHolder = new THREE.Group(); faceHolder.add(face);
  const headB = bones.Head;
  headB.add(faceHolder); faceHolder.position.copy(headB.worldToLocal(new V3(...VISOR.center)));
  faceHolder.quaternion.copy(B.Head.w0).invert().multiply(new Q().setFromUnitVectors(new V3(0, 0, 1), new V3(...VISOR.forward).normalize()));
  // os ossos herdam a escala 0,01 da armadura: os objetos presos neles compensam
  const unscale = (o, parent) => o.scale.setScalar(1 / parent.getWorldScale(new V3()).x);
  unscale(faceHolder, headB);
  const F = {eyeOpen: 1, smile: 1, mouth: 0, lookX: 0, lookY: 0, happy: 1, wide: 0};
  function drawFace(){
    const g = fg, W = 1024, H = 512, c = '#' + led.getHexString();
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.save(); g.translate(W / 2 + F.lookX * 46, H * .5 + F.lookY * 30);
    g.strokeStyle = c; g.fillStyle = c; g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = c; g.shadowBlur = 30;
    const ex = 150, ey = -40, ew = 82, lw = 30;
    [-1, 1].forEach(s => { g.save(); g.translate(s * ex, ey); g.lineWidth = lw;
      if (F.eyeOpen < .25){ g.beginPath(); g.moveTo(-ew * .8, 8); g.lineTo(ew * .8, 8); g.stroke(); }
      else if (F.happy > .5 && F.wide < .5){ const h = 60 * F.eyeOpen; g.beginPath(); g.moveTo(-ew, 20); g.quadraticCurveTo(0, 20 - h * 1.7, ew, 20); g.stroke(); }
      else { g.beginPath(); g.ellipse(0, 0, ew * .55, ew * .72 * F.eyeOpen, 0, 0, PI * 2); g.fill(); }
      g.restore(); });
    g.lineWidth = 26; const my = 92, mw = 92 + F.smile * 18, op = F.mouth;
    if (op > .06){ g.beginPath(); g.moveTo(-mw * .8, my); g.quadraticCurveTo(0, my + 32 + op * 44, mw * .8, my); g.quadraticCurveTo(0, my + 8 + op * 10, -mw * .8, my); g.fill(); }
    else { g.beginPath(); g.moveTo(-mw * .7, my); g.quadraticCurveTo(0, my + 46 * F.smile, mw * .7, my); g.stroke(); }
    g.restore(); faceTex.needsUpdate = true;
  }

  /* ---------- "AION" no peito e brilho do núcleo ---------- */
  const tc = document.createElement('canvas'); tc.width = 512; tc.height = 160; const tg = tc.getContext('2d');
  const nameTex = new THREE.CanvasTexture(tc); nameTex.encoding = THREE.sRGBEncoding;
  function drawName(){ tg.clearRect(0, 0, 512, 160); tg.font = '700 100px "Exo 2","Segoe UI",system-ui,sans-serif'; tg.textAlign = 'center'; tg.textBaseline = 'middle';
    const c = '#' + led.getHexString(); tg.shadowColor = c; tg.shadowBlur = 20; tg.fillStyle = c; tg.fillText('AION', 256, 84); tg.shadowBlur = 6; tg.fillText('AION', 256, 84); nameTex.needsUpdate = true; }
  drawName();
  const chestB = bones.Spine || bones.Spine01;
  const name = new THREE.Mesh(new THREE.PlaneGeometry(.13, .0406), new THREE.MeshBasicMaterial({map: nameTex, transparent: true, depthWrite: false, toneMapped: false}));
  name.renderOrder = 4;
  // superfície do peito achada com um raio de frente, na altura das letras (pose de referência)
  let namePos = new V3(0, .728, .105), nameNorm = new V3(0, .2, 1).normalize();
  if (skinned){ const ray = new THREE.Raycaster(new V3(0, .728, .6), new V3(0, 0, -1)); const hit = ray.intersectObject(skinned, false)[0];
    if (hit){ namePos = hit.point.clone(); if (hit.face) nameNorm = hit.face.normal.clone().transformDirection(skinned.matrixWorld); } }
  namePos.add(nameNorm.clone().multiplyScalar(.004));
  const nameHolder = new THREE.Group(); nameHolder.add(name); chestB.add(nameHolder);
  nameHolder.position.copy(chestB.worldToLocal(namePos.clone()));
  unscale(nameHolder, chestB);
  nameHolder.quaternion.copy(B[chestB.name].w0).invert().multiply(new Q().setFromUnitVectors(new V3(0, 0, 1), nameNorm));
  function haloTex(){ const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({map: haloTex(), color: led, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .6, toneMapped: false}));
  halo.scale.set(.085, .085, 1); const spineLow = bones.Spine02 || bones.Spine01; spineLow.add(halo);
  halo.position.copy(spineLow.worldToLocal(new V3(CORE[0], CORE[1], CORE[2] + .02))); const hs = 1 / spineLow.getWorldScale(new V3()).x; halo.scale.multiplyScalar(hs);

  /* ---------- poses: [frente, -, abertura, cotovelo] por braço; cabeça e tronco em [x, y, z] ---------- */
  const P = {
    idle:   {armL: [.05, 0, .1, .18], armR: [.05, 0, .1, .18], head: [0, 0, 0], chest: [0, 0, 0]},
    listen: {armL: [.08, 0, .08, .25], armR: [.08, 0, .08, .25], head: [.12, .1, .16], chest: [.06, 0, 0]},
    talk:   {armL: [.45, 0, .14, .95], armR: [.4, 0, .14, .9], head: [0, 0, 0], chest: [0, 0, 0]},
    think:  {armL: [.1, 0, .1, .25], armR: [.95, 0, -.08, 2.25], head: [-.16, -.18, -.12], chest: [0, -.08, 0]},
    wave:   {armL: [.05, 0, .1, .18], armR: [.15, 0, 2.5, .8], head: [0, -.15, .08], chest: [0, -.05, 0]},
    open:   {armL: [.75, 0, .55, .5], armR: [.75, 0, .55, .5], head: [.12, 0, 0], chest: [.04, 0, 0]},
    point:  {armL: [.05, 0, .1, .18], armR: [1.45, 0, .45, .1], head: [0, -.35, 0], chest: [0, -.2, 0]},
    cheer:  {armL: [.2, 0, 2.65, .35], armR: [.2, 0, 2.65, .35], head: [-.18, 0, 0], chest: [-.05, 0, 0]},
    dance:  {armL: [.5, 0, .7, 1.5], armR: [.5, 0, .7, 1.5], head: [0, 0, 0], chest: [0, 0, 0]},
    use:    {armL: [.95, 0, .22, 1.05], armR: [.95, 0, .22, 1.05], head: [.28, 0, 0], chest: [.12, 0, 0]},
    gaze:   {armL: [.05, 0, .12, .25], armR: [.05, 0, .12, .25], head: [-.12, 0, 0], chest: [-.03, 0, 0]},
    walk:   {armL: [0, 0, .12, .35], armR: [0, 0, .12, .35], head: [.02, 0, 0], chest: [.04, 0, 0]}
  };
  const cur = {armL: [...P.idle.armL], armR: [...P.idle.armR], head: [0, 0, 0], chest: [0, 0, 0], turn: 0};
  const S = {gesture: null, gid: null, gestureT: 0};
  let t = 0, blinkAt = 2, blinkT = -1, ph = 0, walkW = 0;
  const lerp = (a, b, k) => a + (b - a) * k;
  const qe = (x, y, z) => new Q().setFromEuler(new E(x, y, z, 'XYZ'));
  const hips0 = B.Hips.b.position.clone();
  function arm(side, v, torso, extraElbow, wrist){
    const L = side > 0 ? 'Left' : 'Right', up = side > 0 ? AL.upL : AL.upR, fa = side > 0 ? AL.faL : AL.faR;
    // braço: alinha para baixo, abre para o lado (eixo z) e leva para a frente (eixo x)
    const pose = torso.clone().multiply(qe(0, 0, side * v[2])).multiply(qe(-v[0], 0, 0));
    D[L + 'Arm'].copy(pose).multiply(up);
    const el = pose.clone().multiply(qe(-(v[3] + (extraElbow || 0)), 0, 0));
    D[L + 'ForeArm'].copy(el).multiply(fa);
    D[L + 'Hand'].copy(el).multiply(qe(wrist || 0, 0, 0)).multiply(fa);
    D[L + 'Shoulder'].copy(torso);
  }
  function update(dt, st){
    st = st || {}; t += dt; const k = 1 - Math.pow(.0025, dt);
    if (st.gesture && st.gesture !== S.gid){ S.gid = st.gesture; S.gesture = String(st.gesture).split(':')[0]; S.gestureT = 0; if (!P[S.gesture]) S.gesture = null; }
    if (S.gesture){ S.gestureT += dt; if (S.gestureT > (S.gesture === 'dance' ? 6 : 2.8)) S.gesture = null; }
    // andar e usar painel têm prioridade; gestos esperam ele parar
    walkW = lerp(walkW, st.walk ? 1 : 0, 1 - Math.pow(.002, dt)); if (st.walk) ph += dt * Math.PI * 2 * (st.cadence || 1.7);
    const pose = st.walk ? 'walk' : st.action || S.gesture || ({speaking: 'talk', listening: 'listen', thinking: 'think', holo: 'open'})[st.state] || 'idle';
    const T = P[pose], lv = pose === 'talk' ? (st.level || 0) : 0;
    for (const a of ['armL', 'armR']) for (let i = 0; i < 4; i++) cur[a][i] = lerp(cur[a][i], T[a][i], k);
    for (let i = 0; i < 3; i++){ cur.head[i] = lerp(cur.head[i], T.head[i], k); cur.chest[i] = lerp(cur.chest[i], T.chest[i], k); }
    cur.turn = lerp(cur.turn, (st.look || 0) * .5, k * .6);

    // vida: respiração, peso trocando de perna, olhar passeando
    const br = Math.sin(t * 1.6), sway = Math.sin(t * .55);
    let bob = br * .003, hy = 0;
    if (pose === 'dance'){ bob += Math.abs(Math.sin(t * 6)) * .03; hy = Math.sin(t * 3) * .3; }
    if (pose === 'cheer') bob += Math.abs(Math.sin(t * 5)) * .025;
    const sw = Math.sin(ph), cw = Math.cos(ph);
    bob += walkW * (Math.abs(cw) * .014 - .006);
    B.Hips.b.position.set(hips0.x + sway * .6 * (1 - walkW) + sw * .9 * walkW, hips0.y + bob * 100, hips0.z);   // o Hips está em centímetros (armadura em escala 0,01)
    const hips = qe(0, hy + sw * .12 * walkW, sway * .02 * (1 - walkW) - sw * .03 * walkW);
    D.Hips.copy(hips);
    const chestQ = hips.clone().multiply(qe(cur.chest[0] + br * .012, cur.chest[1] + cur.turn * .35, cur.chest[2] - sway * .015));
    const part = f => hips.clone().slerp(chestQ, f);
    if (D.Spine02) D.Spine02.copy(part(.34)); if (D.Spine01) D.Spine01.copy(part(.67)); if (D.Spine) D.Spine.copy(chestQ);
    const idleLook = pose === 'idle' ? Math.sin(t * .31) * .2 + Math.sin(t * .13) * .1 : 0;
    const talkNod = pose === 'talk' ? Math.sin(t * 7) * .035 * (.3 + lv) : 0;
    const headQ = chestQ.clone().multiply(qe(cur.head[0] + Math.sin(t * .9) * .015 + talkNod, cur.head[1] + idleLook + cur.turn * .5, cur.head[2] + sway * .025));
    if (D.neck) D.neck.copy(chestQ.clone().slerp(headQ, .5)); D.Head.copy(headQ);
    ['head_end', 'headfront'].forEach(n => { if (D[n]) D[n].copy(headQ); });
    // braços com gestos
    let dl = 0, dr = 0, wave = 0;
    if (pose === 'talk'){ dl = Math.sin(t * 2.3) * .22 * (.4 + lv); dr = Math.sin(t * 2.3 + 1.7) * .22 * (.4 + lv); }
    if (pose === 'dance'){ dl = Math.sin(t * 6) * .45; dr = -dl; }
    if (pose === 'wave') wave = Math.sin(t * 9) * .4;
    const handO = pose === 'open' ? Math.sin(t * 1.8) * .18 : 0;
    dl += -sw * .42 * walkW; dr += sw * .42 * walkW;
    if (pose === 'use'){ dl += Math.sin(t * 7.5) * .05 + Math.sin(t * .9) * .12; dr += Math.sin(t * 6.3 + 1) * .05 - Math.sin(t * .9) * .12; }
    arm(1, [cur.armL[0] + dl + handO, 0, cur.armL[2] + br * .015, cur.armL[3]], chestQ, 0, pose === 'open' || pose === 'use' ? -.5 : -.1);
    arm(-1, [cur.armR[0] + dr - handO, 0, cur.armR[2] + br * .015 + wave * .25, cur.armR[3]], chestQ, wave, pose === 'open' || pose === 'use' ? -.5 : pose === 'think' ? -.6 : -.1);
    // pernas: leve flexão (balanço e dança)
    const bend = .03 + Math.abs(sway) * .02 + (pose === 'dance' ? Math.abs(Math.sin(t * 6)) * .2 : 0);
    ['Left', 'Right'].forEach((L, i) => { const s = i ? -1 : 1, swing = s * sw * .48 * walkW, lift = Math.max(0, s * cw) * .75 * walkW;   // perna que avança dobra o joelho
      const upq = hips.clone().multiply(qe(-bend * (1 - walkW) - swing - lift * .35, 0, 0)); D[L + 'UpLeg'].copy(upq);
      const kq = upq.clone().multiply(qe(bend * 2 * (1 - walkW) + lift, 0, 0)); D[L + 'Leg'].copy(kq);
      const fq = hips.clone().multiply(qe(-swing * .3, 0, 0)); D[L + 'Foot'].copy(fq); if (D[L + 'ToeBase']) D[L + 'ToeBase'].copy(fq); });
    applyPose();

    // rosto
    if (t > blinkAt){ blinkT = 0; blinkAt = t + 2.2 + Math.random() * 3.5; }
    if (blinkT >= 0){ blinkT += dt; F.eyeOpen = blinkT < .07 ? 1 - blinkT / .07 : blinkT < .16 ? (blinkT - .07) / .09 : 1; if (blinkT > .16) blinkT = -1; }
    F.wide = lerp(F.wide, pose === 'listen' || pose === 'think' ? 1 : 0, k);
    F.happy = pose === 'listen' || pose === 'think' ? 0 : 1;
    F.mouth = pose === 'talk' ? Math.max(0, Math.min(1, lv * 1.3)) : 0;
    F.lookX = lerp(F.lookX, pose === 'think' ? .4 : (st.look || 0) * .5 + idleLook * .6, k);
    F.lookY = lerp(F.lookY, pose === 'think' ? -.6 : pose === 'use' ? .5 : 0, k);
    F.smile = pose === 'cheer' || pose === 'wave' ? 1.3 : pose === 'think' ? .3 : 1;
    drawFace();
    const pulse = .75 + .25 * Math.sin(t * 2.2) + lv * .6;
    halo.material.opacity = .22 + .25 * pulse;
    if (skinned) skinned.material.emissiveIntensity = .9 + .5 * pulse;
  }
  function setColor(c){ led = new THREE.Color(c); if (skinned) skinned.material.emissive.copy(led); halo.material.color.copy(led); drawName(); }
  update(0, {});
  return {root, bones, update, setColor, poses: Object.keys(P), face: F};
}
window.AION3D = {load};
})();
