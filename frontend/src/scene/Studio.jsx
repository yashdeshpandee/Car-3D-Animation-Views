import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, MeshReflectorMaterial } from '@react-three/drei';
import { rig } from './rig.js';

/** Image-based light made of softboxes. No HDR download is needed. */
export function StudioLight({ resolution = 512 }) {
  const key = useRef();
  const back = useRef();
  useFrame(({ scene }) => {
    const level = rig.lights * rig.dim * rig.swap;
    scene.environmentIntensity = 1.25 * level;
    scene.environmentRotation.y = rig.envTurn;
    key.current.intensity = 18 * level;
    back.current.intensity = 0.5 * level;
  });
  return (
    <>
      <Environment resolution={resolution} frames={1} background={false}>
        <color attach="background" args={['#020304']} />
        {/* Five long ceiling tubes: these draw the highlights along the bodywork */}
        {[-3.2, -1.6, 0, 1.6, 3.2].map((z) => (
          <Lightformer key={z} form="rect" intensity={z === 0 ? 5 : 7} color="#f4f7ff" position={[0, 4.4, z]} rotation-x={Math.PI / 2} scale={[11, 0.34, 1]} />
        ))}
        {/* Broad, dim overhead panel: gives the upper surfaces their colour */}
        <Lightformer form="rect" intensity={0.9} color="#dfe8ff" position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[14, 9, 1]} />
        {/* Long side softboxes give the flanks a crisp horizon */}
        <Lightformer form="rect" intensity={2.6} color="#e9f0ff" position={[1, 1.9, 7]} rotation-y={Math.PI} scale={[13, 0.9, 1]} />
        <Lightformer form="rect" intensity={2.0} color="#e9f0ff" position={[-1, 1.9, -7]} scale={[13, 0.9, 1]} />
        <Lightformer form="rect" intensity={3} color="#ffffff" position={[8.5, 2.2, 0]} rotation-y={-Math.PI / 2} scale={[6, 0.7, 1]} />
        <Lightformer form="rect" intensity={2.4} color="#cfdcff" position={[-8.5, 2.4, 0]} rotation-y={Math.PI / 2} scale={[6, 0.7, 1]} />
        {/* Low blue neon, matches the ring on the floor */}
        <Lightformer form="rect" intensity={5} color="#1450ff" position={[0, 0.25, 7.5]} rotation-y={Math.PI} scale={[15, 0.12, 1]} />
        <Lightformer form="rect" intensity={5} color="#1450ff" position={[0, 0.25, -7.5]} scale={[15, 0.12, 1]} />
      </Environment>
      <spotLight ref={key} position={[3, 7, 4]} angle={0.5} penumbra={1} intensity={0} color="#eef3ff" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-radius={6} />
      <directionalLight ref={back} position={[-5, 3, -5]} intensity={0} color="#9db8ff" />
    </>
  );
}

/** Soft dark contact patch under the car. */
function useBlobTexture() {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const g = c.getContext('2d');
    g.filter = 'blur(20px)';
    g.fillStyle = '#000';
    g.beginPath();
    g.roundRect(62, 58, 388, 140, 50);
    g.fill();
    const t = new THREE.CanvasTexture(c);
    return t;
  }, []);
}

export function Floor({ quality }) {
  const ring = useRef();
  const blob = useBlobTexture();
  const fade = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(128, 128, 20, 128, 128, 128);
    r.addColorStop(0, '#fff');
    r.addColorStop(0.55, '#777');
    r.addColorStop(1, '#000');
    g.fillStyle = r;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }, []);
  useFrame(() => {
    if (ring.current) ring.current.color.setRGB(0.05 * rig.neon, 0.32 * rig.neon, 2.6 * rig.neon);
  });
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[16, 96]} />
        {quality === 'high' ? (
          <MeshReflectorMaterial
            resolution={1024} blur={[320, 90]} mixBlur={1.1} mixStrength={30} mirror={0.55}
            depthScale={1.1} minDepthThreshold={0.3} maxDepthThreshold={1.3}
            color="#08090b" metalness={0.5} roughness={0.75} envMapIntensity={0.12}
            alphaMap={fade} transparent
          />
        ) : (
          <meshStandardMaterial color="#030405" metalness={0.3} roughness={0.6} envMapIntensity={0.12} alphaMap={fade} transparent />
        )}
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.004} renderOrder={1}>
        <planeGeometry args={[6.1, 3.05]} />
        <meshBasicMaterial map={blob} transparent opacity={0.92} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.006}>
        <ringGeometry args={[3.36, 3.375, 180]} />
        <meshBasicMaterial ref={ring} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Visible ceiling tubes; they switch on one after another when the page opens. */
export function CeilingLights() {
  const refs = useRef([]);
  const wide = useThree((s) => s.size.width > s.size.height);
  useFrame(() => {
    refs.current.forEach((m, i) => {
      const on = THREE.MathUtils.clamp(rig.lights * 5 - i, 0, 1);
      m?.color?.setScalar(on * (0.4 + 2.8 * rig.dim * rig.swap));
    });
  });
  if (!wide) return null; // in portrait they would cross the text
  return [-3.2, -1.6, 0, 1.6, 3.2].map((z, i) => (
    <mesh key={z} position={[0, 4.4, z]}>
      <boxGeometry args={[11, 0.03, 0.07]} />
      <meshBasicMaterial ref={(m) => (refs.current[i] = m)} toneMapped={false} />
    </mesh>
  ));
}
