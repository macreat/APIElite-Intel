import { useCallback, useRef, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";

/**
 * Click handler for a service CTA that is a real link: it plays a short animation and then
 * navigates. Modified clicks (new tab) and reduced motion keep the plain link behaviour,
 * which navigates immediately. A second click while the animation runs is ignored.
 */
export function useServiceCta(reducedMotion: boolean, play: (go: () => void) => void) {
  const navigate = useNavigate();
  const busy = useRef(false);
  return useCallback(
    (event: MouseEvent<HTMLAnchorElement>, to: string) => {
      if (reducedMotion || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (busy.current) return;
      busy.current = true;
      play(() => {
        busy.current = false;
        navigate(to);
      });
    },
    [navigate, play, reducedMotion],
  );
}
