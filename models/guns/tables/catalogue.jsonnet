// The closed gun-part catalogue. Every entry authors one mass. A row only selects that mass for the parts whose resolved
// params contain its `match`. An item also fixes its construction params and finish, so a design can name it and it
// exports as its own loose part; its `match` is the subset of those params that selects it for unconverted designs.
local appearance = import 'appearance.jsonnet';
local row(id, family, match, massKg) = { id: id, family: family, match: match, massKg: massKg };
local item(id, family, selector, params, massKg, profile) =
  row(id, family, { [key]: params[key] for key in selector }, massKg)
  + { params: params, finish: appearance.gun.profileFinishes[profile] };
// A modular AR-15 item: its family is the AR-15 frame's family for that role, and its mass is the frame table's.
local ar15Masses = (import 'ar15.jsonnet').masses;
local ar15Item(id, role, params) =
  item(id, 'ar15-' + role, std.objectFields(params), params, ar15Masses[id].kg, 'ar');
{
  // Pose and placement never select a part or its mass; an item leaves them to the assembly instance.
  placementParams: ['pose', 'muzzleInsetRatio', 'chamberIndex', 'frontSightMuzzleInsetRatio'],
  parts: [
    item('receiver_ak', 'ak-receiver', [], { action: 'bolt', feed: 'box', bore: 'S', section: 'ak' }, 0.85, 'ak') + { title: 'AK receiver' },
    item('receiver_ar', 'receiver', ['section', 'actionFrame'], {
      section: 'ar', action: 'auto', actionFrame: 'small', feed: 'box', bore: 'M', chargingHandle: 'rear-top',
      boltHandle: 'rest', rail: 'full', magazineWell: 'standard', integral: 'no', boltHandleProfile: 'standard',
      handleStyle: 'auto', carrierPattern: 'ar', stockStyle: 'm4', boltCalibre: '308-winchester',
    }, 0.9, 'ar'),
    item('receiver_ar_large', 'receiver', ['section', 'actionFrame'], {
      section: 'ar', action: 'auto', actionFrame: 'large', feed: 'box', bore: 'M', chargingHandle: 'rear-top',
      boltHandle: 'rest', rail: 'full', magazineWell: 'standard', integral: 'no', boltHandleProfile: 'standard',
      handleStyle: 'auto', carrierPattern: 'ar', stockStyle: 'm4', boltCalibre: '308-winchester',
    }, 1.15, 'ar') + { title: 'Heavy AR receiver' },
    item('receiver_pump', 'receiver', ['section'], {
      section: 'pump', action: 'pump', actionFrame: 'small', feed: 'tube', bore: 'L', chargingHandle: 'side',
      boltHandle: 'rest', rail: 'none', magazineWell: 'standard', integral: 'no', boltHandleProfile: 'standard',
      handleStyle: 'auto', carrierPattern: 'pump', stockStyle: 'tapered', boltCalibre: '308-winchester',
    }, 0.9, 'pump-shotgun') + { title: 'Pump-action receiver' },
    item('receiver_sporter', 'receiver', ['section', 'magazineWell'], {
      section: 'sporter', action: 'bolt', actionFrame: 'small', feed: 'top', bore: 'M', chargingHandle: 'side',
      boltHandle: 'rest', rail: 'full', magazineWell: 'recessed', boltHandleProfile: 'sporter', handleStyle: 'auto',
      carrierPattern: 'bolt', stockStyle: 'sporting', integral: 'yes', boltCalibre: '308-winchester',
    }, 0.7, 'hunting-rifle') + { title: 'Hunting rifle receiver' },
    row('receiver-compact-smg', 'receiver', { section: 'compact-smg' }, 0.7),
    row('receiver-polymer-smg', 'receiver', { section: 'polymer-smg' }, 0.6),
    row('receiver-bolt', 'receiver', { section: 'standard', action: 'bolt' }, 0.85),
    row('receiver-battle', 'receiver', { section: 'standard', action: 'auto', carrierPattern: 'barrett' }, 1.1),
    row('receiver-smg', 'receiver', { section: 'standard', action: 'auto', carrierPattern: 'smg' }, 0.7),
    item('charging_handle_ar', 'ar-charging-handle', ['actionFrame'], { actionFrame: 'small' }, 0.06, 'ar'),
    item('charging_handle_ar_large', 'ar-charging-handle', ['actionFrame'], { actionFrame: 'large' }, 0.07, 'ar') + { title: 'Heavy AR charging handle' },
    item('bolt_carrier_ak', 'bolt-carrier', ['pattern'], {
      pattern: 'ak', handleStyle: 'auto', handleProfile: 'standard', feed: 'box', section: 'ak', bore: 'S',
      action: 'bolt', actionFrame: 'small', boltCalibre: '308-winchester',
    }, 0.52, 'ak') + { title: 'AK bolt carrier' },
    item('bolt_carrier_ar', 'bolt-carrier', ['pattern', 'actionFrame'], {
      pattern: 'ar', actionFrame: 'small', handleStyle: 'auto', handleProfile: 'standard', feed: 'box', section: 'ar',
      bore: 'M', action: 'auto', boltCalibre: '308-winchester',
    }, 0.33, 'ar'),
    item('bolt_carrier_ar_large', 'bolt-carrier', ['pattern', 'actionFrame'], {
      pattern: 'ar', actionFrame: 'large', handleStyle: 'auto', handleProfile: 'standard', feed: 'box', section: 'ar',
      bore: 'M', action: 'auto', boltCalibre: '308-winchester',
    }, 0.45, 'ar') + { title: 'Heavy AR bolt carrier' },
    item('bolt_carrier_bolt', 'bolt-carrier', ['pattern'], {
      pattern: 'bolt', handleStyle: 'auto', handleProfile: 'sporter', feed: 'top', section: 'sporter', bore: 'M',
      action: 'bolt', actionFrame: 'small', boltCalibre: '308-winchester',
    }, 0.35, 'hunting-rifle') + { title: 'Bolt-action bolt' },
    row('bolt-carrier-battle', 'bolt-carrier', { pattern: 'barrett' }, 0.45),
    item('bolt_carrier_pump', 'bolt-carrier', ['pattern'], {
      pattern: 'pump', handleStyle: 'auto', handleProfile: 'standard', feed: 'tube', section: 'pump', bore: 'L',
      action: 'pump', actionFrame: 'small', boltCalibre: '308-winchester',
    }, 0.2, 'pump-shotgun') + { title: 'Pump-action bolt carrier' },
    row('bolt-carrier-smg', 'bolt-carrier', { pattern: 'smg' }, 0.4),
    row('bolt-handle-standard', 'bolt-handle-arm', { handleProfile: 'standard' }, 0.07),
    item('bolt_handle_sporter', 'bolt-handle-arm', ['handleProfile'], {
      handleProfile: 'sporter', section: 'sporter', feed: 'top', bore: 'M', action: 'bolt', boltCalibre: '308-winchester',
    }, 0.07, 'hunting-rifle') + { title: 'Hunting rifle bolt handle' },
    row('bolt-handle-awm', 'bolt-handle-arm', { handleProfile: 'awm' }, 0.1),
    row('bolt-knob-standard', 'bolt-handle-knob', { handleProfile: 'standard' }, 0.025),
    item('bolt_knob_sporter', 'bolt-handle-knob', ['handleProfile'], {
      handleProfile: 'sporter', section: 'sporter', feed: 'top', bore: 'M', action: 'bolt', boltCalibre: '308-winchester',
    }, 0.025, 'hunting-rifle') + { title: 'Hunting rifle bolt knob' },
    row('bolt-knob-awm', 'bolt-handle-knob', { handleProfile: 'awm' }, 0.04),
    row('smg-handle', 'smg-handle', {}, 0.04),
    item('lower_ak', 'lower', ['layout'], {
      layout: 'ak', actionFrame: 'small', triggerGuard: 'present', magazineWell: 'standard',
      magazineProfile: 'ak-curved', magazineOrientation: 'straight', integral: 'no', section: 'ak',
      boltCalibre: '308-winchester',
    }, 0.25, 'ak') + { title: 'AK lower receiver' },
    item('lower_ar', 'lower', ['layout', 'actionFrame'], {
      layout: 'ar', actionFrame: 'small', triggerGuard: 'present', magazineWell: 'standard',
      magazineProfile: 'stanag-straight', magazineOrientation: 'straight', integral: 'no', section: 'ar',
      boltCalibre: '308-winchester',
    }, 0.35, 'ar'),
    item('lower_ar_large', 'lower', ['layout', 'actionFrame'], {
      layout: 'ar', actionFrame: 'large', triggerGuard: 'present', magazineWell: 'standard',
      magazineProfile: 'sr25-straight', magazineOrientation: 'straight', integral: 'no', section: 'ar',
      boltCalibre: '308-winchester',
    }, 0.4, 'ar') + { title: 'Heavy AR lower receiver' },
    item('lower_pump', 'lower', ['layout'], {
      layout: 'pump', actionFrame: 'small', triggerGuard: 'present', magazineWell: 'standard', magazineProfile: 'standard',
      magazineOrientation: 'straight', integral: 'no', section: 'pump', boltCalibre: '308-winchester',
    }, 0.15, 'pump-shotgun') + { title: 'Shotgun lower receiver' },
    row('lower-thumbhole', 'lower', { layout: 'thumbhole' }, 0.2),
    row('lower-trigger', 'lower', { layout: 'trigger' }, 0.2),
    item('lower_sporter', 'lower', ['layout', 'section', 'magazineWell'], {
      layout: 'conventional', section: 'sporter', actionFrame: 'small', triggerGuard: 'present', magazineWell: 'recessed',
      magazineProfile: 'standard', magazineOrientation: 'straight', integral: 'yes', boltCalibre: '308-winchester',
    }, 0.18, 'hunting-rifle') + { title: 'Hunting rifle lower body' },
    row('lower-compact-smg', 'lower', { layout: 'conventional', section: 'compact-smg' }, 0.2),
    row('lower-polymer-smg', 'lower', { layout: 'conventional', section: 'polymer-smg' }, 0.2),
    row('lower-conventional', 'lower', { layout: 'conventional', section: 'standard' }, 0.25),
    row('barrel-ak-short', 'barrel', { section: 'ak', length: 'S' }, 0.6),
    item('barrel_ak_medium', 'barrel', ['section', 'length'], {
      section: 'ak', length: 'M', profile: 'standard', muzzle: 'threaded', frontSightStyle: 'ak', handguardLength: 'M',
      handguardLayout: 'ak', bore: 'S', actionFrame: 'small', tubeLengthPercent: '75',
    }, 0.7, 'ak') + { title: 'Medium AK barrel' },
    row('barrel-ak-long', 'barrel', { section: 'ak', length: 'L' }, 0.85),
    row('barrel-ar-short', 'barrel', { section: 'ar', length: 'S' }, 0.75),
    item('barrel_ar_medium', 'barrel', ['section', 'length', 'actionFrame'], {
      section: 'ar', length: 'M', profile: 'standard', muzzle: 'threaded', frontSightStyle: 'ar', handguardLength: 'M',
      handguardLayout: 'ar', bore: 'M', actionFrame: 'small', tubeLengthPercent: '75',
    }, 0.95, 'ar'),
    item('barrel_ar_large_medium', 'barrel', ['section', 'length', 'actionFrame'], {
      section: 'ar', length: 'M', profile: 'standard', muzzle: 'threaded', frontSightStyle: 'ar', handguardLength: 'M',
      handguardLayout: 'ar', bore: 'M', actionFrame: 'large', tubeLengthPercent: '75',
    }, 1.15, 'ar') + { title: 'Medium heavy AR barrel' },
    row('barrel-ar-long', 'barrel', { section: 'ar', length: 'L', actionFrame: 'small' }, 1.15),
    item('barrel_ar_large_long', 'barrel', ['section', 'length', 'actionFrame'], {
      section: 'ar', length: 'L', profile: 'standard', muzzle: 'threaded', frontSightStyle: 'ar', handguardLength: 'L',
      handguardLayout: 'standard', bore: 'M', actionFrame: 'large', tubeLengthPercent: '75',
    }, 1.45, 'ar') + { title: 'Long heavy AR barrel' },
    row('barrel-pump-short', 'barrel', { section: 'pump', length: 'S' }, 0.7),
    item('barrel_pump_medium', 'barrel', ['section', 'length'], {
      section: 'pump', length: 'M', profile: 'standard', muzzle: 'threaded', frontSightStyle: 'ar', handguardLength: 'M',
      handguardLayout: 'standard', bore: 'L', actionFrame: 'small', tubeLengthPercent: '75',
    }, 0.8, 'pump-shotgun') + { title: 'Medium shotgun barrel' },
    row('barrel-pump-long', 'barrel', { section: 'pump', length: 'L' }, 0.95),
    row('barrel-sporter-short', 'barrel', { section: 'sporter', length: 'S' }, 0.5),
    row('barrel-sporter-medium', 'barrel', { section: 'sporter', length: 'M' }, 0.7),
    item('barrel_sporter_long', 'barrel', ['section', 'length'], {
      section: 'sporter', length: 'L', profile: 'standard', muzzle: 'threaded', frontSightStyle: 'sporting',
      handguardLength: 'L', handguardLayout: 'standard', bore: 'M', actionFrame: 'small', tubeLengthPercent: '75',
    }, 0.85, 'hunting-rifle') + { title: 'Long hunting rifle barrel' },
    row('barrel-compact-smg', 'barrel', { section: 'compact-smg' }, 0.3),
    row('barrel-polymer-smg', 'barrel', { section: 'polymer-smg' }, 0.25),
    item('barrel_pistol', 'barrel', ['section', 'profile'], { section: 'standard', profile: 'pistol', bore: 'S', length: 'S', muzzle: 'plain', actionFrame: 'small', handguardLayout: 'standard', handguardLength: 'M', frontSightStyle: 'ar', tubeLengthPercent: '75' }, 0.12, 'pistol') + { title: 'Pistol barrel' },
    row('barrel-heavy-short', 'barrel', { section: 'standard', profile: 'heavy', length: 'S' }, 0.6),
    row('barrel-heavy-medium', 'barrel', { section: 'standard', profile: 'heavy', length: 'M' }, 0.9),
    row('barrel-heavy-long', 'barrel', { section: 'standard', profile: 'heavy', length: 'L' }, 1.3),
    row('barrel-standard-short-small', 'barrel', { section: 'standard', profile: 'standard', length: 'S', bore: 'S' }, 0.28),
    row('barrel-standard-short-medium', 'barrel', { section: 'standard', profile: 'standard', length: 'S', bore: 'M' }, 0.4),
    row('barrel-standard-short-large', 'barrel', { section: 'standard', profile: 'standard', length: 'S', bore: 'L' }, 0.8),
    row('barrel-standard-medium-small', 'barrel', { section: 'standard', profile: 'standard', length: 'M', bore: 'S' }, 0.45),
    row('barrel-standard-medium', 'barrel', { section: 'standard', profile: 'standard', length: 'M', bore: 'M' }, 0.8),
    row('barrel-standard-medium-large', 'barrel', { section: 'standard', profile: 'standard', length: 'M', bore: 'L' }, 1.6),
    row('barrel-standard-long-small', 'barrel', { section: 'standard', profile: 'standard', length: 'L', bore: 'S' }, 0.6),
    row('barrel-standard-long', 'barrel', { section: 'standard', profile: 'standard', length: 'L', bore: 'M' }, 0.95),
    row('barrel-anti-materiel', 'barrel', { section: 'standard', profile: 'standard', length: 'L', bore: 'L' }, 2.6),
    item('handguard_ak', 'handguard', ['layout'], {
      layout: 'ak', mount: 'clamped', clearance: 'M', handleStyle: 'none', fit: 'receiver', barrelBore: 'S',
      actionFrame: 'small', boltCalibre: '308-winchester', section: 'ak', length: 'M', bore: 'S',
      boltHandleProfile: 'standard', style: 'fitted',
    }, 0.25, 'ak') + { title: 'AK handguard' },
    row('handguard-ak-standard', 'handguard', { layout: 'standard', section: 'ak' }, 0.25),
    item('handguard_ar_clamped', 'handguard', ['layout', 'mount', 'actionFrame'], {
      layout: 'ar', mount: 'clamped', clearance: 'M', handleStyle: 'none', fit: 'receiver', barrelBore: 'M',
      actionFrame: 'small', boltCalibre: '308-winchester', section: 'ar', length: 'M', bore: 'M',
      boltHandleProfile: 'standard', style: 'fitted',
    }, 0.35, 'ar'),
    // The large frame's wider barrel extension opens the handguard's bore, so its clamped handguard is its own shape.
    item('handguard_ar_large_clamped', 'handguard', ['layout', 'mount', 'actionFrame'], {
      layout: 'ar', mount: 'clamped', clearance: 'M', handleStyle: 'none', fit: 'receiver', barrelBore: 'M',
      actionFrame: 'large', boltCalibre: '308-winchester', section: 'ar', length: 'M', bore: 'M',
      boltHandleProfile: 'standard', style: 'fitted',
    }, 0.4, 'ar') + { title: 'Clamped heavy AR handguard' },
    row('handguard-ar-free-float', 'handguard', { layout: 'ar', mount: 'free-float', actionFrame: 'small' }, 0.46),
    // The large frame's free-float rail is traced to its own length and top rail, so it is its own shape.
    item('handguard_ar_large_free_float', 'handguard', ['layout', 'mount', 'actionFrame'], {
      layout: 'ar', mount: 'free-float', clearance: 'M', handleStyle: 'none', fit: 'receiver', barrelBore: 'M',
      actionFrame: 'large', boltCalibre: '308-winchester', section: 'ar', length: 'L', bore: 'none',
      boltHandleProfile: 'standard', style: 'fitted',
    }, 0.62, 'ar') + { title: 'Free-floating heavy AR handguard' },
    item('handguard_sporter', 'handguard', ['layout', 'section', 'style'], {
      layout: 'standard', section: 'sporter', clearance: 'M', handleStyle: 'none', fit: 'receiver', mount: 'clamped',
      barrelBore: 'M', actionFrame: 'small', boltHandleProfile: 'sporter', boltCalibre: '308-winchester', length: 'L',
      bore: 'M', style: 'fitted',
    }, 0.35, 'hunting-rifle') + { title: 'Hunting rifle handguard' },
    row('handguard-compact-smg', 'handguard', { layout: 'standard', section: 'compact-smg' }, 0.25),
    row('handguard-polymer-smg', 'handguard', { layout: 'standard', section: 'polymer-smg' }, 0.15),
    row('handguard-standard-short', 'handguard', { layout: 'standard', section: 'standard', length: 'S' }, 0.15),
    row('handguard-standard-medium', 'handguard', { layout: 'standard', section: 'standard', length: 'M' }, 0.3),
    row('handguard-standard-long', 'handguard', { layout: 'standard', section: 'standard', length: 'L' }, 0.4),
    item('gas_cylinder_ak', 'gas-cylinder', ['section'], { barrelLength: 'M', section: 'ak' }, 0.18, 'ak') + { title: 'AK gas cylinder' },
    item('gas_block_ak', 'gas-block', ['section'], { barrelLength: 'M', bore: 'S', section: 'ak' }, 0.07, 'ak') + { title: 'AK gas block' },
    // A grip is built to its lower's section and finished to its gun, so the AR and AK grips are separate items.
    item('grip_standard', 'grip', ['section', 'length'], {
      length: 'M', well: 'none', section: 'ar', actionFrame: 'small',
    }, 0.1, 'ar'),
    item('grip_ar_long', 'grip', ['section', 'length', 'actionFrame'], {
      length: 'L', well: 'none', section: 'ar', actionFrame: 'large',
    }, 0.12, 'ar') + { title: 'Long AR pistol grip' },
    row('grip-ar-short', 'grip', { section: 'ar', length: 'S' }, 0.09),
    item('grip_ak', 'grip', ['section'], { length: 'M', well: 'none', section: 'ak', actionFrame: 'small' }, 0.1, 'ak') + { title: 'AK pistol grip' },
    row('grip-standard', 'grip', { section: 'standard' }, 0.1),
    row('grip-pump', 'grip', { section: 'pump' }, 0.1),
    row('grip-sporter', 'grip', { section: 'sporter' }, 0.1),
    row('grip-compact-smg', 'grip', { section: 'compact-smg' }, 0.1),
    row('grip-polymer-smg', 'grip', { section: 'polymer-smg' }, 0.1),
    row('stock-ak-short', 'stock', { style: 'ak-buttstock', length: 'S' }, 0.3),
    row('stock-ak-medium', 'stock', { style: 'ak-buttstock', length: 'M' }, 0.35),
    item('stock_ak_long', 'stock', ['style', 'length'], {
      style: 'ak-buttstock', length: 'L', combDegrees: '2', section: 'ak',
    }, 0.4, 'ak') + { title: 'Long AK stock' },
    row('stock-m4-short', 'stock', { style: 'm4', length: 'S' }, 0.3),
    item('stock_m4_medium', 'stock', ['style', 'length'], { style: 'm4', length: 'M', combDegrees: '2', section: 'ar' }, 0.35, 'ar'),
    item('stock_m4_long', 'stock', ['style', 'length'], { style: 'm4', length: 'L', combDegrees: '2', section: 'ar' }, 0.4, 'ar') + { title: 'Long AR stock' },
    row('stock-sporting-short', 'stock', { style: 'sporting', length: 'S' }, 0.35),
    item('stock_sporting_medium', 'stock', ['style', 'length'], {
      style: 'sporting', length: 'M', combDegrees: '2', section: 'sporter',
    }, 0.5, 'hunting-rifle') + { title: 'Medium sporting stock' },
    row('stock-sporting-long', 'stock', { style: 'sporting', length: 'L' }, 0.65),
    row('stock-tapered-short', 'stock', { style: 'tapered', length: 'S' }, 0.4),
    item('stock_tapered_medium', 'stock', ['style', 'length'], {
      style: 'tapered', length: 'M', combDegrees: '2', section: 'pump',
    }, 0.545, 'pump-shotgun') + { title: 'Medium tapered stock' },
    row('stock-tapered-long', 'stock', { style: 'tapered', length: 'L' }, 0.65),
    row('stock-tapered-sawed-short', 'stock', { style: 'tapered-sawed', length: 'S' }, 0.3),
    row('stock-tapered-sawed-medium', 'stock', { style: 'tapered-sawed', length: 'M' }, 0.4),
    row('stock-tapered-sawed-long', 'stock', { style: 'tapered-sawed', length: 'L' }, 0.5),
    row('stock-straight-short', 'stock', { style: 'straight', length: 'S' }, 0.25),
    row('stock-straight-medium', 'stock', { style: 'straight', length: 'M' }, 0.4),
    row('stock-straight-long', 'stock', { style: 'straight', length: 'L' }, 0.55),
    row('stock-thumbhole-short', 'stock', { style: 'thumbhole', length: 'S' }, 0.45),
    row('stock-thumbhole-medium', 'stock', { style: 'thumbhole', length: 'M' }, 0.6),
    row('stock-thumbhole-long', 'stock', { style: 'thumbhole', length: 'L' }, 0.75),
    // The telescoping stock is traced to one gun, so its length param does not change its build.
    row('stock-telescoping', 'stock', { style: 'telescoping' }, 0.4),
    row('stock-fal-folding', 'stock', { style: 'fal-folding' }, 0.9),
    // The skeleton stock is traced to one gun, so its length param does not change its build.
    row('stock-skeleton-folding', 'stock', { style: 'skeleton-folding' }, 0.3),
    item('rear_sight_ak', 'ak-rear-sight', [], {}, 0.05, 'ak') + { title: 'AK tangent rear sight' },
    item('front_sight_ak', 'front-sight', ['style', 'section'], { style: 'ak', section: 'ak', bore: 'S' }, 0.05, 'ak') + { title: 'AK front sight' },
    // The AR sight block is built to its barrel's section and bore, so the narrow-section build is its own shape.
    item('front_sight_ar', 'front-sight', ['style', 'section'], { style: 'ar', section: 'ar', bore: 'M' }, 0.11, 'ar'),
    row('front-sight-ar-standard', 'front-sight', { style: 'ar', section: 'standard' }, 0.11),
    item('front_sight_sporter', 'front-sight', ['style'], {
      style: 'sporting', section: 'sporter', bore: 'M',
    }, 0.02, 'hunting-rifle') + { title: 'Hunting rifle front sight' },
    item('rear_sight_sporter', 'sporting-rear-sight', [], {
      section: 'sporter', bore: 'M',
    }, 0.035, 'hunting-rifle') + { title: 'Hunting rifle rear sight' },
    item('front_bead', 'front-sight-bead', [], {}, 0.005, 'pump-shotgun') + { title: 'Front bead sight' },
    item('tube_magazine', 'tube-magazine', [], { lengthPercent: '75', barrelLength: 'M', bore: 'L' }, 0.2, 'pump-shotgun') + { title: 'Tube magazine' },
    item('forend_pump', 'forend', [], { lengthPercent: '75', barrelLength: 'M', bore: 'L' }, 0.2, 'pump-shotgun') + { title: 'Pump-action forend' },
    item('integral_magazine', 'magazine', ['integral'], {
      integral: 'yes', length: 'S', profile: 'standard', wellBody: 'sporter', orientation: 'straight',
      variant: 'ak74', section: 'sporter', boltCalibre: '308-winchester',
    }, 0.12, 'hunting-rifle') + { title: 'Integral magazine' },
    item('pistol_frame', 'frame', [], { bore: 'S', gripLength: 'M', slideLength: 'S', triggerGuard: 'present' }, 0.28, 'pistol') + { title: 'Pistol frame' },
    item('pistol_slide', 'slide', [], { bore: 'S', length: 'S' }, 0.27, 'pistol') + { title: 'Pistol slide' },
    item('revolver_frame', 'revolver-frame', [], { bore: 'M', frameSize: 'M', gripLength: 'M', butt: 'round' }, 0.4, 'revolver') + { title: 'Revolver frame' },
    item('revolver_barrel', 'revolver-barrel', [], { bore: 'M', length: 'M', style: 'classic' }, 0.22, 'revolver') + { title: 'Revolver barrel' },
    item('revolver_cylinder', 'revolver-cylinder', [], { chamberCount: '6' }, 0.28, 'revolver') + { title: 'Revolver cylinder' },
    item('revolver_crane', 'revolver-crane', [], {}, 0.07, 'revolver') + { title: 'Revolver crane' },
    item('revolver_ejector', 'revolver-ejector', [], {}, 0.025, 'revolver') + { title: 'Revolver ejector rod' },
    item('revolver_grip', 'revolver-grip', [], { length: 'M', butt: 'round' }, 0.08, 'revolver') + { title: 'Revolver grip' },
    item('revolver_hammer', 'revolver-hammer', [], {}, 0.03, 'revolver') + { title: 'Revolver hammer' },
    item('revolver_trigger', 'revolver-trigger', [], { frameSize: 'M' }, 0.025, 'revolver') + { title: 'Revolver trigger' },
    // The scavenged single-shot: the sporter turn-bolt on a 9x19 chamber, a pipe barrel and board furniture.
    item('receiver_pipe', 'receiver', ['section', 'magazineWell'], {
      section: 'sporter', action: 'bolt', actionFrame: 'small', feed: 'top', bore: 'M', chargingHandle: 'side',
      boltHandle: 'rest', rail: 'none', magazineWell: 'none', boltHandleProfile: 'sporter', handleStyle: 'auto',
      carrierPattern: 'bolt', stockStyle: 'plank', integral: 'no', boltCalibre: '9x19',
    }, 0.55, 'pipe-rifle') + { title: 'Pipe rifle receiver' },
    item('bolt_carrier_pipe', 'bolt-carrier', ['pattern', 'boltCalibre'], {
      pattern: 'bolt', handleStyle: 'auto', handleProfile: 'sporter', feed: 'top', section: 'sporter', bore: 'M',
      action: 'bolt', actionFrame: 'small', boltCalibre: '9x19',
    }, 0.25, 'pipe-rifle') + { title: 'Pipe rifle bolt' },
    item('bolt_handle_pipe', 'bolt-handle-arm', ['handleProfile', 'boltCalibre'], {
      handleProfile: 'sporter', section: 'sporter', feed: 'top', bore: 'M', action: 'bolt', boltCalibre: '9x19',
    }, 0.06, 'pipe-rifle') + { title: 'Pipe rifle bolt handle' },
    item('bolt_knob_pipe', 'bolt-handle-knob', ['handleProfile', 'boltCalibre'], {
      handleProfile: 'sporter', section: 'sporter', feed: 'top', bore: 'M', action: 'bolt', boltCalibre: '9x19',
    }, 0.02, 'pipe-rifle') + { title: 'Pipe rifle bolt knob' },
    item('lower_pipe', 'lower', ['layout', 'section', 'magazineWell'], {
      layout: 'conventional', section: 'sporter', actionFrame: 'small', triggerGuard: 'present', magazineWell: 'none',
      magazineProfile: 'standard', magazineOrientation: 'straight', integral: 'no', boltCalibre: '9x19',
    }, 0.12, 'pipe-rifle') + { title: 'Pipe rifle lower body' },
    item('barrel_pipe', 'barrel', ['section', 'length', 'muzzle'], {
      section: 'sporter', length: 'M', profile: 'standard', muzzle: 'plain', frontSightStyle: 'sporting',
      handguardLength: 'M', handguardLayout: 'standard', bore: 'M', actionFrame: 'small', tubeLengthPercent: '75',
    }, 0.85, 'pipe-rifle') + { title: 'Pipe barrel' },
    item('handguard_pipe', 'handguard', ['section', 'style'], {
      layout: 'standard', section: 'sporter', clearance: 'M', handleStyle: 'none', fit: 'receiver', mount: 'clamped',
      barrelBore: 'M', actionFrame: 'small', boltHandleProfile: 'sporter', boltCalibre: '9x19', length: 'M',
      bore: 'M', style: 'plank',
    }, 0.4, 'pipe-rifle-strapped') + { title: 'Pipe rifle handguard' },
    item('stock_pipe', 'stock', ['style'], {
      style: 'plank', length: 'M', combDegrees: '2', section: 'sporter',
    }, 0.55, 'pipe-rifle') + { title: 'Pipe rifle stock' },
    row('heavy-receiver', 'heavy-receiver', {}, 2.5),
    row('heavy-bolt-carrier', 'heavy-bolt-carrier', {}, 1.3),
    row('heavy-lower', 'heavy-lower', {}, 0.5),
    row('heavy-magazine', 'heavy-magazine', {}, 0.3),
    row('recoil-stock', 'recoil-stock', {}, 1),
    row('barrel-shroud', 'barrel-shroud', {}, 0.6),
    row('shroud-front-sight', 'shroud-front-sight', {}, 0.08),
    row('muzzle-brake', 'muzzle-brake', {}, 0.4),
    row('carry-trunnion', 'handle-trunnion', {}, 0.15),
    row('carry-strut', 'handle-strut', {}, 0.1),
    row('carry-bar', 'handle-bar', {}, 0.1),
    row('bipod', 'bipod', {}, 0.8),
    row('monopod', 'monopod', {}, 0.25),
    // The SKS's parts share its cited 3.85 kg unloaded weight (https://en.wikipedia.org/wiki/SKS), less an estimated 0.3 kg for the bayonet it ships without.
    row('sks-receiver', 'sks-receiver', {}, 0.9),
    row('sks-bolt-carrier', 'sks-bolt-carrier', {}, 0.35),
    row('sks-barrel', 'sks-barrel', {}, 0.56),
    row('sks-handguard', 'sks-handguard', {}, 0.08),
    // The AKM's gas block, cylinder and front sight, drawn to the SKS's dimensions.
    row('gas-block-sks', 'gas-block', { section: 'sks' }, 0.07),
    // The AKM cylinder's 0.18 kg scaled to this one: a third longer and a sixth narrower across its flats.
    row('gas-cylinder-sks', 'gas-cylinder', { section: 'sks' }, 0.17),
    row('front-sight-sks', 'front-sight', { style: 'ak', section: 'sks' }, 0.05),
    row('sks-lower', 'sks-lower', {}, 0.55),
    row('sks-rear-sight', 'sks-rear-sight', {}, 0.07),
    row('sks-stock', 'sks-stock', {}, 0.75),
  ] + [
    // The modular AR-15: each item's mass is sourced in the frame table. The items the assault rifle ships carry their
    // titles; the rest carry none until a roster gun ships them, so the exporter leaves them out.
    ar15Item('ar15_lower', 'lower', {}) + { title: 'AR lower receiver' },
    ar15Item('ar15_upper_flattop', 'upper', { top: 'flat-top' }) + { title: 'AR flat-top upper receiver' },
    ar15Item('ar15_upper_carry_handle', 'upper', { top: 'carry-handle' }),
    ar15Item('ar15_barrel_16_mid', 'barrel', { length: '16-mid' }) + { title: 'AR 16-inch mid-length barrel' },
    ar15Item('ar15_barrel_20_rifle', 'barrel', { length: '20-rifle' }),
    ar15Item('ar15_gas_block_low', 'gas-block', { journal: '750' }) + { title: 'AR low-profile gas block' },
    ar15Item('ar15_front_sight_base_flat_top', 'front-sight-base', { height: 'flat-top', profile: 'a-frame' }),
    ar15Item('ar15_front_sight_base_carry_handle', 'front-sight-base', { height: 'carry-handle', profile: 'a-frame' }),
    ar15Item('ar15_front_sight_base_sight_block_flat_top', 'front-sight-base', { height: 'flat-top', profile: 'sight-block' }),
    ar15Item('ar15_front_sight_base_sight_block_carry_handle', 'front-sight-base', {
      height: 'carry-handle', profile: 'sight-block',
    }),
    ar15Item('ar15_rear_sight', 'rear-sight', {}) + { title: 'AR rail rear sight' },
    ar15Item('ar15_rail_front_sight', 'rail-front-sight', {}) + { title: 'AR rail front sight' },
    ar15Item('ar15_handguard_free_float', 'handguard', { length: '15' }) + { title: 'AR free-floating railed handguard' },
    ar15Item('ar15_handguard_drop_in_mid', 'handguard-drop-in', { gas: 'mid' }),
    ar15Item('ar15_handguard_drop_in_rifle', 'handguard-drop-in', { gas: 'rifle' }),
    ar15Item('ar15_flash_hider', 'flash-hider', {}) + { title: 'AR flash hider' },
    ar15Item('ar15_tube_carbine', 'receiver-extension', { buffer: 'carbine' }) + { title: 'AR carbine buffer tube' },
    ar15Item('ar15_tube_rifle', 'receiver-extension', { buffer: 'rifle' }),
    ar15Item('ar15_stock_collapsible', 'stock', { style: 'collapsible' }) + { title: 'AR collapsible stock' },
    ar15Item('ar15_stock_a2', 'stock', { style: 'a2' }),
    ar15Item('ar15_grip', 'grip', {}) + { title: 'AR pistol grip' },
    ar15Item('ar15_bolt_carrier', 'bolt-carrier', {}) + { title: 'AR bolt carrier' },
    ar15Item('ar15_charging_handle', 'charging-handle', {}) + { title: 'AR charging handle' },
    ar15Item('ar15_port_cover', 'port-cover', {}) + { title: 'AR ejection port cover' },
  ],
}
