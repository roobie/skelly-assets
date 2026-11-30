local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
local worn = import 'packages/thing-authoring-tool/worn-taxonomy.libsonnet';
// Each garment's ground row comes from the one set file that draws it, so this file's key holds those sets and not all.
local ground = {
  leather_jacket: import 'models/catalogue/sets/batch-114.libsonnet',
  leather_gloves: import 'models/catalogue/sets/batch-123.libsonnet',
  combat_boots: import 'models/catalogue/sets/batch-099.libsonnet',
  tank_top: import 'models/catalogue/sets/batch-189.libsonnet',
  wizard_robe: import 'models/catalogue/sets/batch-115.libsonnet',
};
local finish(model) = worn.groundRow(ground[model], model).parts[0].finish;
local title(model) = worn.groundTitle(ground[model], model);
// A fitted template with its shells tagged as the garment they belong to.
local tagged(own, template) = template + { rows: worn.shells(own, template.rows) };
local paint = import 'packages/thing-authoring-tool/paintable.libsonnet';
local clothing(material, setting=['modern']) = { category: 'clothing', tags: { material: material, setting: setting } };
local items = {
  leather_jacket: tagged(clothing(['leather']), fit.torso('leather_jacket', finish('leather_jacket'), {
    collar: 'lapel', zipX: 0.035, belt: true, slots: { body: 'cloth', trim: 'cloth', fastener: 'zip' },
  }, title('leather_jacket'))),
  leather_gloves: tagged(clothing(['leather']), fit.hands('leather_gloves', finish('leather_gloves'), { cuff: 0.05, backRidges: 3 }, title('leather_gloves'))),
  combat_boots: tagged(clothing(['fabric', 'rubber']), fit.feet('combat_boots', finish('combat_boots'),
                                                                { room: 0.03, w: 0.105, s: 0.026, toe: 0.086, instep: 0.021, top: 0.13, laces: 6 }, { covers: ['sole'] }, title=title('combat_boots'))),
  // A shirt or jacket goes over it, so it takes the under layer.
  tank_top: tagged(clothing(['fabric']), fit.torso('tank_top', finish('tank_top'), {
    layer: 'under', top: 'straps', sleeves: 'none', zipX: null, pockets: 'none', slots: { body: 'cloth', trim: 'trim' },
  }, title('tank_top'))),
  wizard_robe: tagged(clothing(['fabric'], ['fantasy']), fit.robe('wizard_robe', finish('wizard_robe'), {
    stars: [[0.07, 0.56], [0.14, 0.5], [-0.13, 0.49]], moon: [-0.06, 0.53, 0.04],
  }, title('wizard_robe'))),
};
std.flattenArrays([if k == 'tank_top' then [paint.compound(row, ['cloth', 'trim']) for row in items[k].rows]
                   else items[k].rows for k in std.objectFields(items)])
