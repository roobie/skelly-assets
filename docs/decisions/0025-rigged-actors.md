---
read_if:
  - a consumer wants to play a mob's clips as glTF animations rather than pose its body itself
  - changing how a mob's clips are composed, or adding a clip kind
  - a rigged GLB animates differently from the clips file
---

# 25. Every mob ships a rigged GLB in a pack of its own, its clips baked to glTF animations

## Context

A mob ships as a static mesh with a body and a clips file, which a consumer poses itself by the rules of
`tools/actorCompose.mjs`. A game engine that plays glTF skins and animations, raylib among them, cannot use that
without reimplementing the composition, and some clips are not keyframes at all: overlays and joint deltas are
played over another pose, and an idle's motion is a set of oscillators on a live clock.

## Decision

Each mob pack has a parallel `<pack>.rigged` pack holding the mob's GLB skinned to a joint per bone, at the plain
GLB's logical path, and each manifest entry names it under `rigged`. As with smooth copies (decision 20), a separate
pack keeps the plain archives as they are, so a consumer that poses from clips loads nothing more, and an entry of its
own would give one mob two ids. The pack depends only on its mob pack, whose body, clips and genome the rigged file
is baked with. See `tools/layout.mjs`, `riggedPack`, and `tools/actorRig.mjs`.

Every clip becomes one animation, named by its path through the clips file, since that path is the name a consumer
of the clips already knows a clip by. A name over 31 characters fails the build, because raylib keeps no more and
would confuse two names that share their start.

A file of fixed keys can hold only one choice where a live consumer chooses at play time, so the bake states its
choices and keeps them in each animation's extras: overlays and joint deltas are composed over the stance's idle at
rest (the row's idle where a stance has several), with side 1, at the row's walk speed. An idle's motion is keyed
over the time all its oscillators take to come round together, so the animation loops without a seam. Every composed
clip is keyed within a quarter of a degree of its live composition at each joint: an idle at a step its oscillators
bound, and overlays and joint deltas by halving a gap where keying it straight would stray further, since their
curves are not known in closed form. Those also keep the root within a millimetre, because a crawler's root rises
and falls with whatever touches the ground. A gap is judged at many points with a margin, since such a root bends
sharply and both ways within one, and a composition that no halving can follow fails the build. The extras state both
tolerances. See `strays` in `tools/actorRigClips.mjs`.

The file is laid out for players that assume what a Blender export gives them, since those are what they are tested
on: the root joint hangs from a still armature node beside the mesh's, because raylib reads the root joint's parent
without asking whether it has one; a channel that never moves is still keyed at its animation's start and end, and a
clip of one pose holds it for a second, because raylib 5.5 reads a channel only between two key times; and every
channel holds its closing value a moment past the stated end, because raylib reads a time on the last key as the
second key's. Weights are normalised bytes, the smallest that glTF allows, because a vertex that hangs wholly on one
bone needs only 0 and 1, which bytes hold exactly.

Each animation's extras state how long it truly lasts. A player that resamples at a fixed rate, as raylib does, ends
a loop on a frame near that time, so a consumer that loops by counting frames drifts a little each round; one that
loops plays at its own clock's time modulo the stated length.

The data an actor's mesh carries beyond its surface go under attributes of the application's own names in both GLBs,
the plain one being the rigged one without its skin, because a generic player reads the standard ones for what glTF
says they are: alpha as see-through and a second UV set as coordinates. glTF also refuses a texture set that does not
start at 0.

## Consequences

A release holds a rigged archive beside each mob pack's, and every mob's history marks it updated once, since a
mob's hash now covers its rigged file (`tools/model-history.mjs`, `hashModels`).

An idle loops only once all its waves come round together, and a player that resamples every animation at a fixed
rate, as raylib does, holds a pose per frame of that. The shared breath takes 3.75 s rather than 3.5 s so that it,
the sway, the head's turn and the aggravated claw meet every 30 s rather than every 210 s, and an idle whose waves
would take longer fails the build.

A consumer that needs another side, base or speed for a composed clip still composes it from the clips file.
