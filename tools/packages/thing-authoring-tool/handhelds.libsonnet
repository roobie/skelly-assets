local poses = import 'models/measures/handling.libsonnet';
local defaults = import 'models/measures/keys.libsonnet';
local params(values) = { [key]: std.toString(values[key]) for key in std.objectFields(values) };
local atom(id, family, massKg, dimensions, finish, solid='body') = {
  id: id,
  exportMass: 'parts',
  parts: [{ id: id, family: family, massKg: massKg, params: params(dimensions), finish: finish, ports: [] }],
  connections: [],
  handling: poses.inHand + { part: id, solid: solid },
};
local key(id, massKg, bowRadius, shaftLength, metal) = atom(id, 'key', massKg, {
  bowRadius: bowRadius, shaftLength: shaftLength,
} + defaults.key, { metal: metal }, 'shaft');
local melee(id, family, massKg, dimensions, finish) = {
  id: id,
  exportMass: 'parts',
  parts: [{ id: id, family: family, massKg: massKg, params: params(dimensions), finish: finish, ports: [] }],
  connections: [],
};
local datum(id, solid, fraction) = { part: id, solid: solid, fraction: fraction };
// A held melee weapon names the wield class it is held in; the build refuses a class the wields do not bake.
local held(id, solid, fraction, wield, hold=poses.grip.hold, roll=poses.grip.roll) = {
  handling: datum(id, solid, fraction) + { turn: poses.grip.turn, hold: hold, roll: roll, wield: wield },
};
{ params: params, atom: atom, key: key, melee: melee, datum: datum, held: held }
