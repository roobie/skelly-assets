---
type: breaking
---
The bogling's clips take grouped paths, so a game can list a group's choices (`standing/move/<name>`, `standing/attack/<name>`, `standing/flinch/<weight>`) before more ship. Its clips file and its rigged GLB's animations hold the same clips, moved; the old paths are gone.

Upgrade:
- Read the bogling's walk at `standing/move/trudge`, not `standing/walk`.
- Read its attack at `standing/attack/lunge-grab`, not `standing/attack`.
- Read its flinch at `standing/flinch/light`, not `standing/flinch`; it is the light one, a twitch that keeps the bogling moving.
- Play the rigged `bogling` GLB's animations under those names, since each is named by its clip's path.
