// MCPL. Point at one control: a box around it, the rest of the page dimmed, a short label.
// One element, moved with transform. It re-measures only when the page scrolls, resizes or the control changes size;
// nothing runs while the page is still. It never blocks typing or clicking.
export const id = "pointer.box.v1";

export const css = `
.mcpl-pointer{position:fixed;top:0;left:0;z-index:2147483000;pointer-events:none;box-sizing:border-box;border:3px solid var(--mcpl-accent,#0b6e69);border-radius:10px;box-shadow:0 0 0 9999px var(--mcpl-dim,rgb(8 18 24/.5));transition:transform .18s ease,width .18s ease,height .18s ease;will-change:transform}
.mcpl-pointer[hidden]{display:none}
.mcpl-pointer-label{position:absolute;left:-3px;bottom:calc(100% + 6px);max-width:min(80vw,320px);padding:4px 10px;border-radius:8px;background:var(--mcpl-accent,#0b6e69);color:var(--mcpl-on-accent,#fff);font-weight:600;font-size:14px;line-height:1.3;font-family:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mcpl-pointer[data-below] .mcpl-pointer-label{bottom:auto;top:calc(100% + 6px)}
@media (prefers-reduced-motion:reduce){.mcpl-pointer{transition:none}}`;

const PAD = 6;

export function pointer(doc = document) {
  const view = doc.defaultView;
  const box = doc.createElement("div");
  const label = doc.createElement("div");
  box.className = "mcpl-pointer";
  box.hidden = true;
  box.setAttribute("aria-hidden", "true");
  label.className = "mcpl-pointer-label";
  box.append(label);
  doc.body.append(box);

  let target = null, queued = 0, last = "";
  const sizes = new view.ResizeObserver(() => schedule());

  function place() {
    queued = 0;
    if (!target) return;
    const r = target.getBoundingClientRect();
    const next = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;
    if (next === last) return;
    last = next;
    box.style.transform = `translate(${Math.round(r.left) - PAD}px,${Math.round(r.top) - PAD}px)`;
    box.style.width = `${Math.round(r.width) + PAD * 2}px`;
    box.style.height = `${Math.round(r.height) + PAD * 2}px`;
    box.toggleAttribute("data-below", r.top < 48);
  }
  function schedule() { if (!queued) queued = view.requestAnimationFrame(place); }

  return {
    point(el, text = "") {
      if (target) sizes.unobserve(target);
      else { view.addEventListener("scroll", schedule, { capture: true, passive: true }); view.addEventListener("resize", schedule, { passive: true }); }
      target = el;
      label.textContent = text;
      label.hidden = !text;
      sizes.observe(el);
      el.scrollIntoView({ block: "center", behavior: view.matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
      box.hidden = false;
      last = "";
      place();
    },
    clear() {
      if (!target) return;
      sizes.unobserve(target);
      view.removeEventListener("scroll", schedule, { capture: true });
      view.removeEventListener("resize", schedule);
      target = null;
      box.hidden = true;
    },
    remove() { this.clear(); sizes.disconnect(); box.remove(); },
  };
}
