// Every module that mirrors state into the page registers a sync step here.
const steps = [];
let queued = false;

export function onRender(step) {
  steps.push(step);
}

export function render() {
  for (const step of steps) step();
}

export function queueRender() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    render();
  });
}
