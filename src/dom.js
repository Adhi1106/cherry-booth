export const $ = id => document.getElementById(id);

export function announce(id, message) {
  const element = $(id);
  element.textContent = message;
  element.hidden = !message;
}

export function setPressed(buttons, selectedButton) {
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button === selectedButton));
  }
}

export function playAnimation(element, className) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

export const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
