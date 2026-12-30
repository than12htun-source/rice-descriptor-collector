export type UserRole = "researcher" | "student" | "teacher";
export type SpeciesType = "cultivated" | "wild";

export type DescriptorCategory =
  | "growth_cycle"
  | "vegetative"
  | "reproductive"
  | "post_harvest"
  | "quality_stress";

export interface DescriptorOption {
  code: string;
  label: string;
  irriCode?: string;
}

export interface DescriptorDef {
  id: string;
  name: string;
  category: DescriptorCategory;
  inputType: "number" | "select" | "date" | "text";
  unit?: string;
  recommendedSamples?: string;
  stage?: string;
  speciesScope?: "all" | "cultivated" | "wild";
  highlyDiscriminating?: boolean;
  hint?: string;
  options?: DescriptorOption[];
}

export interface PlantPhoto {
  id: string;
  dataUrl: string;
  caption?: string;
  takenAt: string;
}

// Key format: `${repIndex}_${plantIndex}_${descriptorId}` -> value
export type ObservationMap = Record<string, string>;

// Key format: `${repIndex}_${plantIndex}` -> PlantPhoto[]
export type PhotoMap = Record<string, PlantPhoto[]>;

export interface AccessionRecord {
  id: string;
  instituteCode: string;
  accessionNumber: string;
  accessionName: string;
  speciesType: SpeciesType;
  scientificName: string;
  cultivarGroup: string;
  sowingDate: string;
  environment: string;
  plotNumber: string;
  plantSpacingCm: string;
  rowSpacingCm: string;
  replications: number;
  plantsPerRep: number;
  observations: ObservationMap;
  photos: PhotoMap;
  updatedAt: string;
}
