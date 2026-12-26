import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { makeCurve } from '../car/curves.js';
import { DESIGNS } from '../car/designs.js';
import { rig } from './rig.js';

/** Streaks that follow the car's own roofline and flanks. Shown in the aero chapter and during a launch. */
function buildLines(id) {
  const d = DESIGNS[id] ?? DESIGNS['noctis-r'];
  const roof = makeCurve(d.cabin.roof, 0.1);
  const centre = makeCurve(d.centre, 0.1);
  const crest = makeCurve(d.crest, 0.1);
  const width = makeCurve(d.width, 0.1);
  const inCabin = (x) => x < d.cabin.front && x > d.cabin.rear;
  const over = makeCurve(
    [[5.5, 0.5], [3.6, 0.48], [d.front + 0.25, 0.5], ...[2, 1.6, 1.2, 0.8, 0.4, 0, -0.4, -0.8, -1.2, -1.6, -2].map((x) => [x, Math.max(centre(x), crest(x), inCabin(x) ? roof(x) : 0) + 0.035]), [-2.7, 0.98], [-4, 0.86], [-6, 0.8]],
    0.16,
  );
  const side = makeCurve([[5.5, 0.5], [3.4, 0.5], [d.front + 0.1, 0.62], [1.9, 1], [1.2, 1.04], [0, 1.03], [-1.4, 1.04], [-2.2, 1.0], [-3.2, 0.86], [-6, 0.8]], 0.16);
  const parts = { pos: [], uv: [], phase: [], idx: [] };
  const add = (fn, phase) => {
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 48 }, (_, i) => fn(5 - (i / 47) * 10.4)));
    const g = new THREE.TubeGeometry(curve, 110, 0.0032, 4, false);
    const base = parts.pos.length / 3;
    parts.pos.push(...g.attributes.position.array);
    parts.uv.push(...g.attributes.uv.array);
    for (let i = 0; i < g.attributes.position.count; i++) parts.phase.push(phase);
    for (const i of g.index.array) parts.idx.push(i + base);
    g.dispose();
  };
  const rand = (n) => Math.abs(Math.sin(n * 91.7) * 4375.5) % 1;
  for (let i = 0; i < 17; i++) {
    const z = -0.62 + (i / 16) * 1.24;
    const lift = rand(i) * 0.1 + Math.abs(z) * 0.02;
    add((x) => new THREE.Vector3(x, over(x) + lift, z * (0.85 + 0.15 * Math.cos(x))), rand(i + 5));
  }
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1;
    const y = 0.28 + (i / 11) * 0.42;
    const gap = 0.03 + rand(i + 40) * 0.07;
    add((x) => new THREE.Vector3(x, y, s * (width(THREE.MathUtils.clamp(x, d.rear, d.front)) * side(x) + gap)), rand(i + 60));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(parts.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(parts.uv, 2));
  g.setAttribute('phase', new THREE.Float32BufferAttribute(parts.phase, 1));
  g.setIndex(parts.idx);
  return g;
}

export function Air({ id }) {
  const mesh = useRef();
  const geometry = useMemo(() => buildLines(id), [id]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uAmount: { value: 0 } },
        vertexShader: `attribute float phase; varying vec2 vUv; varying float vPhase;
          void main(){ vUv = uv; vPhase = phase; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uTime, uAmount; varying vec2 vUv; varying float vPhase;
          void main(){
            float p = fract(vUv.x * 0.9 - uTime * (0.75 + vPhase * 0.35) + vPhase);
            float head = smoothstep(0.55, 0.97, p) * (1.0 - smoothstep(0.97, 1.0, p));
            float ends = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.72, 1.0, vUv.x));
            vec3 c = mix(vec3(0.05, 0.25, 1.3), vec3(0.75, 0.95, 1.7), head);
            gl_FragColor = vec4(c, (0.06 + head) * ends * uAmount);
          }`,
      }),
    [],
  );
  useFrame((_, dt) => {
    const amount = Math.max(rig.air, rig.launch * Math.min(1, rig.speed / 45));
    mesh.current.visible = amount > 0.01;
    material.uniforms.uAmount.value = amount;
    material.uniforms.uTime.value += Math.min(dt, 0.05) * (0.25 + rig.speed / 55);
  });
  return <mesh ref={mesh} geometry={geometry} material={material} renderOrder={5} frustumCulled={false} />;
}
