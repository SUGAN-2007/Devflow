import { useState, useEffect } from 'react';

/**
 * Custom hook to reactively track the active Appearance Accent color
 * across all components (borders, buttons, SVG progress rings, glow lines).
 */
export function useAccent() {
  const [accent, setAccent] = useState(() => {
    if (typeof window === 'undefined') return '#FFFFFF';
    return localStorage.getItem('devflow_accent') || '#FFFFFF';
  });

  useEffect(() => {
    const handleUpdate = () => {
      const saved = localStorage.getItem('devflow_accent') || '#FFFFFF';
      setAccent(saved);
    };

    window.addEventListener('storage', handleUpdate);
    window.addEventListener('devflow_theme_change', handleUpdate);
    return () => {
      window.removeEventListener('storage', handleUpdate);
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
