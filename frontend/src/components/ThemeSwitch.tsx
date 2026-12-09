import { useState } from 'react';

export default function ThemeSwitch() {
  const [light, setLight] = useState(() => document.documentElement.dataset.theme === 'light');
  const toggle = () => {
    const next = !light;
    document.documentElement.dataset.theme = next ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', !next);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next ? '#f4f6f1' : '#101b15');
    try { localStorage.setItem('sdlc-theme', next ? 'light' : 'dark'); } catch { /* Storage may be disabled. */ }
    setLight(next);
  };
  return <button className="theme-switch" onClick={toggle} aria-label={`Switch to ${light ? 'dark' : 'light'} mode`}>
    {light ? 'Dark mode' : 'Light mode'}
  </button>;
}
