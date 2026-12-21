// MCPL. Wire the controls a layout rendered. Reports which control was used; applies nothing itself.
export function attach(root, onAction) {
  const timers = [];
  const stop = () => timers.splice(0).forEach(clearInterval);
  const fire = (control) => { stop(); onAction(control); };
  root.querySelectorAll("[data-mcpl-action]").forEach((button) => {
    button.addEventListener("click", () => fire(button.dataset.mcplAction));
    const seconds = Number(button.dataset.mcplCountdown);
    if (!seconds) return;
    const label = button.textContent;
    let left = seconds;
    const show = () => { button.textContent = `${label} in ${left}`; };
    show();
    timers.push(setInterval(() => { left -= 1; left > 0 ? show() : fire(button.dataset.mcplAction); }, 1000));
  });
  return stop;
}
