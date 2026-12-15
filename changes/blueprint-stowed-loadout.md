---
type: added
---
A vehicle blueprint's fitting may carry an optional `stowed` map, slot id to item part, so the authoring tool keeps a load-out through open, move, rename, mirror, save and export. An empty map, a malformed id and any `behind` key are still refused, and a fitting with a load-out cannot be split into a mirrored pair until it is cleared. No built asset, placement or existing blueprint export changes. The game consumes the blueprint schema and the tool's export, so it would have to accept `stowed` before an export that carries a load-out can reach it.
