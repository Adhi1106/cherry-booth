// A bounded undo stack. Rapid repeats with the same key (a slider drag, typing) fold into one step.
export function createHistory({ limit = 30, foldWindow = 900, now = () => performance.now() } = {}) {
  const entries = [];
  let last = { key: null, at: 0 };

  return {
    entries,
    get length() {
      return entries.length;
    },
    // Returns true when a new step was recorded, false when it folded into the previous one.
    record(key, takeSnapshot) {
      const at = now();
      const repeat = Boolean(key) && key === last.key && at - last.at < foldWindow;
      last = { key, at };
      if (repeat) return false;
      entries.push(takeSnapshot());
      if (entries.length > limit) entries.shift();
      return true;
    },
    pop() {
      last = { key: null, at: 0 };
      return entries.pop();
    },
    dropOldest() {
      return entries.shift();
    },
  };
}
