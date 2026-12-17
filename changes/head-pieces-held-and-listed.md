---
type: breaking
---
The trooper, power, heavy and plate kit helmets, the riot helmet and the tank crew helmet are drawn to hold the doll's head like the other helmets, and every helmet that encloses the head is now listed in `models/head-meets.libsonnet`, which replaces `models/head-closures.libsonnet`. To hold the head with its padding, the tank crew helmet's cap is drawn 12.5% wider and the riot helmet 2.5% wider, its chin strap 5 mm forward, clear of the ear, and its dome turned in as many facets as its rim; the kit helmets keep their sizes, and every piece keeps its mass.

Upgrade:
- Seat the head gear listed in `models/head-meets.libsonnet` by its `brow` anchor at the bust's `brow` anchor, and read that file where you read `models/head-closures.libsonnet`.
