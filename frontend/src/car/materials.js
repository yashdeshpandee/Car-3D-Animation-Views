import * as THREE from 'three';

/** Fine metallic flake: jitters the base-coat normal, leaving the clear coat smooth. */
function addFlakes(material) {
  material.userData.flake = { value: 0.12 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFlake = material.userData.flake;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFlakePos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlakePos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vFlakePos;
        uniform float uFlake;
        vec3 flakeHash(vec3 p) {
          p = fract(p * vec3(443.897, 441.423, 437.195));
          p += dot(p, p.yzx + 19.19);
          return fract((p.xxy + p.yzz) * p.zyx) - 0.5;
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float flakeFade = 1.0 - smoothstep(0.0012, 0.006, length(fwidth(vFlakePos)));
        normal = normalize(normal + flakeHash(floor(vFlakePos * 700.0) / 700.0) * uFlake * flakeFade);`,
      );
  };
}

const FINISH = {
  gloss: { metalness: 0.8, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.025, flake: 0.16, iridescence: 0 },
  satin: { metalness: 0.85, roughness: 0.44, clearcoat: 0.25, clearcoatRoughness: 0.45, flake: 0.05, iridescence: 0 },
  pearl: { metalness: 0.5, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.02, flake: 0.1, iridescence: 1 },
};
export const FINISHES = Object.keys(FINISH);

/** One shared material set. Changing the paint colour only touches uniforms, never geometry. */
export function createMaterials() {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);

  const paint = phys({ color: '#0b4dff' });
  addFlakes(paint);

  const m = {
    paint,
    roof: phys({ color: '#050607', roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.03 }),
    dark: std({ color: '#040506', roughness: 0.85, metalness: 0.1, envMapIntensity: 0.35, side: THREE.DoubleSide }),
    interior: std({ color: '#0a0b0d', roughness: 0.9, envMapIntensity: 0.4, side: THREE.DoubleSide }),
    seat: std({ color: '#23262b', roughness: 0.75, envMapIntensity: 0.8 }),
    gloss: phys({ color: '#030405', roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.03 }),
    carbon: phys({ color: '#0c0d0f', roughness: 0.5, metalness: 0.2, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.6 }),
    mesh: std({ color: '#0a0b0c', roughness: 0.6, metalness: 0.6 }),
    glass: phys({ color: '#07090c', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.72, clearcoat: 1, clearcoatRoughness: 0, specularIntensity: 1, envMapIntensity: 1.25, depthWrite: false }),
    lens: phys({ color: '#0a0d12', roughness: 0.02, transparent: true, opacity: 0.35, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 1.2, depthWrite: false }),
    drl: std({ color: '#000000', emissive: '#dfeaff', emissiveIntensity: 5, side: THREE.DoubleSide }),
    tail: std({ color: '#160001', emissive: '#ff0006', emissiveIntensity: 1.35, side: THREE.DoubleSide }),
    metal: std({ color: '#c9ced6', roughness: 0.2, metalness: 1 }),
    tyre: std({ color: '#0b0c0d', roughness: 0.82, envMapIntensity: 0.55 }),
    rim: phys({ color: '#b9bfc8', roughness: 0.26, metalness: 1, clearcoat: 0.6, clearcoatRoughness: 0.1 }),
    accent: std({ color: '#0d0e10', roughness: 0.35, metalness: 0.8 }),
    disc: std({ color: '#6d7279', roughness: 0.42, metalness: 0.85 }),
    bell: std({ color: '#17191c', roughness: 0.5, metalness: 0.6 }),
    holes: std({ color: '#020202', roughness: 1 }),
    caliper: phys({ color: '#1f6bff', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }),
  };
  for (const [name, mat] of Object.entries(m)) mat.name = name;
  setFinish(m, 'gloss');
  return m;
}

export function setFinish(m, finish) {
  const f = FINISH[finish] ?? FINISH.gloss;
  const p = m.paint;
  const hadIridescence = p.iridescence > 0;
  Object.assign(p, {
    metalness: f.metalness,
    roughness: f.roughness,
    clearcoat: f.clearcoat,
    clearcoatRoughness: f.clearcoatRoughness,
    iridescence: f.iridescence,
    iridescenceIOR: 1.6,
    iridescenceThicknessMinimum: 180,
    iridescenceThicknessMaximum: 420,
  });
  p.userData.flake.value = f.flake;
  if (hadIridescence !== f.iridescence > 0) p.needsUpdate = true;
}
