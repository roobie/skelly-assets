---
type: changed
---
The build now proves every vehicle opening clear on the convex collision pieces as well as on the collision boxes, so a game may collide with either and still find each doorway or hatch as `docs/decisions/0028-vehicle-openings.md` promises.

A convex piece stands off the drawn voxels by up to a grain (31 mm), so the open door's own piece reached into the doorway at its hinge end. The doorways of every hinged front door of the vans and ambulances, of every door of every car-body car (front and rear), and of the trucks' cab and crew doors, now stop a grain further short of the pins, along the vehicle only. Every truck-cab doorway also starts a grain further on at its rear, where the jamb (the b-pillar's, the centre pillar's on a crew cab, or the crew cab's rear one) steps and its piece stands off the same way. No doorway changes in height.

Build cost: the opening proof reads each part's collision twice and takes about 3.3 s on the whole library, against 1.1 s before (steady runs of the proof over the same built tree, 4 cores, warm cache); a cold build of the library takes about 50 minutes, so the proof adds well under a percent. Nothing is added to the built output.
