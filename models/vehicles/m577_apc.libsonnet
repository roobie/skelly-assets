// Exterior silhouette blockout from the supplied illustration; no interior or functional mechanism claims.
local k = import 'kit.libsonnet';
local s = import 'm577_apc.spec.libsonnet';
local taxonomy = import 'tools/jsonnet/lib/taxonomy.libsonnet';
local box = k.box;
local finish = { paint:s.paint, frame:'steel-parkerized', dark:'plastic-black', rubber:'rubber-black', glass:'lens-smoke' };
local part(name, kg, pieces, anchors={}) = k.compound('m577_apc_'+name,kg,pieces,finish,anchors)+{voxelGrain:s.grain};
local breaks = std.set([s.rear,s.front,s.nose.footX,0.95,1.30,s.cab] + std.flattenArrays([
  [a.x-a.half,a.x-a.crownHalf,a.x+a.crownHalf,a.x+a.half] for a in s.arches
]));
local floor(x) = if x>=s.nose.footX then s.nose.footY+(x-s.nose.footX)/(s.front-s.nose.footX)*(s.nose.tipY-s.nose.footY)
  else if x>s.axles[0]+0.86 then s.belly+(x-s.axles[0]-0.86)/(s.nose.footX-s.axles[0]-0.86)*(s.nose.footY-s.belly) else s.belly;
local lower(x,mid) =
  local arch=[a for a in s.arches if std.abs(mid-a.x)<a.half];
  if std.length(arch)==0 then floor(x) else
  local a=arch[0]; local d=std.abs(x-a.x);
  if d<=a.crownHalf then a.crown else a.crown-(d-a.crownHalf)/(a.half-a.crownHalf)*(a.crown-a.shoulder);
local sides = [
  local a=breaks[i]; local b=breaks[i+1]; local mid=(a+b)/2;
  local loA=lower(a,mid); local loB=lower(b,mid); local hiA=s.sideHeight(a); local hiB=s.sideHeight(b);
  k.prism('flank_%d'%i,'paint',[[a,loA],[b,loB]]+(if hiB-loB>1e-6 then [[b,hiB]] else [])+[[a,hiA]],[s.half-0.10,s.half])
  for i in std.range(0,std.length(breaks)-2)
];
local roofX=[s.rear,0.95,1.30,s.cab];
local roofStrips=[{z:[-1.27,1.27],raise:0.20}] + std.flattenArrays([
  [local z=1.27+i*0.056; local high=0.20*(1-(i+0.5)/5);
   {z:if side==1 then [z,z+0.056] else [-z-0.056,-z],raise:high}
   for i in std.range(0,4)] for side in [-1,1]
]);
local roof = std.flattenArrays([
  local a=roofX[i]; local b=roofX[i+1]; local h=s.sideHeight((a+b)/2);
  [box('roof_centre_%d'%i,'paint',[a,h+0.12,-1.27],[b,h+0.20,1.27])]
  + k.bothSides([k.xPrism('roof_bevel_%d'%i,'paint',[[h+0.12,1.27],[h+0.20,1.27],[h,1.55],[h-0.08,1.55]],[a,b])])
  for i in [0,2]
])+[
  // Only the small three-axis step needs strip approximation; the long deck chamfers are planar.
  local a=0.95; local b=1.30; local ya=s.sideHeight(a)+strip.raise; local yb=s.sideHeight(b)+strip.raise;
  k.prism('roof_step_%d'%j,'paint',[[a,ya-0.08],[b,yb-0.08],[b,yb],[a,ya]],strip.z)
  for j in std.range(0,std.length(roofStrips)-1) for strip in [roofStrips[j]]
];
local faceX(y)=s.front-(y-s.nose.tipY)/(1.62-s.nose.tipY)*(s.front-s.cab);
local face(id,slot,low,high,z,back=-0.08,front=0) = k.prism(id,slot,
  [[faceX(low)+back,low],[faceX(low)+front,low],[faceX(high)+front,high],[faceX(high)+back,high]],z);
local rail=s.rail;
taxonomy.inherit({tags:{'vehicle-body':['armoured'],setting:['sci-fi']}},[
  part('chassis',2800,[
    box('floor','frame',[s.rear+0.08,s.belly,-1.02],[s.nose.footX,0.36,1.02]),
  ]+k.bothSides([
    box('stringer','frame',[s.rear+0.12,0.36,0.78],[s.cab,0.58,0.96]),
  ])),
  part('hull',3000,roof+k.bothSides(sides+[
    // Inboard pocket backs do not fill the four wheel openings.
    box('front_pocket_back','dark',[s.axles[0]-0.88,0.34,1.05],[s.axles[0]+0.88,1.62,1.10]),
    box('rear_pocket_back','dark',[s.axles[1]-0.88,0.34,1.05],[s.axles[1]+0.88,1.78,1.10]),
  ])+[
    box('rear_bulkhead','paint',[s.rear,s.belly,-s.half],[s.rear+0.10,1.78,s.half]),
  ]),
  part('nose',900,[
    k.prism('lower_face','paint',[[s.nose.footX-0.10,s.nose.footY],[s.nose.footX,s.nose.footY],[s.front,s.nose.tipY],[s.front-0.10,s.nose.tipY]],[-s.half,s.half]),
    // The reference's large sloping inset is armour, with only a narrow dark vision band at its top.
    face('inset_glacis','paint',1.02,1.43,[-1.35,-0.08],-0.11,-0.045),
    face('centre_bezel','paint',1.02,1.62,[-0.08,0.08],-0.10,0.045),
    face('near_bezel','paint',1.02,1.62,[-1.55,-1.35],-0.10,0.045),
    face('far_bezel','paint',1.02,1.62,[1.35,1.55],-0.10,0.045),
    face('window_mullion','paint',1.43,1.62,[-0.75,-0.67],-0.12,0),
    box('header','paint',[s.cab,1.62,-1.35],[s.cab+0.08,1.82,1.35]),
    box('weapon_well_floor','dark',[s.cab,1.10,0.08],[s.front-0.10,1.18,1.35]),
    box('weapon_well_back','paint',[s.cab,1.18,0.08],[s.cab+0.08,1.62,1.35]),
  ]),
  part('glazing',12,[
    face('backstop','dark',1.43,1.62,[-1.35,-0.08],-0.14,-0.07),
    face('glass_a','glass',1.46,1.59,[-1.32,-0.75],-0.07,-0.035),
    face('glass_b','glass',1.46,1.59,[-0.67,-0.11],-0.07,-0.035),
  ]),
  // Authored on +z and fitted mirrored onto the illustrated -z flank only.
  part('cab_door',80,[
    k.prism('door','paint',[[3.30,0.38],[4.16,0.38],[4.30,1.00],[3.57,1.49],[3.30,1.49]],[s.half,s.half+0.05]),
  ]),
  part('side_panel',30,[
    box('panel','paint',[-1.30,0.34,s.half],[1.30,1.30,s.half+0.04]),
    // Large dark vent envelopes only; slats, fasteners and service detail await silhouette approval.
    box('vent_rear','dark',[-1.20,0.65,s.half+0.04],[-0.70,1.20,s.half+0.065]),
    box('vent_front','dark',[0.65,0.65,s.half+0.04],[1.15,1.20,s.half+0.065]),
  ]),
  part('tyre',160,[
    k.turned('tyre','rubber','z',k.tyreProfile(s.wheel.width,s.wheel.rim,s.wheel.radius,0.10))+{sides:48},
  ],{axis:['tyre',[0.5,0.5,0.5]]}),
  part('wheel_disc',190,[
    k.turned('spindle','frame','z',k.disc(0.17,-0.20,0.30))+{sides:24},
    k.turned('cover','paint','z',k.disc(0.56,0.23,0.31))+{sides:48},
  ],{axis:['spindle',[0.5,0.5,0.4]]}),
  part('axle',150,[
    box('beam','frame',[-0.10,-0.10,-s.wheel.z],[0.10,0.10,s.wheel.z]),
    box('differential','frame',[-0.22,-0.15,-0.22],[0.22,0.15,0.22]),
  ]),
  part('roof_rail',200,k.bothSides([
    // Keep the return outside the rear roof corner instead of sweeping through the armour.
    local a=k.rad(90+i*90/12); local b=k.rad(90+(i+1)*90/12);
    local p(t,r)=[rail.x+r[0]*std.cos(t),rail.y+r[1]*std.sin(t)];
    k.prism('curve_%d'%i,'frame',[p(a,rail.inner),p(a,rail.outer),p(b,rail.outer),p(b,rail.inner)],[rail.z-0.065,rail.z+0.065])
    for i in std.range(0,11)
  ]+[
    box('roof_run','frame',[rail.x,rail.y+rail.inner[1],rail.z-0.065],[-1.20,rail.y+rail.outer[1],rail.z+0.065]),
    box('rear_run','frame',[rail.x-rail.outer[0],rail.low,rail.z-0.065],[rail.x-rail.inner[0],rail.y,rail.z+0.065]),
    box('roof_foot','frame',[-2.05,s.sideHeight(-1.90)+0.20,rail.z-0.10],[-1.75,rail.y+rail.inner[1],rail.z+0.10]),
    box('rear_foot','frame',[rail.x-rail.inner[0],0.35,rail.z-0.10],[s.rear,0.48,rail.z+0.10]),
  ])),
  part('roof_hatch',45,[
    k.prism('raised_envelope','paint',[[-0.45,1.98],[0.65,1.98],[0.55,2.18],[0.20,2.24],[-0.35,2.24]],[-0.40,0.40]),
  ]),
  part('turret_carriage',120,[
    box('saddle','frame',[-2.35,2.10,-0.56],[-1.25,2.20,0.56]),
    k.turned('ring','frame','y',k.disc(0.40,2.20,s.turret.bottom),[s.turret.x,0,0])+{sides:32},
  ]),
  part('roof_turret',450,[
    box('lower_envelope','paint',[-2.65,2.28,-0.58],[-1.02,2.48,0.58]),
    k.xPrism('chamfered_cap','paint',[[2.48,-0.58],[2.76,-0.40],[2.76,0.40],[2.48,0.58]],[-2.45,-1.20]),
    k.prism('front_cap','paint',[[-1.20,2.48],[-1.02,2.48],[-1.02,2.55],[-1.20,2.76]],[-0.40,0.40]),
    k.prism('rear_cap','paint',[[-2.65,2.48],[-2.45,2.48],[-2.45,2.76],[-2.65,2.55]],[-0.40,0.40]),
  ]),
  part('roof_guns',50,[
    box('breech_envelope','frame',[-1.24,2.40,-0.34],[-0.82,2.60,0.34]),
  ]+k.bothSides([
    k.turned('barrel_envelope','frame','x',k.disc(0.065,-0.82,-0.15),[0,2.50,0.22])+{sides:16},
  ])),
  part('nose_turret',90,[
    k.turned('pedestal','frame','y',k.disc(0.30,1.18,1.26),[4.00,0,0.76])+{sides:24},
    k.turned('envelope','paint','y',k.disc(0.40,1.26,1.54),[4.00,0,0.76])+{sides:32},
  ]),
  part('nose_guns',25,[
    box('breech_envelope','frame',[3.95,1.32,0.52],[4.30,1.47,1.00]),
  ]+[
    k.turned('barrel_%d'%i,'frame','x',k.disc(0.055,4.30,4.55),[0,1.39,0.63+i*0.26])+{sides:16}
    for i in [0,1]
  ]),
])
