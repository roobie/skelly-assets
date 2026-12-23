/** A content-file fragment written by VAT for Deadvox's vehicle-blueprint section. */
export interface VehicleBlueprintExport {
  readonly vehicleBlueprints: readonly [
    {
      readonly id: string;
      readonly name: string;
      readonly fittings: readonly VehicleFittingExport[];
    },
  ];
}

export interface VehicleFittingExport {
  readonly id: string;
  readonly part: string;
  readonly at: readonly [number, number, number];
  readonly mirror?: true | undefined;
  readonly supportedBy: readonly string[];
  readonly cargo?: readonly [number, number, number] | undefined;
  /** Slot id -> the item part stowed in it. */
  readonly stowed?: Readonly<Record<string, string>> | undefined;
  /** Opening port id -> the fittings of its closure, or null for a side open by design. */
  readonly openings?: Readonly<Record<string, readonly string[] | null>> | undefined;
  /** Filler port id -> the fitting of the tank it fills, or null for a cap that leads to no tank here. */
  readonly fillers?: Readonly<Record<string, string | null>> | undefined;
}

export interface VehicleBlueprintInput {
  readonly id: string;
  readonly name: string;
  readonly fittings: readonly VehicleFittingExport[];
}

/** Writes the Deadvox content shape; Deadvox remains the validator of parts and fitting relationships. */
export const blueprintRow = ({ id, name, fittings }: VehicleBlueprintInput): VehicleBlueprintInput => ({
  id,
  name,
  fittings,
});

export const exportVehicleBlueprint = (blueprint: VehicleBlueprintInput): VehicleBlueprintExport => ({
  vehicleBlueprints: [blueprintRow(blueprint)],
});
