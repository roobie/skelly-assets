local b = import 'packages/thing-authoring-tool/handhelds.libsonnet';
local arm = import 'models/measures/arm.libsonnet';
local wield = import 'models/measures/wield.libsonnet';
local stow = import 'models/stowage.libsonnet';
local params = b.params, atom = b.atom, key = b.key, melee = b.melee, datum = b.datum, held = b.held;
local metalKey = { taxonomy: { category: 'keys', tags: { material: ['metal'] } } };
// Too small for the item grain, which draws it a few voxels across; the finest grain lets its shape read.
local fine = { voxelGrain: 0.002 };
// The sledgehammer is held in the wide grip, so its grip point is where the trailing hand closes, the palm against the
// knob's flare at the butt, and the leading hand closes the wide grip's spacing up the haft.
local sledge = {
  handleBack: 0.84, knobLength: 0.0588, handleTop: 0.0434, handleRadius: 0.016,
  headBottom: 0.005, headTop: 0.062, faceReach: 0.095, headDepth: 0.057,
};
local sledgeGrain = 0.004;
local sledgeGrip = sledge.knobLength + arm.palmWidth / 2;
local sledgeLeadMargin =
  sledge.handleBack + sledge.headBottom - (sledgeGrip + wield.wideGrip.leadSeat + arm.palmWidth / 2);
// A margin under a voxel could be drawn as the head, and the leading hand would then close on steel.
assert sledgeLeadMargin >= sledgeGrain
       : "the sledgehammer's leading palm keeps %g m of haft below the head, under a voxel" % sledgeLeadMargin;
[
  melee('crowbar', 'crowbar', 1.5, {
    back: 0.4, reach: 0.231, kickBack: 0.438, kickRise: 0.113, clawAt: 0.105, clawDrop: 0.129, thickness: 0.03, depth: 0.03,
  }, { body: 'steel-grey' }) + { title: 'Crowbar' } + held('crowbar', 'shaft-0', [0.174825174825, 0.5, 0.5], 'onehand') + stow.stows(stow.seat('hung-tool', [0.244, -0.144, 0], [0, -1, 0], [1, 0, 0])) + {
    voxelGrain: 0.004,
    taxonomy: { category: 'tools', tags: { material: ['metal'], setting: ['modern'] } },
    anchors: {
      strike: datum('crowbar', 'shaft-1', [0.876315789474, 0.842105263158, 0.5]),
      claw: datum('crowbar', 'shaft-3', [0.046296296296, 0.25, 0.5]),
    },
  },
  melee('hammer', 'hammer', 0.7, {
    handleBack: 0.273, handleRadius: 0.017, headBottom: 0.024, headTop: 0.094, faceReach: 0.1, clawReach: 0.1, headDepth: 0.044,
  }, { handle: 'wood-walnut', head: 'steel-grey' }) + { title: 'Hammer' } + held('hammer', 'handle', [0.258928571429, 0.5, 0.5], 'onehand') + {
    voxelGrain: 0.004,
    taxonomy: { category: 'tools', tags: { material: ['metal', 'wood'], place: ['workshop'], setting: ['modern'] } },
    anchors: {
      strike: datum('hammer', 'eye', [1, 0.533333333333, 0.5]),
      face: datum('hammer', 'face', [0.338235294118, 0, 0.545454545455]),
      claw: datum('hammer', 'claw', [0.558823529412, 1, 0.5]),
    },
  },
  melee('sledgehammer', 'sledgehammer', 4.5, sledge, { handle: 'wood-walnut', head: 'steel-grey' }) + { title: 'Sledgehammer' } + held('sledgehammer', 'handle', [sledgeGrip / (sledge.handleBack + sledge.handleTop), 0.5, 0.5], wield.wideGrip.class) + stow.stows(stow.seat('hung-tool', [0.064, -0.096, 0], [0, -1, 0], [1, 0, 0])) + {
    voxelGrain: sledgeGrain,
    taxonomy: { category: 'tools', tags: { material: ['metal', 'wood'], setting: ['modern'] } },
    anchors: {
      strike: datum('sledgehammer', 'head', [1, 0.5, 0.5]),
      face: datum('sledgehammer', 'head', [0.535714285714, 0.005208333333, 0.5]),
    },
  },
  melee('baseball_bat', 'bat', 0.9, {
    back: 0.352, front: 0.427, handleRadius: 0.0165, barrelRadius: 0.035, knobRadius: 0.019,
  }, { body: 'wood-birch' }) + { title: 'Baseball bat' } + held('baseball_bat', 'body', [0.066666666667, 0.5, 0.5], 'twohand', roll=0) + {
    anchors: { strike: datum('baseball_bat', 'body', [0.999102564103, 0.5, 0.5]) },
    voxelGrain: 0.004,
    taxonomy: { category: 'weapons', tags: { weapon: ['blunt'], material: ['wood'], setting: ['modern'] } },
  },
  melee('kabar', 'knife', 0.3, {
    back: 0.132, joinAt: 0.01, reach: 0.2205, spine: 0.014, drop: 0.016, thickness: 0.008, handleRadius: 0.014, guardHalf: 0.037, guardDepth: 0.014,
  }, { handle: 'rubber-black', guard: 'steel-blued', blade: 'steel-blued' }) + { title: 'Combat knife' } + held('kabar', 'handle', [0.407142857143, 0.5, 0.5], 'onehand', hold='forward', roll=0) + {
    anchors: { strike: datum('kabar', 'blade', [1, 0.5, 0.5]) },
    voxelGrain: 0.004,
    taxonomy: { category: 'weapons', keywords: ['military'], tags: { weapon: ['blade'], material: ['metal'], setting: ['modern'] } },
  },
  melee('kitchen_knife', 'knife', 0.15, {
    back: 0.115, joinAt: 0.01, reach: 0.247, spine: 0.015, drop: 0.028, thickness: 0.006, handleRadius: 0.011, guardHalf: 0.016, guardDepth: 0.012,
  }, { handle: 'plastic-black', guard: 'steel-stainless', blade: 'steel-stainless' }) + { title: 'Kitchen knife' } + held('kitchen_knife', 'handle', [0.491935483871, 0.5, 0.5], 'onehand', hold='forward', roll=0) + {
    voxelGrain: 0.004,
    anchors: { strike: datum('kitchen_knife', 'blade', [0.99625, 0.636363636364, 0.5]) },
  } + { taxonomy: { category: 'household', tags: { place: ['kitchen'] }, keywords: ['cooking'] } },
  melee('machete', 'knife', 0.55, {
    back: 0.274, joinAt: -0.15, reach: 0.245, spine: 0.02, drop: 0.05, thickness: 0.006, handleRadius: 0.014, guardHalf: 0.022, guardDepth: 0.014,
  }, { handle: 'wood-walnut', guard: 'steel-grey', blade: 'steel-grey' }) + { title: 'Machete' } + held('machete', 'handle', [0.612903225806, 0.5, 0.5], 'onehand', hold='forward', roll=0) + {
    anchors: {
      strike: datum('machete', 'blade', [1, 0.722222222222, 0.5]),
      edge: datum('machete', 'blade', [0.888888888889, 0.25, 0.5]),
    },
    voxelGrain: 0.004,
    taxonomy: { category: 'weapons', tags: { weapon: ['blade'], material: ['metal'], setting: ['modern'] } },
  },
  melee('wrench', 'wrench', 0.5, {
    back: 0.245, handleHalf: 0.0125, headAt: 0.02, jawAt: 0.055, reach: 0.105, headUp: 0.055, headDown: 0.035, gap: 0.022, depth: 0.014,
  }, { body: 'steel-grey' }) + { title: 'Wrench' } + held('wrench', 'handle', [0.640151515152, 0.5, 0.5], 'onehand') + {
    voxelGrain: 0.004,
    taxonomy: { category: 'tools', tags: { material: ['metal'], place: ['workshop'], setting: ['modern'] } },
    anchors: { strike: datum('wrench', 'fixed-jaw', [1, 0, 0.5]) },
  },
  melee('steel_pipe', 'steelPipe', 1.8, { length: 0.927, radius: 0.0165, bendDrop: 0.1 }, { body: 'steel-grey' }) + { title: 'Steel pipe' } + held('steel_pipe', 'tube', [0, 0.5, 0.5], 'twohand', roll=0) + {
    anchors: { strike: datum('steel_pipe', 'bend', [0.972222222222, 0.5, 0]) },
    voxelGrain: 0.004,
    taxonomy: { category: 'weapons', tags: { weapon: ['blunt'], material: ['metal'], setting: ['modern'] } },
  },
  melee('flashlight', 'flashlight', 0.25, {
    length: 0.2, bodyRadius: 0.022, headRadius: 0.033, headLength: 0.05, lensDepth: 0.006,
  }, { body: 'polymer-black', lens: 'plastic-white' }) + { title: 'Flashlight' } + { voxelGrain: 0.004, taxonomy: { category: 'lighting', tags: { material: ['plastic'], setting: ['modern'] } } },
  atom('compass', 'compass', 0.120, { radius: 0.03, height: 0.009, bezelHeight: 0.004, dialHeight: 0.001 }, { body: 'plastic-black', bezel: 'steel-grey', dial: 'paint-cream', lubber: 'plastic-white' }, 'body') + { title: 'Compass' } + {
    display: { part: 'compass', solid: 'dial', fraction: [0.5, 1, 0.5], normal: [0, 1, 0], up: [0, 0, -1] },
    anchors: { needle_mount: { part: 'compass', solid: 'dial', fraction: [0.5, 1, 0.5] } },
    taxonomy: { category: 'tools', tags: { material: ['plastic', 'metal'], setting: ['modern'] } },
  } + fine,
  local carrier = atom('lighter', 'lighter', 0.019, { width: 0.024, height: 0.055, depth: 0.012, capHeight: 0.009 }, { body: 'plastic-clear-red', cap: 'steel-grey', wheel: 'steel-grey' }) + { title: 'Lighter' };
  local port(id, gender, pos, normal) = { id: id, mount: 'fuel-fill', gender: gender, pos: pos, normal: normal, up: [1, 0, 0], required: true };
  carrier + {
    voxelGrain: 0.002,
    taxonomy: { category: 'lighting', keywords: ['fire-starting'], tags: { material: ['plastic'], setting: ['modern'] } },
    parts: [
      carrier.parts[0] + { ports: [port('fill', 'female', [0, 0.005, 0], [0, 1, 0])] },
      { id: 'fuel_fill', family: 'block', massKg: 0.001, params: params({ width: 0.014, height: 0.04, depth: 0.008 }), finish: { body: 'fuel-amber' }, ports: [port('base', 'male', [0, 0, 0], [0, -1, 0])] },
    ],
    connections: [{ from: 'lighter.fill', to: 'fuel_fill.base' }],
  },
  atom('matches', 'matchbox', 0.020, { width: 0.055, height: 0.015, depth: 0.035, sleeve: 0.004 }, { tray: 'paperboard-tan', sleeve: 'paint-terracotta', striker: 'paperboard-brown' }, 'tray') + { title: 'Matches' } + { taxonomy: { category: 'lighting', keywords: ['fire-starting'], tags: { material: ['paper'], setting: ['modern'] } } } + fine,
  key('dad_cabin_key', 0.010, 0.012, 0.038, 'steel-grey') + { title: 'Dad\'s cabin key' } + metalKey + fine,
  key('pharmacy_key', 0.010, 0.011, 0.039, 'brass') + { title: 'Pharmacy key' } + metalKey + fine,
  key('camp_armoury_key', 0.010, 0.014, 0.043, 'steel-parkerized') + { title: 'Camp armoury key' } + metalKey + fine,
  key('camp_hq_safe_key', 0.010, 0.010, 0.040, 'brass') + { title: 'Camp HQ safe key' } + metalKey + fine,
  key('shed_key', 0.010, 0.012, 0.038, 'steel-grey') + { title: 'Shed key' } + metalKey + fine,
  key('police_armoury_key',0.010, 0.014, 0.043, 'steel-blued') + { title: 'Police armoury key' } + metalKey + fine,
  atom('gauntlet_lab_entry_card', 'keycard', 0.005, { width: 0.085, height: 0.055, thickness: 0.001, stripeHeight: 0.012 }, { card: 'plastic-white', stripe: 'plastic-blue' }, 'card') + { title: 'Gauntlet lab entry card' } + {
    taxonomy: { category: 'keys', tags: { material: ['plastic'] } },
  } + fine,
]
