import { ATTRIBUTE_LABELS } from '../data/attributeLabels';

// Banner uses the long and short forms interchangeably for Focus sections.
const focusAliases: Record<string, string> = { E: 'ETH', H: 'HAP', O: 'OC', W: 'WI' };

export const genEdDesignations = Object.keys(ATTRIBUTE_LABELS).filter((code) => !Object.hasOwn(focusAliases, code));
const designationSet = new Set(genEdDesignations);

export function sectionGenEdTags(codes: string[] = []) {
  return [...new Set(codes.map((code) => focusAliases[code] ?? code).filter((code) => designationSet.has(code)))];
}
