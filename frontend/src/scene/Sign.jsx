import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { rig } from './rig.js';

const AZ = 0.62; // faces the opening camera

/** The car's name as a lit sign behind the car, so the car overlaps it and the floor mirrors it. */
export function Sign({ text }) {
  const mesh = useRef();
  const aspect = useThree((s) => s.size.width / s.size.height);
  const { texture, canvas } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 448;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return { texture: t, canvas: c };
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => {
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.font = 'normal normal 700 expanded 400px "Archivo Variable", Arial, sans-serif';
    const m = g.measureText(text);
    g.save();
    g.translate(canvas.width / 2, 372);
    g.scale((canvas.width - 40) / m.width, 1);
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.fillText(text, 0, 0);
    g.restore();
    texture.needsUpdate = true;
  }, [text, canvas, texture]);

  const portrait = aspect < 0.8;
  // 92% of the picture's width at the sign's depth (30 degree lens, hero camera), so the name is never cropped
  const cameraDistance = Math.max(7.6, 5.8 / (0.536 * aspect));
  const width = portrait ? 4.9 : Math.min(9.6, 0.92 * 0.536 * aspect * (cameraDistance + 3.3));
  const height = width * (portrait ? 0.24 : 0.235);
  useFrame(() => {
    // Fades when the visitor walks round to the other side
    const facing = THREE.MathUtils.smoothstep(Math.cos(rig.az + rig.userAz - AZ), 0.35, 0.8);
    const o = rig.sign * rig.swap * Math.min(1, rig.lights * 1.4) * facing;
    mesh.current.visible = o > 0.004;
    mesh.current.material.opacity = o;
  });
  return (
    <mesh ref={mesh} position={[-Math.cos(AZ) * 3.3, height / 2 + (portrait ? 1.55 : 0.42), -Math.sin(AZ) * 3.3]} rotation-y={Math.PI / 2 - AZ} renderOrder={-1}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} color="#c3cad4" transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
