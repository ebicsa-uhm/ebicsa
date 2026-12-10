// Issue 57: UH Mānoa graduation requirements that apply ON TOP OF the ICS major courses, as text for the chat.
// The chat only EXPLAINS these. It can't tell which ones a student has met (we store course codes, not gen-ed credit).
//
// Sources (read 2026-12-10):
//   Gen Ed (Foundations, Diversification, Focus): https://manoa.hawaii.edu/gened/req/
//   HSL for the College of Natural Sciences:     https://manoa.hawaii.edu/undergrad/mac/hawaiian-second-language-requirements/
//   CNS B.S. science and math:                   https://manoa.hawaii.edu/catalog-2022-23/schools-colleges/nat-sci/
//   Credits, GPA, residency, Focus/HSL grade:    https://catalog.manoa.hawaii.edu/content.php?catoid=2&navoid=422
// TODO before merging: the credits/GPA/residency line and the Focus/HSL minimum grade came from search results.
// Confirm them in the current catalog in a browser (the catalog site blocks automated reads).

// every ICS student (B.A. and B.S.): campus-wide rules + the College of Natural Sciences language rule
export const GENERAL_REQUIREMENTS: string[] = [
  'At least 120 credits in total, at least 45 of them at the 300 level or above, and at least 30 taken at UH Mānoa.',
  'A cumulative GPA of at least 2.0.',
  'Foundations (100/200 level, usually in the first year): FW Written Communication (3 credits); FQ Quantitative Reasoning (3 credits; FQ replaced FS in Fall 2018); FG Global and Multicultural Perspectives (6 credits from two different groups: FGA, FGB, FGC).',
  'Diversification: Arts, Humanities and Literatures, 6 credits from two of DA, DH, DL; Social Sciences (DS), 6 credits from two different departments; Natural Sciences, 7 credits: Biological (DB) 3, Physical (DP) 3, and a lab (DY) 1.',
  'Focus: 5 Writing Intensive (WI) courses, at least 2 at the 300 level or above; 1 Contemporary Ethical Issues (ETH) course at the 300 level or above; 1 Oral Communication (OC) course at the 300 level or above; 1 Hawaiian, Asian and Pacific Issues (HAP) course at any level. One course can carry more than one Focus tag, and Focus courses can also count toward the major or Diversification.',
  'Focus and HSL courses need a grade of D (not D-) or better to count.',
  'Hawaiian or Second Language (HSL): the College of Natural Sciences requires the 202 level in one language (usually 101, 102, 201 and 202). A placement exam or a waiver can also satisfy it.',
  'Transfer students from outside the UH System need fewer Focus courses, depending on how many credits transferred.',
];

// only B.S. degrees in the College of Natural Sciences (our B.S./M.S. BAM pathways). B.A. students don't need these
export const BS_REQUIREMENTS: string[] = [
  'Calculus I (MATH 215, 241 or 251A; also counts as FQ) and Calculus II (MATH 216, 242 or 252A).',
  'Chemistry: CHEM 161/161L and 162/162L, or CHEM 171/171L, or CHEM 181A/181L.',
  'Physics: PHYS 151/151L and 152/152L, or PHYS 170/170L and 272/272L.',
];
