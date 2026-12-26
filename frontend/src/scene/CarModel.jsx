import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { buildWheel } from '../car/buildWheel.js';
import { rig } from './rig.js';

const wheelCache = new Map();
function wheelParts(style, radius, width) {
  const key = `${style}|${radius.toFixed(3)}|${width.toFixed(3)}`;
  if (!wheelCache.has(key)) wheelCache.set(key, buildWheel(style, radius, width));
  return wheelCache.get(key);
}
const SPINNING = ['tyre', 'rim', 'accent', 'disc', 'bell', 'holes'];

function Wheel({ style, spec, materials }) {
  const spin = useRef();
  const parts = useMemo(() => wheelParts(style, spec.radius, spec.width), [style, spec.radius, spec.width]);
  useFrame((_, dt) => {
    spin.current.rotation.z -= (rig.speed / spec.radius) * Math.min(dt, 0.05) * spec.side;
  });
  // Calipers sit behind the front axle and ahead of the rear axle.
  const angle = spec.front ? Math.PI - 0.35 : 0.35;
  return (
    <group position={spec.position} rotation-y={spec.side > 0 ? 0 : Math.PI}>
      <group ref={spin}>
        {SPINNING.map((k) => (
          <mesh key={k} geometry={parts[k]} material={materials[k]} castShadow={k === 'tyre'} />
        ))}
      </group>
      <mesh geometry={parts.caliper} material={materials.caliper} rotation-z={spec.side > 0 ? angle : Math.PI - angle} />
    </group>
  );
}

function ExternalBody({ data, materials }) {
  useEffect(() => {
    const originals = data.swaps.map(([mesh]) => mesh.material);
    for (const [mesh, name] of data.swaps) mesh.material = materials[name];
    return () => data.swaps.forEach(([mesh], i) => (mesh.material = originals[i]));
  }, [data, materials]);
  return <primitive object={data.scene} dispose={null} />;
}

const SHADOW = new Set(['paint', 'gloss']);
const CLEAR = new Set(['glass', 'lens']);

/** One car on the turntable: bodywork grouped by material, plus four spinning wheels. */
export function CarModel({ data, wheelStyle, materials }) {
  return (
    <group dispose={null}>
      {data.kind === 'external' ? (
        <ExternalBody data={data} materials={materials} />
      ) : (
        Object.entries(data.body).map(([name, geometry]) => (
          <mesh key={name} geometry={geometry} material={materials[name] ?? materials.dark} castShadow={SHADOW.has(name)} renderOrder={CLEAR.has(name) ? 3 : 0} />
        ))
      )}
      {data.wheels.map((w, i) => (
        <Wheel key={i} spec={w} style={wheelStyle} materials={materials} />
      ))}
    </group>
  );
}
