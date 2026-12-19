---
read_if:
  - changing how the doll stands, idles, walks, jumps or lies, or adding a walk
  - a game's figure slides its feet, or needs a gait the doll does not ship
  - widening a limit of the doll's rig, or a pose asks the root past one
---

# 21. The doll walks by a gait in code and jumps by keys in content, both baked into clips

## Context

ahg3 takes its figure's clips from a pinned release rather than making them in-game, so the doll needs to stand, idle,
walk and lie down as ahg3's figure does. ahg3 draws that with FigureGait, arpg1's avatar gait, whose look its owner
has judged; mobgen's humanoid walk, which already plays on the doll, is a zombie's shamble. The doll's rig has joint
limits ahg3's figure lacks.

## Decision

The walks are generated, not keyed: a planted foot keeps pace with the ground only for the legs a stride was worked
out on, and the doll's legs are measured off its built parts, so key frames would slide its feet whenever the body's
proportions change. The gait's maths is code and every number that is taste, swing, knee lift, arm share, lean,
frames, nominal pace and the still poses, is content. Clips are baked so a game plays them without the solver
(decision 0010), each walk in place with the stride a loop covers, as every walk loop in the tree states one.

A move with no foot keeping pace with the ground, such as a jump, is keyed poses in content instead, since no stride
ties it to the legs' proportions. Each keyed clip starts from and ends in a frame of another clip and states where it
is off the ground, so a game chains the clips and moves the figure through the air itself. A move made on either foot
is keyed once and mirrored in code, so its two sides cannot drift apart.

Where FigureGait asks past the rig, the rig's terms win without losing the look: a lean is taken at the hips first, so
a long back swing keeps within the hip's extension while the feet land where FigureGait's do, and a foot is held as
level as its ankle allows. The root's pitch is the body's attitude in the world rather than a joint, so its limit
lets a figure lie on its front or back.

## Consequences

A rebuilt doll with longer legs walks with a longer stride and the same planted feet, and a consumer reads the new
stride from the clip. Retuning a walk is an edit to its numbers. A gait FigureGait cannot draw, such as a crawl, needs
code here before it can be content. A keyed clip does not follow the legs: a rebuilt doll keeps its jump's angles, and
a take-off or landing in stride is drawn for frames of the run, so it is retuned with the run's numbers. Its short
contact is keyed for the run's nominal pace, so a game running the figure faster or slower accepts the planted foot
sliding off the ground's pace for those few frames, rather than the clip carrying a gait of its own.
