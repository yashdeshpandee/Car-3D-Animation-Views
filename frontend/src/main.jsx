import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import './styles.css';
import { App } from './App.jsx';
import { useStore } from './lib/store.js';

useStore.getState().boot();
createRoot(document.getElementById('root')).render(<App />);
