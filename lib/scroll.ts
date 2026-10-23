/**
 * Smooth custom easing scroll utility matching DevPulse cubic-bezier(0.16, 1, 0.3, 1)
 */
export function smoothScrollTo(targetId: string, duration = 360, offset = 76) {
  if (typeof window === "undefined") return;

  const target = document.getElementById(targetId);
  if (!target) return;

  const startY = window.pageYOffset || document.documentElement.scrollTop;
  const targetRect = target.getBoundingClientRect();
  const targetY = targetRect.top + startY - offset;
  const distance = targetY - startY;

  // Custom easing: cubic-bezier(0.16, 1, 0.3, 1) approximation (swift out-quart)
  const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

  let startTime: number | null = null;

  const step = (currentTime: number) => {
    if (startTime === null) startTime = currentTime;
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const easeProgress = easeOut(progress);

    window.scrollTo(0, startY + distance * easeProgress);

    if (progress < 1) {
      window.requestAnimationFrame(step);
    } else {
      // Update browser history hash cleanly without causing a jump
      window.history.pushState(null, "", `#${targetId}`);

      // Apply subtle highlight animation to guide user's focus
      const highlightEl = target.querySelector(".surface-card") || target;
      highlightEl.classList.remove("anim-target-highlight");
      // Force reflow
      void (highlightEl as HTMLElement).offsetWidth;
      highlightEl.classList.add("anim-target-highlight");
    }
  };

  window.requestAnimationFrame(step);
}
