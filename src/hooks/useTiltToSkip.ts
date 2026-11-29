import { useEffect, useRef } from 'react';
import { Accelerometer } from 'expo-sensors';

/**
 * Tilt-to-skip.
 *
 * While the phone is held upright on the forehead, gravity sits mostly on
 * the Y axis and Z is near 0. Tipping the top of the phone down — either
 * way, screen toward the floor or toward the ceiling — pushes |Z| up.
 * When |Z| stays past the threshold for ~300ms, that counts as a skip.
 *
 * State machine: armed -> tilting -> (fired) -> cooldown -> armed.
 * After a skip, the sensor must come back near level (|Z| < 0.3) before
 * it can fire again, and skips are ignored for 800ms, so one big dip
 * never skips two words.
 */
const TILT_THRESHOLD = 0.6;
const TILT_HOLD_MS = 300;
const COOLDOWN_MS = 800;
const LEVEL_THRESHOLD = 0.3;

export function useTiltToSkip(enabled: boolean, onSkip: () => void) {
  const onSkipRef = useRef(onSkip);
  onSkipRef.current = onSkip;

  const stateRef = useRef<'armed' | 'tilting' | 'cooldown'>('armed');
  const tiltStartRef = useRef(0);
  const cooldownUntilRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    Accelerometer.setUpdateInterval(100);
    const subscription = Accelerometer.addListener(({ z }) => {
      const now = Date.now();
      const tilt = Math.abs(z);

      if (stateRef.current === 'cooldown') {
        if (now >= cooldownUntilRef.current && tilt < LEVEL_THRESHOLD) {
          stateRef.current = 'armed';
        }
        return;
      }

      if (stateRef.current === 'armed') {
        if (tilt > TILT_THRESHOLD) {
          stateRef.current = 'tilting';
          tiltStartRef.current = now;
        }
        return;
      }

      // state === 'tilting'
      if (tilt < LEVEL_THRESHOLD) {
        stateRef.current = 'armed';
        return;
      }
      if (tilt > TILT_THRESHOLD && now - tiltStartRef.current >= TILT_HOLD_MS) {
        stateRef.current = 'cooldown';
        cooldownUntilRef.current = now + COOLDOWN_MS;
        onSkipRef.current();
      }
    });

    return () => subscription.remove();
  }, [enabled]);
}
