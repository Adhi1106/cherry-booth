import { layouts } from './layout.js';
import { themes } from './themes/index.js';

// Anonymous usage counts through Vercel Web Analytics. An event is a name from the list below
// plus, at most, which layout, theme or file format was used. Photos, captions, text, file
// names and booth links never go in: anything not on these lists is dropped before sending.
const values = {
  layout: new Set(layouts.map(layout => layout.id)),
  theme: new Set(themes.map(theme => theme.id)),
  format: new Set(['mp4', 'webm', 'gif']),
};

const events = {
  capture_started: ['layout', 'theme'],
  capture_finished: ['layout', 'theme'],
  layout_chosen: ['layout'],
  theme_chosen: ['theme'],
  strip_saved: ['layout', 'theme'],
  strip_shared: ['layout', 'theme'],
  strip_printed: ['layout', 'theme'],
  animation_exported: ['format'],
  shared_booth_created: ['layout', 'theme'],
  shared_booth_joined: [],
};

// Returns the event that may be sent, or null if the name is not one of ours.
export function cleanEvent(name, data = {}) {
  if (!Object.hasOwn(events, name)) return null;
  const safe = {};
  for (const key of events[name]) {
    if (values[key].has(data?.[key])) safe[key] = data[key];
  }
  return { name, data: safe };
}

// Page views are reported without the query or the fragment, so a shared-booth link can
// never ride along.
export function cleanPageview(event, origin) {
  if (!event || typeof event !== 'object') return null;
  let path = '/';
  try {
    path = new URL(event.url, origin).pathname;
  } catch {
    // Keep the root.
  }
  return { ...event, url: `${origin}${path}` };
}

export function track(name, data) {
  const event = cleanEvent(name, data);
  if (!event) return;
  try {
    window.va?.('event', event);
  } catch {
    // Counting must never get in the way of the booth.
  }
}

const isLocal = host => host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.local');

// Loads Vercel's script on the deployed site. Where Web Analytics is switched off the script
// is simply missing, events queue up unread, and the booth behaves exactly the same.
export function initAnalytics({ production = import.meta.env.PROD, host = location.hostname } = {}) {
  if (!production || isLocal(host) || document.getElementById('vercel-analytics')) return false;
  window.va ??= function va(...args) {
    (window.vaq ??= []).push(args);
  };
  window.va('beforeSend', event => cleanPageview(event, location.origin));
  const script = document.createElement('script');
  script.id = 'vercel-analytics';
  script.defer = true;
  script.src = '/_vercel/insights/script.js';
  script.addEventListener('error', () => {
    // Web Analytics is off for this deployment: stop queueing events nobody will read.
    script.remove();
    window.va = () => {};
    window.vaq = [];
  });
  document.head.append(script);
  return true;
}
