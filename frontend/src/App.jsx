import { useEffect, useRef } from 'react';
import { CarSwitch, Header, Notice, ViewControls } from './components/Chrome.jsx';
import { Checkout } from './components/Checkout.jsx';
import { Configurator } from './components/Configurator.jsx';
import { Loader } from './components/Loader.jsx';
import { Performance } from './components/Performance.jsx';
import { Chapter, Hero } from './components/Story.jsx';
import { useScrollStory } from './hooks/useScrollStory.js';
import { useStageControls } from './hooks/useStageControls.js';
import { useCar, useStore } from './lib/store.js';
import { Experience, SceneBoundary } from './scene/Experience.jsx';

function hasWebGL() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}
const webgl = hasWebGL();

/** Prices and simulates each car again whenever its options change. */
function useFigures() {
  const cars = useStore((s) => s.catalogue.cars);
  const selections = useStore((s) => s.selections);
  const booted = useStore((s) => s.serverOnline !== null);
  const seen = useRef({});
  useEffect(() => {
    if (!booted) return;
    for (const { id } of cars) {
      if (seen.current[id]?.selection === selections[id]) continue;
      seen.current[id]?.ctrl.abort();
      const ctrl = new AbortController();
      const delay = seen.current[id] ? 180 : 0;
      seen.current[id] = { selection: selections[id], ctrl };
      setTimeout(() => !ctrl.signal.aborted && useStore.getState().refreshFigures(id, ctrl.signal), delay);
    }
  }, [cars, selections, booted]);
}

export function App() {
  const stageRef = useRef();
  const car = useCar();
  const stage = useStore((s) => s.stage);
  const notice = useStore((s) => s.catalogue.notice);
  const failed = stage.startsWith('failed') || !webgl;
  useStageControls(stageRef);
  useScrollStory(!failed);
  useFigures();

  useEffect(() => {
    document.documentElement.classList.toggle('locked', stage === 'loading' && webgl);
    if (!webgl) useStore.setState({ stage: 'failed' });
  }, [stage]);

  return (
    <>
      <div id="stage" className="stage" ref={stageRef} tabIndex={0} role="group" aria-label={`3D view of ${car.name}. Use the arrow keys to turn it, plus and minus to zoom.`}>
        {webgl && (
          <SceneBoundary>
            <Experience />
          </SceneBoundary>
        )}
        {failed && (
          <p className="stage-failed">The 3D view can’t run here. Turn on hardware acceleration or try another browser. Options, prices and performance figures below still work.</p>
        )}
      </div>
      <Header />
      <main>
        <Hero />
        <Chapter shot="air" />
        <Chapter shot="grip" />
        <Chapter shot="light" />
        <Configurator />
        <Performance />
      </main>
      <footer>
        <p>{notice}</p>
        <CarSwitch />
      </footer>
      {!failed && <ViewControls />}
      <Checkout />
      <Notice />
      <Loader />
    </>
  );
}
