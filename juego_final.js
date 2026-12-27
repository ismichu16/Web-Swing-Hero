javascript
const $ = id => document.getElementById(id);
const canvas = $("juego"), lienzoViento = $("viento");
const ctx = lienzoViento.getContext("2d");

// ===== CONFIGURACIÓN =====
const GRAVEDAD = 52, VEL_MIN = 22, VEL_MAX = 48, EMPUJE = 10, IMPULSO = 1.12, ALCANCE = 65;
const FOV_BASE = 68, FOV_EXTRA = 28;

// ===== ESCENA =====
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
const escena = new THREE.Scene();
escena.background = new THREE.Color(0x6fb2ff);
escena.fog = new THREE.Fog(0xb5d2f2, 140, 650);

const camara = new THREE.PerspectiveCamera(FOV_BASE, 1, 0.5, 1100);
escena.add(new THREE.HemisphereLight(0xffffff, 0x54608f, 0.95));
const sol = new THREE.DirectionalLight(0xffe2b0, 0.85);
sol.position.set(40, 120, 50);
escena.add(sol);

// Utilidades
const mat = color => new THREE.MeshLambertMaterial({ color });
const luz = color => new THREE.MeshBasicMaterial({ color });
const azar = (a, b) => a + Math.random() * (b - a);
const limitar = x => Math.max(0, Math.min(1, x));
const suavizar = (r, dt) => 1 - Math.exp(-r * dt);
const caja = (a, b, c) => new THREE.BoxGeometry(a, b, c);
const esfera = r => new THREE.SphereGeometry(r, 12, 10);
const tubo = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 10);

function nodo(padre, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  padre.add(g);
  return g;
}
function pieza(padre, geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  padre.add(m);
  return m;
}

// ===== CREAR PERSONAJE (HÉROE Y PEATONES) =====
function construirPersona(cTraje, cPantalon, cDetalle, conOjosHeroe = false) {
  const raiz = nodo(escena);
  const cuerpo = nodo(raiz);
  const piel = mat(0xc98a62), negro = mat(0x161722), blanco = mat(0xf7f7f7);

  function extremidad(x, y, largo, r, m) {
    const a = nodo(cuerpo, x, y);
    pieza(a, esfera(r), m);
    pieza(a, tubo(r, r * 0.8, largo), m, 0, -largo / 2);
    const b = nodo(a, 0, -largo);
    pieza(b, esfera(r * 0.85), m);
    pieza(b, tubo(r * 0.8, r * 0.65, largo), m, 0, -largo / 2);
    return { a, b, punta: nodo(b, 0, -largo) };
  }

  pieza(cuerpo, tubo(0.46, 0.32, 1), cTraje, 0, 0.32).scale.z = 0.65;
  pieza(cuerpo, caja(0.6, 0.3, 0.4), cPantalon, 0, -0.3);
  pieza(cuerpo, tubo(0.22, 0.26, 0.2), cDetalle, 0, 0.9);

  if (conOjosHeroe) {
    pieza(cuerpo, caja(0.32, 0.38, 0.68), cDetalle, 0, 0.38, 0);
    pieza(cuerpo, esfera(0.37), negro, 0, 1.25);
    const ojoI = pieza(cuerpo, caja(0.14, 0.08, 0.06), blanco, -0.13, 1.27, -0.34);
    const ojoD = pieza(cuerpo, caja(0.14, 0.08, 0.06), blanco, 0.13, 1.27, -0.34);
    ojoI.rotation.z = -0.25;
    ojoD.rotation.z = 0.25;
  } else {
    pieza(cuerpo, esfera(0.36), piel, 0, 1.25);
    pieza(cuerpo, new THREE.SphereGeometry(0.39, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), negro, 0, 1.28, 0.03).rotation.x = 0.5;
  }

  const brazoD = extremidad(0.52, 0.68, 0.55, 0.14, cTraje);
  const brazoI = extremidad(-0.52, 0.68, 0.55, 0.14, cTraje);
  [brazoD, brazoI].forEach(b => pieza(b.punta, esfera(0.13), conOjosHeroe ? cDetalle : piel, 0, -0.1));

  const piernaD = extremidad(0.2, -0.38, 0.7, 0.18, cPantalon);
  const piernaI = extremidad(-0.2, -0.38, 0.7, 0.18, cPantalon);
  [piernaD, piernaI].forEach(p => pieza(p.punta, caja(0.3, 0.24, 0.55), conOjosHeroe ? cDetalle : blanco, 0, -0.08, -0.12));

  return { raiz, cuerpo, brazoD, brazoI, piernaD, piernaI };
}

const heroe = construirPersona(mat(0x161722), mat(0x161722), mat(0xe11d48), true);

// Telaraña y mira de enganche
const cuerda = new THREE.Mesh(tubo(0.07, 0.07, 1), luz(0xffffff));
cuerda.visible = false;
escena.add(cuerda);

const mira = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.15, 8, 24), luz(0x00ffc8));
mira.visible = false;
escena.add(mira);

// ===== CIUDAD GIGANTE CON EDIFICIOS .GLB + AZOTEAS =====
const cajasEdificios = [];
const mallasEnganche = [];

// Suelo infinito base
const suelo = new THREE.Mesh(caja(2400, 1, 2400), mat(0x2b2e3a));
suelo.position.y = -0.5;
escena.add(suelo);

// Calles y aceras
const matAcera = mat(0x9a9ca8), matRaya = luz(0xfacc15);
for (let z = 60; z > -1400; z -= 60) {
  const aceraI = new THREE.Mesh(caja(14, 0.3, 60), matAcera);
  aceraI.position.set(-16, 0.15, z);
  const aceraD = new THREE.Mesh(caja(14, 0.3, 60), matAcera);
  aceraD.position.set(16, 0.15, z);
  const raya = new THREE.Mesh(caja(0.35, 0.12, 18), matRaya);
  raya.position.set(0, 0.05, z);
  escena.add(aceraI, aceraD, raya);
}

// Edificios de respaldo inmediatos (para que haya ciudad desde el segundo 0)
const matEdifRespaldo = [mat(0x35467a), mat(0x2f6d7e), mat(0x4a5568)];
const grupoRespaldo = nodo(escena);

function crearBloqueRespaldo(x, z, w, h, d) {
  const m = new THREE.Mesh(caja(w, h, d), matEdifRespaldo[Math.floor(azar(0, 3))]);
  m.position.set(x, h / 2, z);
  grupoRespaldo.add(m);
  mallasEnganche.push(m);
  cajasEdificios.push(new THREE.Box3().setFromObject(m));
}

for (let z = 40; z > -1300; z -= 42) {
  [-1, 1].forEach(lado => {
    crearBloqueRespaldo(lado * 34, z, 22, azar(65, 125), 34);
    crearBloqueRespaldo(lado * 68, z + 10, 26, azar(80, 140), 38);
  });
}

// Cargar tus modelos edificio1.glb y edificio2.glb y reemplazar los de respaldo
if (THREE.GLTFLoader) {
  const loader = new THREE.GLTFLoader();
  Promise.all([
    new Promise(res => loader.load("edificio1.glb", g => res(g.scene), undefined, () => res(null))),
    new Promise(res => loader.load("edificio2.glb", g => res(g.scene), undefined, () => res(null)))
  ]).then(modelos => {
    const validos = modelos.filter(Boolean);
    if (!validos.length) return;

    // Normalizar escala base de cada modelo
    const plantillas = validos.map(m => {
      const box = new THREE.Box3().setFromObject(m);
      const size = new THREE.Vector3();
      box.getSize(size);
      const centro = new THREE.Vector3();
      box.getCenter(centro);
      m.position.sub(new THREE.Vector3(centro.x, box.min.y, centro.z));
      const wrap = new THREE.Group();
      wrap.add(m);
      return { wrap, w: Math.max(size.x, 1), h: Math.max(size.y, 1), d: Math.max(size.z, 1) };
    });

    // Limpiar bloques de respaldo y colocar rascacielos .glb gigantes
    escena.remove(grupoRespaldo);
    cajasEdificios.length = 0;
    mallasEnganche.length = 0;

    const giros = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    for (let z = 40; z > -1300; z -= 45) {
      [-1, 1].forEach(lado => {
        [35, 72].forEach(distX => {
          const p = plantillas[Math.floor(azar(0, plantillas.length))];
          const clon = p.wrap.clone();
          const altObj = azar(70, 130);
          const anchoObj = 24;
          clon.scale.set(anchoObj / p.w, altObj / p.h, anchoObj / p.d);
          clon.rotation.y = giros[Math.floor(azar(0, 4))];
          clon.position.set(lado * distX, 0, z + azar(-4, 4));
          escena.add(clon);

          const cajaCol = new THREE.Box3().setFromObject(clon);
          cajasEdificios.push(cajaCol);

          // Proxy invisible exacto para enganche rápido con Raycaster
          const sz = new THREE.Vector3(), ct = new THREE.Vector3();
          cajaCol.getSize(sz);
          cajaCol.getCenter(ct);
          const proxy = new THREE.Mesh(caja(sz.x, sz.y, sz.z), mat(0x000000));
          proxy.position.copy(ct);
          proxy.visible = false;
          escena.add(proxy);
          mallasEnganche.push(proxy);
        });
      });
    }
  });
}

// ===== PEATONES CAMINANDO POR LAS ACERAS =====
const coloresRopa = [0x2f6fe0, 0x2fa84f, 0xd93a3a, 0xf2f2f2, 0xffd21f, 0x9b5de5];
const coloresPant = [0x26304a, 0x5a4a3a, 0x1d1d22, 0x3b5b7a];
const peatones = [];

for (let i = 0; i < 32; i++) {
  const c1 = mat(coloresRopa[i % coloresRopa.length]);
  const c2 = mat(coloresPant[i % coloresPant.length]);
  const p = construirPersona(c1, c2, c1, false);
  const lado = i % 2 === 0 ? -1 : 1;
  const x = lado * azar(11, 19);
  const z = azar(20, -900);
  p.raiz.position.set(x, 1.5, z);
  const dir = Math.random() > 0.5 ? 1 : -1;
  p.raiz.rotation.y = dir > 0 ? Math.PI : 0;
  peatones.push({ obj: p, dir, vel: azar(2.2, 4.2), fase: azar(0, 6) });
}

// ===== ESTADO Y CONTROLES =====
let pos = new THREE.Vector3(0, 45, 0);
let vel = new THREE.Vector3(0, 0, -24);
let puntoAnclaje = null, largoCuerda = 0;
let jugando = false, pausado = false, record = Number(localStorage.getItem("swing_open_rec") || 0);

const raycaster = new THREE.Raycaster();
const muneca = new THREE.Vector3(), dirTmp = new THREE.Vector3(), arriba = new THREE.Vector3(0, 1, 0);

function actualizarMarcador() {
  const m = Math.max(0, Math.floor(-pos.z));
  if (m > record) {
    record = m;
    localStorage.setItem("swing_open_rec", record);
  }
  if ($("metros")) $("metros").textContent = m + " m";
  if ($("record")) $("record").textContent = "Récord: " + record + " m";
}

function buscarPuntoEnganche() {
  raycaster.setFromCamera(new THREE.Vector2(0, 0.15), camara);
  raycaster.far = ALCANCE;
  const hits = raycaster.intersectObjects(mallasEnganche, false);
  if (hits.length > 0 && hits[0].point.y > pos.y + 2) {
    return hits[0].point.clone();
  }
  // Si no apunta directo, busca el edificio más cercano por delante y arriba
  let mejor = null, minD = ALCANCE;
  for (const b of cajasEdificios) {
    if (b.max.z > pos.z - 5 || b.min.z < pos.z - ALCANCE) continue;
    const px = THREE.MathUtils.clamp(pos.x, b.min.x, b.max.x);
    const py = Math.min(b.max.y - 2, Math.max(pos.y + 12, b.min.y + 15));
    const pz = THREE.MathUtils.clamp(pos.z - 15, b.min.z, b.max.z);
    const cand = new THREE.Vector3(px, py, pz);
    const d = pos.distanceTo(cand);
    if (d < minD) { minD = d; mejor = cand; }
  }
  return mejor;
}

function lanzarTelarana() {
  if (!jugando || pausado) return;
  if ($("ayuda")) $("ayuda").classList.add("oculto");
  const pt = buscarPuntoEnganche();
  if (!pt) {
Usa el código con precaución.
// Si está en el suelo o azotea sin anclaje, da un gran salto de parkour
if (vel.y >= -1 && vel.y <= 1) {
vel.y = 26;
vel.z = Math.min(vel.z, -24);
}
return;
}
puntoAnclaje = pt;
largoCuerda = Math.max(12, pos.distanceTo(pt) * 0.92);
if (vel.length() < VEL_MIN) {
vel.z = -VEL_MIN;
}
}
function soltarTelarana() {
if (!puntoAnclaje) return;
puntoAnclaje = null;
vel.y += 6;
vel.multiplyScalar(IMPULSO);
}
function reiniciar() {
pos.set(0, 55, 0);
vel.set(0, 0, -25);
puntoAnclaje = null;
if ($("fin")) $("fin").classList.add("oculto");
if ($("ayuda")) $("ayuda").classList.remove("oculto");
}
// Botones UI
if ($("inicio")) $("inicio").addEventListener("click", () => {
$("inicio").classList.add("oculto");
if ($("pausa")) $("pausa").classList.remove("oculto");
jugando = true;
reiniciar();
});
if ($("pausa")) $("pausa").addEventListener("click", e => {
e.stopPropagation();
pausado = !pausado;
if ($("enPausa")) $("enPausa").classList.toggle("oculto", !pausado);
if ($("pausado")) $("pausado").classList.toggle("oculto", !pausado);
});
if ($("enPausa")) $("enPausa").addEventListener("click", () => {
pausado = false;
$("enPausa").classList.add("oculto");
});
if ($("reiniciar")) $("reiniciar").addEventListener("click", reiniciar);
window.addEventListener("pointerdown", e => {
if (e.target.closest("button") || e.target.closest(".pantalla")) return;
lanzarTelarana();
});
window.addEventListener("pointerup", soltarTelarana);
// ===== BUCLE PRINCIPAL =====
function redimensionar() {
const w = window.innerWidth, h = window.innerHeight;
renderer.setSize(w, h);
camara.aspect = w / h;
camara.updateProjectionMatrix();
lienzoViento.width = w;
lienzoViento.height = h;
}
window.addEventListener("resize", redimensionar);
redimensionar();
let ultimo = performance.now();
function bucle(ahora) {
requestAnimationFrame(bucle);
const dt = Math.min((ahora - ultimo) / 1000, 0.05);
ultimo = ahora;
// Animar peatones en las aceras
peatones.forEach(pt => {
pt.obj.raiz.position.z += pt.dir * pt.vel * dt;
if (pt.obj.raiz.position.z > pos.z + 60) pt.obj.raiz.position.z = pos.z - 550;
if (pt.obj.raiz.position.z < pos.z - 600) pt.obj.raiz.position.z = pos.z + 40;
const paso = Math.sin(ahora * 0.008 + pt.fase) * 0.5;
pt.obj.piernaD.a.rotation.x = paso;
pt.obj.piernaI.a.rotation.x = -paso;
pt.obj.brazoD.a.rotation.x = -paso * 0.7;
pt.obj.brazoI.a.rotation.x = paso * 0.7;
});
if (jugando && !pausado) {
vel.y -= GRAVEDAD * dt;
if (puntoAnclaje) {
vel.z -= EMPUJE * dt;
vel.x += (puntoAnclaje.x - pos.x) * 1.4 * dt;
pos.addScaledVector(vel, dt);
const dif = dirTmp.subVectors(pos, puntoAnclaje);
const d = dif.length();
if (d > largoCuerda) {
dif.normalize();
pos.copy(puntoAnclaje).addScaledVector(dif, largoCuerda);
const vr = vel.dot(dif);
if (vr > 0) vel.addScaledVector(dif, -vr);
}
heroe.brazoD.a.rotation.x = Math.PI * 0.85;
heroe.piernaD.a.rotation.x = 0.6;
heroe.piernaI.a.rotation.x = -0.3;
} else {
pos.addScaledVector(vel, dt);
heroe.brazoD.a.rotation.x = -0.5;
heroe.piernaD.a.rotation.x = 0.3;
heroe.piernaI.a.rotation.x = -0.2;
}
// Colisión con suelo y AZOTEAS de edificios
let pisoActual = 1.5;
for (const b of cajasEdificios) {
if (pos.x > b.min.x - 0.6 && pos.x < b.max.x + 0.6 && pos.z > b.min.z - 0.6 && pos.z < b.max.z + 0.6) {
if (pos.y >= b.max.y - 1.5) {
// Aterrizar y correr encima de la azotea
pisoActual = Math.max(pisoActual, b.max.y + 1.5);
} else {
// Deslizar por la pared lateral sin atravesar
pos.x = pos.x < 0 ? b.max.x + 0.8 : b.min.x - 0.8;
vel.x = 0;
}
}
}
if (pos.y <= pisoActual) {
pos.y = pisoActual;
vel.y = 0;
vel.z = THREE.MathUtils.lerp(vel.z, -24, 3 * dt);
vel.x = THREE.MathUtils.lerp(vel.x, 0, 5 * dt);
// Animación de carrera por calle o azotea
const run = Math.sin(ahora * 0.018) * 0.75;
heroe.piernaD.a.rotation.x = run;
heroe.piernaI.a.rotation.x = -run;
heroe.brazoI.a.rotation.x = run * 0.8;
}
if (vel.length() > VEL_MAX) vel.setLength(VEL_MAX);
actualizarMarcador();
}
heroe.raiz.position.copy(pos);
heroe.cuerpo.rotation.z = THREE.MathUtils.clamp(-vel.x * 0.025, -0.35, 0.35);
// Dibujar telaraña o mira
if (puntoAnclaje) {
heroe.brazoD.punta.getWorldPosition(muneca);
cuerda.visible = true;
cuerda.position.copy(muneca).lerp(puntoAnclaje, 0.5);
cuerda.scale.set(1, muneca.distanceTo(puntoAnclaje), 1);
cuerda.quaternion.setFromUnitVectors(arriba, dirTmp.subVectors(puntoAnclaje, muneca).normalize());
mira.visible = false;
} else {
cuerda.visible = false;
const cand = jugando ? buscarPuntoEnganche() : null;
mira.visible = Boolean(cand);
if (cand) {
mira.position.copy(cand);
mira.lookAt(camara.position);
}
}
// Cámara dinámica
const fuerza = limitar((vel.length() - VEL_MIN) / (VEL_MAX - VEL_MIN));
camara.fov += (FOV_BASE + FOV_EXTRA * fuerza - camara.fov) * suavizar(6, dt);
camara.updateProjectionMatrix();
camara.position.lerp(new THREE.Vector3(pos.x * 0.65, pos.y + 3.2, pos.z + 12), 0.16);
camara.lookAt(pos.x * 0.8, pos.y + 2.2, pos.z - 22);
renderer.render(escena, camara);
}
requestAnimationFrame(bucle);