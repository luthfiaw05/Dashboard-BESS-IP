// Smooth scrolling (GSAP ScrollSmoother) and helpers that work with or without it.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger, ScrollSmoother);

export { gsap, ScrollSmoother };

/** Scroll so the element's top sits `offset` px below the top of the window. */
export function scrollToElement(el: Element | null, offset = 0, smooth = true) {
  const smoother = ScrollSmoother.get();
  if (!el) return;
  if (smoother) {
    const wrapper = smoother.wrapper();
    if (wrapper.scrollTop) wrapper.scrollTop = 0;
    // Measured against what is on screen now (the content's current shift), so a scroll the
    // smoother has not drawn yet (e.g. the browser's own jump to a #link) is not counted twice.
    const shown = -(Number(gsap.getProperty(smoother.content(), "y")) || 0);
    const target = Math.max(0, el.getBoundingClientRect().top + shown - offset);
    if (smooth) smoother.scrollTo(target, true);
    else smoother.scrollTop(target);
    return;
  }
  el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
}
