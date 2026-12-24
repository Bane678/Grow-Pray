import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

// Shared day/night computation so any component (SkyBackground, tab page overlays)
// can react to the same real sunrise/sunset window without duplicating the logic.
export function useIsDay(sunrise?: string, sunset?: string, debugOverride?: boolean | null): boolean {
  const computeIsDay = useCallback(() => {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const toMins = (s?: string) => {
      if (!s || !/^\d{1,2}:\d{2}/.test(s)) return null;
      const [h, m] = s.split(':').map(Number);
      return h * 60 + m;
    };
    const sr = toMins(sunrise) ?? 6 * 60;   // fallback 06:00
    const ss = toMins(sunset) ?? 18 * 60;   // fallback 18:00
    return mins >= sr && mins < ss;
  }, [sunrise, sunset]);

  const [isDay, setIsDay] = useState(computeIsDay);

  // Recompute whenever sunrise/sunset become available or the function changes
  useEffect(() => {
    setIsDay(computeIsDay());
  }, [computeIsDay]);

  // Keep it accurate over time and when returning to the foreground
  useEffect(() => {
    const tick = () => setIsDay(computeIsDay());
    const id = setInterval(tick, 60 * 1000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') tick();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [computeIsDay]);

  // Dev-only: a non-null override wins outright, so Developer Tools can force
  // day/night for screenshots regardless of the real clock/sunrise-sunset.
  return debugOverride ?? isDay;
}
