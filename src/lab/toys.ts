import * as CANNON from "cannon-es";
import {
  NeutralToneMapping, CapsuleGeometry, Color, DirectionalLight, Group, Mesh, MeshPhysicalMaterial, PCFShadowMap, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, SphereGeometry, TorusGeometry, Vector3, type BufferGeometry, type Object3D,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { TextGeometry } from "three/addons/geometries/TextGeometry.js";
import { Font } from "three/addons/loaders/FontLoader.js";
import balloonFont from "./balloon-font.json";
import { makeRenderer, run, trackPointer, type Ctx, type Option } from "./shared";

const COLORS = ["#ffd60a", "#fff4e6", "#2b2bff", "#ff5a1f", "#12d18e", "#170b1a", "#b48cff"];

export default async function toys({ host, still, say }: Ctx): Promise<Option> {
  const font = new Font(balloonFont as unknown as ConstructorParameters<typeof Font>[0]);
  const renderer = makeRenderer(host, 2);
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), cam = new PerspectiveCamera(28, 1, 0.1, 80);
  const pm = new PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.55;
  const sun = new DirectionalLight("#ffffff", 2.1); sun.position.set(-4, 11, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0006;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -6 });
  scene.add(sun);
  const floor = new Mesh(new PlaneGeometry(60, 40), new ShadowMaterial({ opacity: 0.3, color: "#5a0030" }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -15, 0) });
  world.allowSleep = true; world.defaultContactMaterial.restitution = 0.42; world.defaultContactMaterial.friction = 0.35;
  (world.solver as CANNON.GSSolver).iterations = 12;
  const plane = (x: number, y: number, z: number, ax: number, ay: number) => {
    const b = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
    b.position.set(x, y, z); b.quaternion.setFromEuler(ax, ay, 0); world.addBody(b); return b;
  };
  plane(0, 0, 0, -Math.PI / 2, 0); plane(0, 0, -1.6, 0, 0); plane(0, 0, 1.9, Math.PI, 0);
  const left = plane(-6, 0, 0, 0, Math.PI / 2), right = plane(6, 0, 0, 0, -Math.PI / 2);

  const items: { mesh: Object3D; body: CANNON.Body }[] = [];
  const mats = COLORS.map((c) => new MeshPhysicalMaterial({ color: new Color(c), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, metalness: 0 }));
  const add = (mesh: Object3D, body: CANNON.Body, x: number, y: number, z = 0) => {
    mesh.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    body.position.set(x, y, z); body.linearDamping = 0.08; body.angularDamping = 0.18;
    body.sleepSpeedLimit = 0.25;
    scene.add(mesh); world.addBody(body); items.push({ mesh, body });
  };
  const phone = host.clientWidth < 720, S = phone ? 0.62 : 1;
  const geos = new Map<string, BufferGeometry>();
  const letter = (ch: string, i: number, x: number, y: number) => {
    let g = geos.get(ch);
    if (!g) {
      g = new TextGeometry(ch, { font, size: 1.5 * S, depth: 0.42 * S, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.15 * S, bevelSize: 0.065 * S, bevelSegments: 9 });
      g.center(); g.computeBoundingBox(); geos.set(ch, g);
    }
    const s = g.boundingBox!.getSize(new Vector3());
    const body = new CANNON.Body({ mass: 1.6 * S, shape: new CANNON.Box(new CANNON.Vec3(s.x / 2, s.y / 2, s.z / 2)) });
    // Letters only spin in the plane facing you, so the name stays readable.
    body.angularFactor.set(0, 0, 1); body.linearFactor.set(1, 1, 0);
    body.quaternion.setFromEuler(0, 0, (Math.random() - 0.5) * 0.12);
    add(new Mesh(g, mats[i % mats.length]), body, x, y);
  };
  const ball = new SphereGeometry(1, 40, 28), halfBall = new SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  const legG = new CapsuleGeometry(0.07, 0.42, 4, 10);
  const red = new MeshPhysicalMaterial({ color: "#ff1f3d", roughness: 0.15, clearcoat: 1 }), black = mats[5], white = mats[1];
  const ladybird = (r: number, x: number, y: number, z = 0) => {
    const g = new Group();
    const part = (geo: BufferGeometry, m: MeshPhysicalMaterial, p: number[], s: number[], rot = [0, 0, 0]) => {
      const o = new Mesh(geo, m); o.position.set(p[0], p[1], p[2]); o.scale.set(s[0], s[1], s[2]); o.rotation.set(rot[0], rot[1], rot[2]); g.add(o);
    };
    part(halfBall, red, [0, -0.1, 0], [1, 0.95, 1.05]); part(ball, black, [0, -0.12, 0], [0.96, 0.3, 1]);
    part(ball, black, [0, 0.05, 0.92], [0.56, 0.48, 0.42]); part(ball, black, [0, 0.3, 0], [0.03, 0.57, 0.92]);
    for (const s of [-1, 1]) {
      part(ball, white, [s * 0.27, 0.22, 1.2], [0.17, 0.17, 0.13]); part(ball, black, [s * 0.27, 0.23, 1.31], [0.08, 0.08, 0.05]);
      for (const [px, py, pz] of [[0.5, 0.62, 0.35], [0.66, 0.42, -0.35], [0.3, 0.62, -0.62]]) part(ball, black, [s * px, py, pz], [0.2, 0.13, 0.2], [0, 0, -s * 0.7]);
      for (const z2 of [-0.5, 0, 0.5]) part(legG, black, [s * 0.98, -0.25, z2], [1, 1, 1], [0, 0, s * 1.05]);
    }
    g.scale.setScalar(r);
    const body = new CANNON.Body({ mass: 1.4 * r, shape: new CANNON.Sphere(r * 0.98) });
    add(g, body, x, y, z); return body;
  };
  const torus = new TorusGeometry(0.42 * S, 0.2 * S, 20, 40);

  let half = 5;
  const fit = (w: number, h: number) => {
    cam.aspect = w / h;
    const d = phone ? 15 : 15.5;
    cam.position.set(0, 4.1, d); cam.lookAt(0, phone ? 0.2 : 0.75, 0); cam.updateProjectionMatrix();
    half = Math.tan((28 * Math.PI) / 360) * (d - 1) * cam.aspect * 0.97;
    left.position.x = -half; right.position.x = half;
  };
  fit(host.clientWidth, host.clientHeight);
  const span = Math.min(half - 0.8, 7);
  // JOSHI lands first, then VAIDEHI on top of it.
  const row = (word: string, gap: number, y: number, tint: number) => {
    let x = -((word.length - 1) / 2) * gap;
    for (const [i, c] of [...word].entries()) { letter(c, i + tint, x, y + i * 0.35); x += gap; }
  };
  row("JOSHI", 1.92 * S, 1.2, 3); row("VAIDEHI", 1.36 * S, 5, 0);
  for (let i = 0; i < (phone ? 5 : 11); i++) {
    const x = (i % 2 ? 1 : -1) * (0.72 + Math.random() * 0.25) * span, y = 9 + i * 0.8;
    if (i % 3 === 0) ladybird(0.5 * S, x, y);
    else if (i % 3 === 1) { const r = (0.34 + Math.random() * 0.26) * S; const m = new Mesh(ball, mats[(i * 2) % mats.length]); m.scale.setScalar(r); add(m, new CANNON.Body({ mass: r * 1.2, shape: new CANNON.Sphere(r) }), x, y); }
    else add(new Mesh(torus, mats[(i + 1) % mats.length]), new CANNON.Body({ mass: 0.8, shape: new CANNON.Cylinder(0.62 * S, 0.62 * S, 0.4 * S, 14), }), x, y);
  }
  // Cylinders stand along Y in the physics world and tori face Z, so turn the mesh to match.
  torus.rotateX(Math.PI / 2);

  const hand = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, shape: new CANNON.Sphere(0.62 * S) });
  hand.position.set(0, -20, 0); world.addBody(hand);
  const ptr = trackPointer(host), hit = new Vector3();
  if (still) for (let i = 0; i < 900; i++) world.step(1 / 60);
  const stop = run(renderer, host, still, fit, (dt) => {
    if (ptr.state.inside && dt > 0) {
      hit.set(ptr.state.p.x, ptr.state.p.y, 0.5).unproject(cam).sub(cam.position);
      hit.multiplyScalar(-cam.position.z / hit.z).add(cam.position);
      if (hand.position.y < -10) hand.position.set(hit.x, hit.y, 0.1);
      const v = 14;
      hand.velocity.set(Math.max(-22, Math.min(22, (hit.x - hand.position.x) * v)), Math.max(-22, Math.min(22, (hit.y - hand.position.y) * v)), 0);
      if (hand.velocity.length() > 0.6) for (const b of world.bodies) if (b.sleepState === CANNON.Body.SLEEPING && b.position.distanceTo(hand.position) < 2.4) b.wakeUp();
    }
    if (dt > 0) world.step(1 / 60, dt, 3);
    for (const { mesh, body } of items) {
      mesh.position.set(body.position.x, body.position.y, body.position.z);
      mesh.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    }
    renderer.render(scene, cam);
  });
  const lines = ["Incoming!", "Who keeps throwing these?", "That one was a feature."];
  let n = 0;
  return {
    poke() {
      say(lines[n++ % lines.length]);
      for (const b of world.bodies) if (b.mass > 0) { b.wakeUp(); b.velocity.y += 4 + Math.random() * 5; b.velocity.x += (Math.random() - 0.5) * 7; b.angularVelocity.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9); }
      if (items.length < 34) { const b = ladybird(0.72 * S, (Math.random() - 0.5) * span, 9); b.velocity.set((Math.random() - 0.5) * 6, -6, 0); }
      if (still) { for (let i = 0; i < 600; i++) world.step(1 / 60); for (const { mesh, body } of items) { mesh.position.copy(body.position as unknown as Vector3); mesh.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w); } renderer.render(scene, cam); }
    },
    destroy() {
      ptr.stop(); stop(); pm.dispose();
      scene.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); });
      [...mats, red].forEach((m) => m.dispose());
    },
  };
}
