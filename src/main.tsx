import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Prevent accidental browser-level pinch-to-zoom and double-tap zoom on the general UI.
// Camera viewfinder and media editor elements opt out via [data-allow-zoom="true"].
const isZoomAllowedTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('[data-allow-zoom="true"]'));
};

document.addEventListener(
  'touchmove',
  (event) => {
    if (event.touches.length > 1 && !isZoomAllowedTarget(event.target)) {
      event.preventDefault();
    }
  },
  { passive: false }
);

let lastTouchEnd = 0;
document.addEventListener(
  'touchend',
  (event) => {
    const target = event.target;
    if (
      isZoomAllowedTarget(target) ||
      (target instanceof Element &&
        target.closest('input, textarea, select, [contenteditable="true"]'))
    ) {
      return;
    }
    const now = Date.now();
    if (now - lastTouchEnd <= 300) {
      event.preventDefault();
    }
    lastTouchEnd = now;
  },
  { passive: false }
);

// Prevent Safari/WebKit gesture pinch zoom outside camera
document.addEventListener(
  'gesturestart',
  (event) => {
    if (!isZoomAllowedTarget(event.target)) {
      event.preventDefault();
    }
  },
  { passive: false }
);

createRoot(document.getElementById('root')!).render(<App />);
