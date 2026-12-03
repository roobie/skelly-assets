---
type: breaking
---
For mod authors: `gripOn` no longer turns a tool laid out along x onto +z, since sources are authored along +z; `gripAlongZ` is gone.

Upgrade:
- Add `forward: '+x'` to a row laid out along x that calls `gripOn`.
- Call `gripOn` where a row called `gripAlongZ`.
