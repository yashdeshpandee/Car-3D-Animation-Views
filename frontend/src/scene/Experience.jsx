import { Component, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';
import { Canvas, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { loadCar } from '../car/loadCar.js';
import { createMaterials, setFinish } from '../car/materials.js';
import { findOption, useStore } from '../lib/store.js';
import { Air } from './Air.jsx';
import { CameraRig } from './CameraRig.jsx';
import { CarModel } from './CarModel.jsx';
import { Sign } from './Sign.jsx';
import { CeilingLights, Floor, StudioLight } from './Studio.jsx';
import { reducedMotion, rig } from './rig.js';

const mix = (material, hex, duration) => {
  const to = new THREE.Color(hex);
  gsap.to(material.color, { r: to.r, g: to.g, b: to.b, duration, ease: 'power2.out', overwrite: true });
};

/** Loads cars, swaps them with a lights-down transition and applies the chosen options. */
function Showroom() {
  const { gl, scene, camera } = useThree();
  const materials = useMemo(createMaterials, []);
  const [car, setCar] = useState(null);
  const carId = useStore((s) => s.carId);
  const booted = useStore((s) => s.serverOnline !== null);
  const catalogue = useStore((s) => s.catalogue);
  const shownId = car?.id;
  const selection = useStore((s) => s.selections[shownId ?? s.carId]);
  const first = useRef(true);

  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);

  // Swap: lights down, change the car in the dark, tubes strike again one by one
  useEffect(() => {
    if (!booted) return undefined;
    let live = true;
    const { setProgress, set, notify } = useStore.getState();
    const opening = first.current;
    const fade = !opening && !reducedMotion();
    if (fade) gsap.to(rig, { swap: 0, duration: 0.45, ease: 'power2.in', overwrite: 'auto' });
    const down = fade ? new Promise((r) => setTimeout(r, 480)) : null;
    Promise.all([loadCar(carId, opening ? (p) => setProgress(0.25 + p * 0.45) : undefined), down])
      .then(([data]) => {
        if (!live) return;
        setCar({ ...data, id: carId });
        if (opening) return;
        gsap.timeline({ defaults: { overwrite: 'auto' } })
          .set(rig, { lights: reducedMotion() ? 1 : 0, swap: 1 }, 0.05)
          .to(rig, { lights: 1, duration: 1, ease: 'power1.inOut' }, 0.08)
          .fromTo(rig, { envTurn: reducedMotion() ? 0 : -1.1 }, { envTurn: 0, duration: 1.6, ease: 'power3.out' }, 0.08);
      })
      .catch((err) => {
        console.error(err);
        if (!live) return;
        gsap.to(rig, { swap: 1, duration: 0.4 });
        if (opening) set({ stage: 'failed' });
        else notify('That car couldn’t be loaded. Choose it again to retry.', 'error');
      });
    return () => {
      live = false;
    };
  }, [carId, booted]);

  // Colours glide on the car that is on stage; a new car arrives already painted
  const lastId = useRef(null);
  useEffect(() => {
    if (!car) return;
    const o = catalogue.options;
    const duration = lastId.current === car.id && !reducedMotion() ? 0.7 : 0;
    lastId.current = car.id;
    mix(materials.paint, findOption(o, 'paint', selection.paint).hex, duration);
    mix(materials.rim, findOption(o, 'rim', selection.rim).hex, duration);
    mix(materials.caliper, findOption(o, 'caliper', selection.caliper).hex, duration);
    setFinish(materials, selection.finish);
  }, [car, selection, catalogue, materials]);

  // First car is in: compile shaders before the curtain lifts, then fetch the others
  useEffect(() => {
    if (!car) return undefined;
    useStore.setState({ shownId: car.id });
    if (!first.current) return undefined;
    first.current = false;
    const { setProgress } = useStore.getState();
    setProgress(0.75);
    let timer;
    const compiled = gl.compileAsync ? gl.compileAsync(scene, camera).catch(() => {}) : Promise.resolve();
    Promise.race([compiled, new Promise((r) => setTimeout(r, 6000))]).then(() => {
      setProgress(1);
      useStore.setState({ stage: 'ready' });
      timer = setTimeout(() => {
        for (const c of useStore.getState().catalogue.cars) loadCar(c.id).catch(() => {});
      }, 2500);
    });
    return () => clearTimeout(timer);
  }, [car, gl, scene, camera]);

  if (!car) return null;
  return (
    <>
      <CarModel key={car.id} data={car} wheelStyle={selection.wheels} materials={materials} />
      <Sign text={catalogue.cars.find((c) => c.id === car.id).name} />
      <Air id={car.id} />
    </>
  );
}

function Effects() {
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={0.6} luminanceThreshold={0.95} luminanceSmoothing={0.2} radius={0.72} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <Vignette offset={0.25} darkness={0.55} />
    </EffectComposer>
  );
}

function ContextGuard() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const el = gl.domElement;
    const lost = (e) => {
      e.preventDefault(); // lets the browser restore it
      useStore.getState().notify('The graphics driver stopped. Trying to recover.', 'error');
    };
    const back = () => useStore.getState().notify('3D view recovered');
    el.addEventListener('webglcontextlost', lost);
    el.addEventListener('webglcontextrestored', back);
    return () => {
      el.removeEventListener('webglcontextlost', lost);
      el.removeEventListener('webglcontextrestored', back);
    };
  }, [gl]);
  return null;
}

export function Experience() {
  const quality = useStore((s) => s.quality);
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio, quality === 'high' ? 1.75 : 1.5));
  const stepDown = () => {
    const s = useStore.getState();
    if (s.stage !== 'open' || document.hidden) return;
    if (dpr > 1) setDpr(1);
    else if (!s.qualityLocked) s.set({ quality: 'low' });
  };
  return (
    <Canvas
      shadows="percentage"
      dpr={dpr}
      camera={{ fov: 30, near: 0.1, far: 80, position: [6, 1.2, 4.4] }}
      gl={{ antialias: quality === 'low', powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }}
      onCreated={({ scene }) => {
        scene.background = new THREE.Color('#000');
        scene.fog = new THREE.Fog('#000', 16, 34);
      }}
    >
      <PerformanceMonitor bounds={() => [32, 58]} iterations={8} onDecline={stepDown} />
      <CameraRig />
      <StudioLight resolution={quality === 'high' ? 512 : 256} />
      <CeilingLights />
      <Floor quality={quality} />
      <Showroom />
      <ContextGuard />
      {quality === 'high' && <Effects />}
    </Canvas>
  );
}

/** Catches WebGL and render failures so the rest of the page keeps working. */
export class SceneBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err) {
    console.error('[scene]', err);
    useStore.setState({ stage: 'failed' });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
