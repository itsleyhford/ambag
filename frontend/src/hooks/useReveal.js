// frontend/src/hooks/useReveal.js
// Adds data-visible="true" to an element the first time it scrolls into view.
// CSS (.reveal in styles/motion.css) uses that to fade and slide it in.
import { useEffect, useRef } from "react";

export function useReveal() {
  const ref = useRef(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    // Old browsers without IntersectionObserver just show everything.
    if (!("IntersectionObserver" in window)) {
      element.dataset.visible = "true";
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          element.dataset.visible = "true";
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return ref;
}
