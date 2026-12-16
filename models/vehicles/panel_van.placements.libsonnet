local site = import 'site.libsonnet';
local van = import 'van-body.libsonnet';
local s = import 'panel_van.spec.libsonnet';
{
  title: 'Panel van',
  overlaps: van.engineSeat,
  sites: van.sites('panel_van', s),
}
