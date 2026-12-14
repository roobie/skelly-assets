// @ts-check

/**
 * Shares one load between its callers and keeps what succeeds, but never a failure: what failed is often repaired while
 * the process or page lives on, so the next call has to try again.
 * @template T
 * @param {() => Promise<T>} load
 */
export function retryableMemo(load) {
  /** @type {Promise<T> | undefined} */
  let held;
  return {
    /** @returns {Promise<T>} */
    get() {
      if (held) return held;
      const attempt = load();
      held = attempt;
      attempt.catch(() => {
        // A load that `clear` already dropped must not take its successor with it.
        if (held === attempt) held = undefined;
      });
      return attempt;
    },
    clear() {
      held = undefined;
    },
  };
}
