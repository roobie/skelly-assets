---
type: added
---
The doll can leave the ground: `doll.locomotion.json` gains `jump` (a crouch and push-off from the stand, off the ground 0.13 s in) and `run_jump_left` and `run_jump_right` (a drive off the run's planted left or right foot, off the ground 0.13 s in, so a running figure waits at most half a stride to jump), all into `fall` (a 1.2 s loop in the air, arms out and legs drawn up), and `land` (the knees and hips giving and coming back up to the stand) and `run_land` (meeting the ground in stride, back into the run), both from any frame of `fall`. Each plays in place while the game moves the figure: `airborneSimSeconds` says where a clip is off the ground, `launchMetresPerSecond` how fast a take-off sends the hips up, and `from` and `into` name the frame of another clip (`{ clip, frame }`) that a clip starts from or ends in, so a game chains them without a pop. The clips in stride keep the planted foot at the run's `speedMetresPerSecond`.

`skelly.body/motions/doll.locomotion.json` grows from 65579 to 125081 bytes.
