---
type: fixed
---
Building from source with the caches or `TMPDIR` on a setgid, group-writable disk keeps a build's own cache private, so its prune drops the entries the build did not use.
