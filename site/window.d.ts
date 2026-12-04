// The entry points of the pages the tools drive: the review page, which the model sheet calls (tools/model-sheet.mjs),
// and the posing page, which the pose sheet and the clearance sweep call and whose controls take `showPose`.
interface Window {
  look: typeof import('./look.mjs').look;
  posed: typeof import('./pose.mjs').posed;
  showPose: import('./pose.mjs').PoseShow;
}
