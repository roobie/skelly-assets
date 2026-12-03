// The everyday clothes' worn shells, fitted round the player body by the worn-fit templates. Their finishes are the
// figure's own worn colours rather than the ground rows'.
local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
local worn = import 'packages/thing-authoring-tool/worn-taxonomy.libsonnet';
local paint = import 'packages/thing-authoring-tool/paintable.libsonnet';
// The ground rows these shells reuse the titles of.
local ground = import 'models/catalogue/sets/clothing-bags.libsonnet';
local jacket = import 'models/measures/jacket.libsonnet';
local clothing(material) = { category: 'clothing', tags: { material: material, setting: ['modern'] } };
local jacketShells = fit.torso('jacket', { cloth: 'cloth-shirt-player', trim: 'cloth-charcoal', fastener: 'steel-grey' }, jacket, worn.groundTitle(ground, 'jacket'));
// Soft cloth under the jacket, its hood lying flat enough on the back that the over-jacket gear clears it.
local hoodieShells = fit.torso('hoodie', { cloth: 'cloth-red', trim: 'cloth-charcoal' }, {
  round: 0.01, collar: 'none', zipX: null, pockets: 'kangaroo', hood: 0.03,
  slots: { body: 'cloth', trim: 'trim', hood: 'cloth', lining: 'cloth' },
}, worn.groundTitle(ground, 'hoodie'));
local jeansShells = fit.trousers('jeans', { cloth: 'cloth-pants-player', trim: 'cloth-charcoal' }, title=worn.groundTitle(ground, 'jeans'));
// Rubber boots stand loose over trousers.
local rubberBoots = fit.feet('rubber_boots', { upper: 'rubber-black', toe: 'rubber-black', sole: 'rubber-offblack', collar: 'rubber-offblack' },
                             { room: 0.03, w: 0.13, s: 0.025, toe: 0.085, instep: 0.02, top: 0.29, laces: 0 }, { ease: 0.016, covers: ['sole'] }, worn.groundTitle(ground, 'rubber_boots'));
// High-tops: a shoe that stopped below the ankle bone would pass beneath it, so the probe would take it as covered.
// The vamp rises past the ankle, up inside the shaft, which stands off the shin to clear it, so the shaft's base
// lifting off the vamp as the ankle flexes does not bare the ankle's cap.
local sneakers = fit.feet('sneakers', { upper: 'cloth-pants-player', toe: 'rubber-black', sole: 'rubber-black', collar: 'rubber-black' },
                          { room: 0.03, w: 0.13, s: 0.025, toe: 0.075, instep: 0.02, top: 0.065, laces: 0 }, { ease: 0.006 }, worn.groundTitle(ground, 'sneakers'));
[paint.compound(row, if std.startsWith(row.id, 'jeans_') then ['cloth'] else ['cloth', 'trim'])
 for row in worn.shells(clothing(['fabric']), jacketShells.rows + hoodieShells.rows + jeansShells.rows)]
+ [paint.compound(row, ['upper', 'sole']) for row in worn.shells(clothing(['rubber']), rubberBoots.rows)
   + worn.shells(clothing(['fabric', 'rubber']), sneakers.rows)]
