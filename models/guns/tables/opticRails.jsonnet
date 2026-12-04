// The rails each optic's mount is made for, as the size classes platforms give them (platforms.jsonnet), so an optic
// certifies only on a gun whose rail is one of them. An optic not named here clamps any rail it clears.
local picatinny = (import 'picatinny.jsonnet').sizeClass;
local scopeBase = 'scope-base';
{
  // Their own clamps are cut to a Picatinny rail's profile and cross slots.
  holographic: [picatinny],
  'fixed-prism-4x': [picatinny],
  'digital-thermal': [picatinny],
  // Tube scopes held in rings, and rings are made for a Picatinny rail and for a pair of scope bases alike.
  'lpvo-1-6x': [picatinny, scopeBase],
  'high-mag-5-25x': [picatinny, scopeBase],
  // Its rings clamp a hunting rifle's own scope bases.
  'hunting-3-9x': [scopeBase],
}
