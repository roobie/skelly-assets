// @ts-check
const { chromium } = await import('playwright');

/** @param {string[]} [args] */
export function launchChromium(args = []) {
  return chromium.launch({ headless: true, args });
}
