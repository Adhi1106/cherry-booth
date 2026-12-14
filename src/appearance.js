import { $, setPressed } from './dom.js';

// Light, dark or follow the system. Remembered on this device.
function readTheme() {
  try {
    return localStorage.getItem('cherry-booth-theme') ?? 'auto';
  } catch {
    return 'auto';
  }
}

export function initAppearance() {
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const buttons = Array.from($('theme-switch').querySelectorAll('button'));
  let theme = readTheme();

  function apply() {
    document.documentElement.dataset.theme = theme === 'auto' ? (scheme.matches ? 'dark' : 'light') : theme;
    setPressed(buttons, buttons.find(button => button.dataset.themeChoice === theme));
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      theme = button.dataset.themeChoice;
      apply();
      try {
        localStorage.setItem('cherry-booth-theme', theme);
      } catch {
        // The selected theme still applies for this visit.
      }
    });
  }
  scheme.addEventListener('change', apply);
  apply();
}
