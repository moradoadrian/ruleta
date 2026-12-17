import { mount } from 'svelte';
import './styles/theme.css';
import App from './App.svelte';

/**
 * Prevent iOS Safari accidental double-tap zoom and pinch-gesture zoom
 * while preserving fast rapid-fire single taps on betting cells and chips.
 */
function installMobileZoomGuard(): void {
  if (typeof document === 'undefined') return;

  // Prevent Safari iOS gesture pinch-zoom on the game viewport
  const preventGesture = (event: Event) => {
    event.preventDefault();
  };
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });
  document.addEventListener('gestureend', preventGesture, { passive: false });

  // Prevent browser dblclick zoom fallback
  document.addEventListener(
    'dblclick',
    (event) => {
      event.preventDefault();
    },
    { passive: false },
  );

  // Prevent multi-finger pinch zoom while allowing normal 1-finger vertical scrolling
  document.addEventListener(
    'touchmove',
    (event) => {
      if (event.touches.length > 1) {
        event.preventDefault();
      }
    },
    { passive: false },
  );
}

installMobileZoomGuard();

const target = document.getElementById('app');
if (!target) {
  throw new Error('Root #app element not found');
}

mount(App, { target });
