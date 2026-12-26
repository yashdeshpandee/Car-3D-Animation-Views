const PATHS = {
  left: 'M4 10a8 5 0 1 0 8-5M12 2 8.5 5 12 8',
  right: 'M20 10a8 5 0 1 1-8-5M12 2l3.500 3L12 8',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  reset: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  play: 'M8 5v14l11-7z',
  pause: 'M8 5v14M16 5v14',
  close: 'M6 6l12 12M18 6 6 18',
};
export const Icon = ({ name }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
