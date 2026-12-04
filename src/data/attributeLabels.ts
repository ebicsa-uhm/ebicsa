// Display labels for Banner course-attribute codes that appear on sections.
// Codes come from /api/section-attrib; GenEd categories follow
// manoa.hawaii.edu/gened. Unknown codes fall back to the raw code.
export const ATTRIBUTE_LABELS: Record<string, string> = {
  // Foundations
  FW: 'Foundations: Written Communication',
  FQ: 'Foundations: Quantitative Reasoning',
  FS: 'Foundations: Symbolic Reasoning (legacy)',
  FGA: 'Foundations: Global & Multicultural A',
  FGB: 'Foundations: Global & Multicultural B',
  FGC: 'Foundations: Global & Multicultural C',
  // Diversification
  DA: 'Diversification: Arts',
  DH: 'Diversification: Humanities',
  DL: 'Diversification: Literature',
  DS: 'Diversification: Social Sciences',
  DB: 'Diversification: Biological Science',
  DP: 'Diversification: Physical Science',
  DY: 'Diversification: Lab Science',
  // Focus
  E: 'Focus: Ethical Issues',
  ETH: 'Focus: Ethical Issues',
  H: 'Focus: Hawaiian/Asian/Pacific Issues',
  HAP: 'Focus: Hawaiian/Asian/Pacific Issues',
  O: 'Focus: Oral Communication',
  OC: 'Focus: Oral Communication',
  W: 'Focus: Writing Intensive',
  WI: 'Focus: Writing Intensive',
  // Hawaiian / second language
  HSL: 'Hawaiian or Second Language',
};
