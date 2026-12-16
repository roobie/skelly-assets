---
type: breaking
---
A site's `openings` binding is a list of the closure's site ids rather than one id, so an opening can be shut by several parts moving together, such as a folding bus door's panels or a clamshell's halves. A consumer drives every site in one list on one clock, as one door.

Upgrade:
- Read each non-null value of a site's `openings` as a list of site ids, and open, shut and stop every site in it together.
