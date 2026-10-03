import { useState, useEffect } from 'react';

/**
 * Custom hook to reactively track the active Appearance Accent color
 * across all components (borders, buttons, SVG progress rings, glow lines).
 */
export function useAccent() {
  const [accent, setAccent] = useState(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return '#FFFFFF';
    return document.documentElement.style.getPropertyValue('--user-accent')?.trim() || '#FFFFFF';
  });

  useEffect(() => {
    const handleUpdate = (e) => {
      const newAccent = e?.detail?.accent || document.documentElement.style.getPropertyValue('--user-accent')?.trim() || '#FFFFFF';
      setAccent(newAccent);
    };

    window.addEventListener('devflow_theme_change', handleUpdate);
    return () => {
      window.removeEventListener('devflow_theme_change', handleUpdate);
    };
  }, []);

  const isGradient = accent.includes('gradient') || accent === 'mix';
  const solidAccent = isGradient ? '#4FC3F7' : accent;

  return {
    accent,
    solidAccent,
    isGradient,
  };
}
