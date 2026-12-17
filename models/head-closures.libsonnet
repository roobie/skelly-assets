// The catalogue head pieces that close round the head, worn by their brow anchor as the showcase dresses them
// (models/dolls/player/doll.libsonnet), and how each meets the player bust's head, which tools/head-fit.mjs holds it
// to: 'clear', a hollow shell none of whose surface may lie inside the head; 'hide', a solid piece the head fills, so
// none of the head may show outside it; 'cap', a solid piece over the crown, which hides the head above the hairline
// and leaves the face open. A piece that hangs parts below where its closure holds it, as a cap's chin strap, names
// their slots under `clear`, and they must clear the head too. A piece seated by its brow anchor must be named here, in models/head-helmets.libsonnet or in
// models/head-seats.libsonnet, so none goes unchecked.
//
// Named here are the rigid head pieces drawn to hold the head (worn-fit.libsonnet, `fitting`): those whose walls run
// round the head's sides and back down past its eyes, closed or open at the face, which drawn as found would cut into
// it. A rigid piece not yet drawn so is not named, so the checker does not hold it to a fit it was never given. Hoods
// and coifs, cloth that drapes over the head rather than holding a shape round it, are never named.
{
  hardened_steel_heavy_close_helm: 'clear',
  hardened_steel_heavy_close_helm_visor_up: 'clear',
  hardened_steel_close_helm: 'clear',
  hardened_steel_close_helm_visor_up: 'clear',
  hardened_steel_light_close_helm: 'clear',
  hardened_steel_light_close_helm_visor_up: 'clear',
  high_carbon_steel_close_helm: 'clear',
  high_carbon_steel_heavy_close_helm: 'clear',
  high_carbon_steel_heavy_close_helm_visor_up: 'clear',
  hardened_sheet_steel_great_helm: 'clear',
  great_helm: 'clear',
  sheet_metal_great_helm: 'clear',
  sheet_metal_helmet: 'clear',
  cardboard_great_helm: 'hide',
  kabuto: 'clear',
  motorcycle_helmet: 'clear',
  motorcycle_helmet_visor_up: 'clear',
  barbute: 'hide',
  high_carbon_steel_light_close_helm_visor_up: 'hide',
  bronze_helmet: 'hide',
  chitin_helmet: 'hide',
  light_chitin_helmet: 'cap',
  corinthian_helm: 'hide',
  football_helmet: 'hide',
  eagle_helmet: 'cap',
  combat_helmet: { meets: 'cap', clear: ['strap'] },
  mild_steel_heavy_close_helm: 'hide',
  mild_steel_heavy_close_helm_visor_up: 'hide',
  mild_steel_close_helm: 'hide',
  mild_steel_close_helm_visor_up: 'hide',
  mild_steel_light_close_helm: 'hide',
  mild_steel_light_close_helm_visor_up: 'hide',
  airsoft_helmet: 'clear',
  tank_crew_helmet: 'cap',
  pot_helmet: 'cap',
  canning_pot_helmet: 'cap',
  stockpot_helmet: 'hide',
  tactical_full_helmet: 'hide',
  dragonhide_helmet: 'cap',
  oversized_dragonhide_helmet: 'cap',
  dragonscale_helmet: 'hide',
  dragonscale_helmet_visor_up: 'hide',
  oversized_dragonscale_helmet: 'hide',
  oversized_dragonscale_helmet_visor_up: 'hide',
}
