// The review page's entry point, which the model sheet calls through the page it drives (tools/model-sheet.mjs).
interface Window {
  look: typeof import('./look.mjs').look;
}
