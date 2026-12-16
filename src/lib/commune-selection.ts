export const CUSTOM_COMMUNE_OPTION = "__custom";

export interface CommuneSelection {
  mode: "listed" | "custom";
  value: string;
}

export function selectCommuneOption(value: string): CommuneSelection {
  return value === CUSTOM_COMMUNE_OPTION
    ? { mode: "custom", value: "" }
    : { mode: "listed", value };
}

export function updateCustomCommune(value: string): CommuneSelection {
  return { mode: "custom", value };
}
