// ===== CIUDAD GIGANTE CON EDIFICIOS GLB Y PEATONES =====
const BORDE = 320, PASO = 90;
// Cajas de colisión por modelo: [x0, x1, z0, z1, alto] en fracciones del modelo
const CAJAS = [
  [[.04, .93, .07, .77, .77], [.60, .83, .46, .69, .93]],
  [[.08, .92, .06, .85, .22], [.15, .84, .14, .83, .815]]
];
const peatones = [];

function prepararModelo(escenaGLB) {
  let i = 0;
  escenaGLB.traverse(o => {
    if (!o.isMesh || (o.material && o.material.map)) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    g.computeVertexNormals();
    g.computeBoundingBox();
    const b = g.boundingBox, t = b.getSize(V()), P = g.attributes.position, N = g.attributes.normal;
    const uv = new Float32Array(P.count * 2);
    for (i = 0; i < P.count; i++) {
      if (Math.abs(N.getY(i)) > 0.6) { uv[i * 2] = uv[i * 2 + 1] = 0.01; continue; }
      const porX = Math.abs(N.getZ(i)) > Math.abs(N.getX(i));
      uv[i * 2] = porX ? (P.getX(i) - b.min.x) / t.x * 3 : (P.getZ(i) - b.min.z) / t.z * 3;
      uv[i * 2 + 1] = (P.getY(i) - b.min.y) / t.y * 1.6;
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    o.geometry = g;
    o.userData.ventanas = true;
  });
  const caja3 = new THREE.Box3().setFromObject(escenaGLB);
  const centro = caja3.getCenter(V()), tam = caja3.getSize(V());
  escenaGLB.position.set(-centro.x, -caja3.min.y, -centro.z);
  return { escenaGLB, tam };
}

function construirCiudad(modelos) {
  escena.children.filter(o => o.isInstancedMesh).forEach(o => escena.remove(o));
  edificios.length = 0;
  lotes.clear();
  fachadas.forEach(m => [m.map, m.emissiveMap].forEach(t => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
  }));

  poner(cubo, asfalto, 0, -0.1, 0, 1800, 0.2, 1800);
  for (let k = 0; k <= 7; k++) {
    const c = k * PASO - 315;
    for (let t = -315; t < 315; t += 9) {
      poner(cubo, raya, c, 0.02, t, 0.3, 0.04, 4);
      poner(cubo, raya, t, 0.02, c, 4, 0.04, 0.3);
    }
  }

  for (let n = 0; n < 49; n++) {
    const cx = (n % 7) * PASO - 270, cz = Math.floor(n / 7) * PASO - 270;
    poner(cubo, acera, cx, 0.05, cz, 76, 0.1, 76);
    [[-18, -18], [-18, 18], [18, -18], [18, 18]].forEach(([dx, dz]) => {
      const tipo = Math.random() < 0.5 ? 0 : 1, m = modelos[tipo];
      const g = new THREE.Group(), copia = m.escenaGLB.clone();
      const fachada = fachadas[Math.floor(azar(0, 3))];
      copia.traverse(o => { if (o.userData.ventanas) o.material = fachada; });
      g.add(copia);
      const ancho = 32 / Math.max(m.tam.x, m.tam.z);
      g.scale.set(ancho, azar(60, 130) / m.tam.y, ancho);
      g.rotation.y = [0, Math.PI / 2, Math.PI, -Math.PI / 2][Math.floor(azar(0, 4))];
      g.position.set(cx + dx, 0, cz + dz);
      escena.add(g);
      g.updateMatrixWorld(true);
      CAJAS[tipo].forEach(([x0, x1, z0, z1, alto]) => {
        const caja3 = new THREE.Box3(
          V((x0 - 0.5) * m.tam.x, 0, (z0 - 0.5) * m.tam.z),
          V((x1 - 0.5) * m.tam.x, alto * m.tam.y, (z1 - 0.5) * m.tam.z));
        edificios.push(caja3.applyMatrix4(g.matrixWorld));
      });
    });
  }

  // Horizonte: tres filas de rascacielos fuera del mapa
  for (let fila = 0; fila < 3; fila++) {
    const d = 360 + fila * 70;
    for (let t = -d; t <= d; t += 42) [-d, d].forEach(l => {
      let h = azar(60, 130) + fila * 30;
      poner(cubo, fachadas[fila], l, h / 2, t, 32, h, 32);
      h = azar(60, 130) + fila * 30;
      poner(cubo, fachadas[(fila + 1) % 3], t, h / 2, l, 32, h, 32);
    });
  }
  lotes.forEach(({ g, m, t }) => {
    const o = new THREE.InstancedMesh(g, m, t.length);
    t.forEach((x, i) => o.setMatrixAt(i, x));
    o.frustumCulled = false;
    escena.add(o);
  });

  escena.fog.near = 150;
  escena.fog.far = 700;
  camara.far = 1200;
  camara.updateProjectionMatrix();
  p.set(45, ALT, 45);
  vel.set(0, 0, 0);
  colgado = false;
}
const tubo = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 10);
const caja = (a, b, c) => new THREE.BoxGeometry(a, b, c);
const esfera = r => new THREE.SphereGeometry(r, 12, 10);
const mat = color => new THREE.MeshLambertMaterial({ color });
const azar = (a, b) => a + Math.random() * (b - a);
const nodo = (padre, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); padre.add(g); return g; };
const pieza = (padre, geo, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); padre.add(m); return m; };
// ===== PEATONES: misma estructura que el héroe, otros colores =====
const tubo = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 10);
const caja = (a, b, c) => new THREE.BoxGeometry(a, b, c);
const esfera = r => new THREE.SphereGeometry(r, 12, 10);
const mat = color => new THREE.MeshLambertMaterial({ color });
const azar = (a, b) => a + Math.random() * (b - a);
const nodo = (padre, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); padre.add(g); return g; };
const pieza = (padre, geo, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); padre.add(m); return m; };
const GEO = {
  torso: tubo(0.46, 0.32, 1), cadera: caja(0.6, 0.3, 0.4), cabeza: esfera(0.36),
  pelo: new THREE.SphereGeometry(0.39, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
  brazo: tubo(0.14, 0.1, 1.1), pierna: tubo(0.18, 0.12, 1.4), zapato: caja(0.3, 0.24, 0.55)
};
const CAMISETAS = [0x2f6fe0, 0x2fa84f, 0xd93a3a, 0xf2f2f2, 0xffd21f].map(mat);
const PANTALONES = [0x26304a, 0x5a4a3a, 0x77797f, 0x1d1d22, 0x3b5b7a].map(mat);
const uno = lista => lista[Math.floor(azar(0, lista.length))];

function crearPeaton() {
  const g = nodo(escena), c = nodo(g, 0, 0.84), ropa = uno(CAMISETAS), bajo = uno(PANTALONES);
  pieza(c, GEO.torso, ropa, 0, 0.32).scale.z = 0.65;
  pieza(c, GEO.cadera, bajo, 0, -0.3);
  pieza(c, GEO.cabeza, piel, 0, 1.25);
  pieza(c, GEO.pelo, uno([pelo, oscuro]), 0, 1.28, 0.03).rotation.x = 0.5;
  const miembro = (x, y, geo, m, largo) => {
    const a = nodo(c, x, y);
    pieza(a, geo, m, 0, -largo / 2);
    return a;
  };
  const brazos = [-0.52, 0.52].map(x => miembro(x, 0.68, GEO.brazo, ropa, 1.1));
  const piernas = [-0.2, 0.2].map(x => miembro(x, -0.38, GEO.pierna, bajo, 1.4));
  piernas.forEach(a => pieza(a, GEO.zapato, blanco, 0, -1.48, -0.12));
  return { g, brazos, piernas };
}

for (let i = 0; i < 30; i++) {
  const cx = Math.floor(azar(1, 6)) * PASO - 270, cz = Math.floor(azar(1, 6)) * PASO - 270;
  peatones.push(Object.assign(crearPeaton(), {
    cx, cz, enX: i % 2 === 0, lado: uno([-36, 36]), t: azar(-34, 34),
    sentido: uno([-1, 1]), v: azar(2.5, 4.5), fase: azar(0, 6)
  }));
}

function moverPeatones(dt) {
  for (const q of peatones) {
    q.t += q.sentido * q.v * dt;
    if (Math.abs(q.t) > 34) { q.t = Math.sign(q.t) * 34; q.sentido *= -1; }
    const x = q.cx + (q.enX ? q.t : q.lado), z = q.cz + (q.enX ? q.lado : q.t);
    q.g.visible = Math.hypot(x - p.x, z - p.z) < 130;
    if (!q.g.visible) continue;
    q.g.position.set(x, ALT + 0.1, z);
    q.g.rotation.y = q.enX ? -q.sentido * Math.PI / 2 : (q.sentido > 0 ? Math.PI : 0);
    q.fase += q.v * dt * 1.8;
    const s = Math.sin(q.fase) * 0.6;
    q.piernas[0].rotation.x = s;
    q.piernas[1].rotation.x = -s;
    q.brazos[0].rotation.x = -s;
    q.brazos[1].rotation.x = s;
  }
}
const dibujarCiudadBase = dibujar;
dibujar = function (dt) { moverPeatones(dt); dibujarCiudadBase(dt); };

// ===== TELARAÑA Y FÍSICA PARA LA CIUDAD NUEVA =====
apuntar = function () {
  camara.updateMatrixWorld();
  rayo.origin.copy(camara.position);
  camara.getWorldDirection(rayo.direction);
  let min = Infinity;
  for (const b of edificios) {
    if (!rayo.intersectBox(b, tmp)) continue;
    const d = tmp.distanceTo(camara.position);
    if (d < min && tmp.distanceTo(p) < 95) { min = d; punto.copy(tmp); }
  }
  return min < Infinity;
};

actualizar = function (dt) {
  const a = (teclas.has("KeyW") ? 1 : 0) - (teclas.has("KeyS") ? 1 : 0) - joy.y;
  const l = (teclas.has("KeyD") ? 1 : 0) - (teclas.has("KeyA") ? 1 : 0) + joy.x;
  const n = Math.max(1, Math.hypot(a, l)), sy = Math.sin(yaw), cy = Math.cos(yaw);
  const mx = (cy * l - sy * a) / n, mz = (-cy * a - sy * l) / n;
  if (suelo && !colgado) {
    const k = suave(10, dt);
    vel.x += (mx * 16 - vel.x) * k;
    vel.z += (mz * 16 - vel.z) * k;
  } else {
    const f = colgado ? 18 : 9;
    vel.x += mx * f * dt;
    vel.z += mz * f * dt;
  }
  vel.y -= 40 * dt;
  if (colgado) vel.multiplyScalar(1 + 0.25 * dt);
  vel.clampLength(0, 55);
  const antesY = p.y;
  p.addScaledVector(vel, dt);
  if (colgado) {
    const ideal = Math.max(6, ancla.y - 3);
    if (largo > ideal) largo = Math.max(ideal, largo - 18 * dt);
    dir.subVectors(p, ancla);
    const d = dir.length();
    if (d > largo) {
      dir.divideScalar(d);
      p.copy(ancla).addScaledVector(dir, largo);
      const fuera = vel.dot(dir);
      if (fuera > 0) vel.addScaledVector(dir, -fuera);
    }
  }
  suelo = p.y <= ALT;
  if (suelo) { p.y = ALT; vel.y = Math.max(0, vel.y); }
  for (const { min, max } of edificios) {
    const x1 = min.x - 0.7, x2 = max.x + 0.7, z1 = min.z - 0.7, z2 = max.z + 0.7;
    if (p.x <= x1 || p.x >= x2 || p.z <= z1 || p.z >= z2 || p.y - ALT >= max.y) continue;
    if (antesY - ALT >= max.y - 0.05) {
      p.y = max.y + ALT;
      vel.y = Math.max(0, vel.y);
      suelo = true;
    } else if (Math.min(p.x - x1, x2 - p.x) < Math.min(p.z - z1, z2 - p.z)) {
      p.x = p.x - x1 < x2 - p.x ? x1 : x2;
      vel.x = 0;
    } else {
      p.z = p.z - z1 < z2 - p.z ? z1 : z2;
      vel.z = 0;
    }
  }
  p.x = clamp(p.x, -BORDE, BORDE);
  p.z = clamp(p.z, -BORDE, BORDE);
};

// ===== CARGA DE LOS MODELOS (una sola vez) =====
const lector = new THREE.GLTFLoader();
const cargar = url => new Promise((ok, mal) => lector.load(url, g => ok(prepararModelo(g.scene)), undefined, mal));
const listo = urls => Promise.all(urls.map(cargar)).then(construirCiudad);

listo(["edificio1.glb", "edificio2.glb"]).catch(() => {
  const b = document.createElement("label");
  b.textContent = "🏙️ Elegir los 2 edificios (.glb)";
  b.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);top:32%;z-index:11;background:#fff;color:#202a5c;padding:14px 20px;border-radius:30px;font:800 15px sans-serif;white-space:nowrap";
  const e = document.createElement("input");
  e.type = "file";
  e.accept = ".glb";
  e.multiple = true;
  e.style.display = "none";
  b.appendChild(e);
  document.body.appendChild(b);
  e.onchange = () => {
    const f = [...e.files].sort((a, c) => a.name.localeCompare(c.name));
    if (f.length !== 2) { b.firstChild.textContent = "Selecciona los 2 a la vez"; return; }
    listo(f.map(x => URL.createObjectURL(x))).then(() => b.remove());
  };
});
