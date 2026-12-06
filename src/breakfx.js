// Animazioni di rottura dei mezzi (circa 1 secondo, non fermano la gara):
// auto e moto si spezzano per il lungo e le due metà si aprono; i mezzi leggeri vanno in pezzi.
import * as THREE from 'three';

const DUR = 1.0;
const list = [];

// toglie il pilota dal modello (chi guidava continua sul mezzo nuovo)
function hideRider(g) { g.traverse((o) => { if (o !== g && (o.userData.legs || o === g.userData.rider)) o.visible = false; }); }

// mesh: il modello del mezzo appena distrutto (viene usato e poi tolto dalla scena)
// onDone(): chiamata a fine animazione (per mettere il rottame fermo)
export function spawnBreak(scene, mesh, kind, x, z, h, vx, vz, onDone) {
  hideRider(mesh);
  mesh.visible = true;
  scene.remove(mesh);
  const fx = { t: 0, parts: [], onDone, scene };
  if (kind === 'car' || kind === 'moto') {
    // due metà: copie del modello schiacciate a metà larghezza, che si aprono verso i lati
    const ref = mesh.clone(); ref.position.set(0, 0, 0); ref.rotation.set(0, 0, 0); ref.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(ref);
    const W = Math.max(0.4, Math.min(2.6, box.max.x - box.min.x)) || 1.9;
    for (const side of [-1, 1]) {
      const holder = new THREE.Group();
      holder.position.set(x, 0, z); holder.rotation.y = -h;
      const half = mesh.clone();
      half.position.set(side * W / 4, 0, 0); half.rotation.set(0, 0, 0); half.scale.set(0.5, 1, 1);
      const pivot = new THREE.Group(); pivot.position.x = side * W / 2; half.position.x -= side * W / 2; pivot.add(half);
      holder.add(pivot); scene.add(holder);
      fx.parts.push({ obj: holder, pivot, side, kind: 'half', vx: vx * 0.5, vz: vz * 0.5, open: kind === 'car' ? 0.9 : 1.4, push: kind === 'car' ? 1.3 : 0.8, base: side * W / 2 });
    }
  } else {
    // in pezzi: ogni parte del modello vola via ruotando
    const holder = new THREE.Group(); holder.position.set(x, 0, z); holder.rotation.y = -h; scene.add(holder);
    const pieces = [];
    mesh.traverse((o) => { if (o.isMesh && o.visible) pieces.push(o); });
    for (const o of pieces) {
      const p = o.clone(); o.getWorldPosition(p.position); mesh.worldToLocal(p.position);
      holder.add(p);
      const a = Math.random() * Math.PI * 2;
      fx.parts.push({ obj: p, kind: 'piece', vx: Math.cos(a) * (2 + Math.random() * 3), vy: 3 + Math.random() * 3, vz: Math.sin(a) * (2 + Math.random() * 3), sx: (Math.random() - 0.5) * 12, sz: (Math.random() - 0.5) * 12 });
    }
    fx.holder = holder;
  }
  list.push(fx);
}

export function updateBreaks(dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const fx = list[i];
    fx.t += dt;
    const k = Math.min(1, fx.t / DUR), ease = 1 - (1 - k) * (1 - k);
    for (const p of fx.parts) {
      if (p.kind === 'half') {
        // scivola un po' in avanti e le due metà si aprono ruotando verso l'esterno
        p.obj.position.x += p.vx * dt; p.obj.position.z += p.vz * dt;
        p.vx *= Math.exp(-3 * dt); p.vz *= Math.exp(-3 * dt);
        p.pivot.rotation.z = -p.side * p.open * ease;
        p.pivot.position.x = p.base + p.side * p.push * ease;
      } else {
        p.vy -= 18 * dt;
        p.obj.position.x += p.vx * dt; p.obj.position.y = Math.max(0.05, p.obj.position.y + p.vy * dt); p.obj.position.z += p.vz * dt;
        if (p.obj.position.y <= 0.05) { p.vx *= 0.8; p.vz *= 0.8; p.vy = Math.abs(p.vy) * 0.3; }
        p.obj.rotation.x += p.sx * dt; p.obj.rotation.z += p.sz * dt;
        if (k > 0.7) p.obj.scale.setScalar(Math.max(0.01, 1 - (k - 0.7) / 0.3));
      }
    }
    if (fx.t >= DUR) {
      for (const p of fx.parts) fx.scene.remove(p.obj);
      if (fx.holder) fx.scene.remove(fx.holder);
      list.splice(i, 1);
      if (fx.onDone) fx.onDone();
    }
  }
}
export function clearBreaks() {
  for (const fx of list) { for (const p of fx.parts) fx.scene.remove(p.obj); if (fx.holder) fx.scene.remove(fx.holder); }
  list.length = 0;
}
