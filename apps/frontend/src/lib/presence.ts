import { useCallback, useState } from 'react';

/**
 * Keeps an overlay mounted while its exit animation plays.
 *
 * `mounted` turns true as soon as `open` does, and stays true after `open` turns false
 * until the caller's exit animation calls `unmount()`.
 *
 * ```tsx
 * const [mounted, unmount] = usePresence(open);
 * useLayoutEffect(() => {
 *   if (!mounted) return;
 *   const tween = open ? enter() : exit().eventCallback('onComplete', unmount);
 *   return () => { tween.kill(); };
 * }, [open, mounted]);
 * ```
 */
export function usePresence(open: boolean): readonly [boolean, () => void] {
  const [mounted, setMounted] = useState(open);
  // Derived during render, so the overlay mounts in the same commit that opens it.
  if (open && !mounted) {
    setMounted(true);
  }
  const unmount = useCallback(() => setMounted(false), []);
  return [mounted, unmount] as const;
}
