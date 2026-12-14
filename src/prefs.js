// Small choices remembered on this device: timer, sound, which camera. Never photos.
const key = 'cherry-booth-prefs';
const defaults = { timer: 3, muted: false, facing: 'user', deviceId: null };

function read() {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? '{}');
    return {
      timer: [3, 5, 10].includes(stored.timer) ? stored.timer : defaults.timer,
      muted: stored.muted === true,
      facing: stored.facing === 'environment' ? 'environment' : 'user',
      deviceId: typeof stored.deviceId === 'string' ? stored.deviceId : null,
    };
  } catch {
    return { ...defaults };
  }
}

export const prefs = read();

export function setPref(name, value) {
  prefs[name] = value;
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // The choice still applies for this visit.
  }
}
