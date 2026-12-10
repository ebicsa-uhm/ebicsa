// Issue 57: UH Mānoa graduation requirements that apply ON TOP OF the ICS major courses, as text for the chat.
// The chat only EXPLAINS these. It can't tell which ones a student has met (we store course codes, not gen-ed credit).
//
// Sources (read 2026-12-10):
//   Gen Ed, all four parts + D-not-D- grade:     current UH Mānoa Catalog, "Undergraduate General Education Requirements"
//                                                (checked by hand), and https://manoa.hawaii.edu/gened/req/
//   HSL for the College of Natural Sciences:     https://manoa.hawaii.edu/undergrad/mac/hawaiian-second-language-requirements/
//   FQ replaced FS in Fall 2018:                 https://manoa.hawaii.edu/gened/req/foundations/ (current gen-ed site)
//   FQ courses (ICS 141, MATH 215, 241, 251A):   2022-23 catalog "FQ/FS Courses" list,
//                                                https://manoa.hawaii.edu/catalog-2022-23/undergrad/undergrad-requirements/
//                                                Still FQ in our own data: ICS 141's catalog description ends in "FQ"
//                                                (courses/*/catalog.json), and MATH 215 and 241 carry the FQ tag in the
//                                                Spring 2027 sections (src/data/generated-gened-courses.ts). MATH 251A
//                                                had no sections that term, so it rests on the 2022-23 list only.
//   CNS B.S. science and math:                   2022-23 UH Mānoa Catalog (not the current year; the current catalog
//                                                site couldn't be checked), https://manoa.hawaii.edu/catalog-2022-23/schools-colleges/nat-sci/
//                                                The ICS department's B.S. CS page (read 2026-12-10) lists the same
//                                                Calculus I options (MATH 215, 241, 251A) but doesn't list the chem/physics
//                                                courses, so those come from the 2022-23 catalog only.
//   Credits, GPA, Credit/No Credit:              current UH Mānoa Catalog, "Credits and Grades" (checked by hand)
//                                                https://catalog.manoa.hawaii.edu/content.php?catoid=2&navoid=422
// Left out on purpose: a "30 credits at UH Mānoa" residency rule. It showed up in search results but not on the
// Credits and Grades page, so we don't tell students something we couldn't verify.

// every ICS student (B.A. and B.S.): campus-wide rules + the College of Natural Sciences language rule
export const GENERAL_REQUIREMENTS: string[] = [
  'At least 120 credits in total, at least 45 of them at the 300 level or above.',
  'A cumulative GPA of at least 2.0 (a C, not C-, average), counting only work taken at UH Mānoa.',
  'Credit/No Credit: at most 40 CR credits count toward the degree, and CR/NC can only be used for electives, never for a general education, college or major requirement (unless the course is only offered CR/NC).',
  'Foundations, 12 credits (100/200 level, usually in the first year): FW Written Communication (3 credits); FQ Quantitative Reasoning (3 credits; ICS 141 and MATH 215, 241 or 251A count as FQ; FQ replaced FS in Fall 2018); FG Global and Multicultural Perspectives (6 credits from two different groups: FGA, FGB, FGC). A Foundations course cannot also count as Diversification or Focus, but it can count toward the major.',
  'Diversification, 19 credits: Arts, Humanities and Literatures, 6 credits from two of DA, DH, DL; Social Sciences (DS), 6 credits from two different departments; Natural Sciences, 7 credits: Biological (DB) 3, Physical (DP) 3, and a lab (DY) 1.',
  'Focus: 5 Writing Intensive (WI) courses, at least 2 at the 300 level or above; 1 Contemporary Ethical Issues (ETH) course at the 300 level or above; 1 Oral Communication (OC) course at the 300 level or above; 1 Hawaiian, Asian and Pacific Issues (HAP) course at any level. One course can carry more than one Focus tag, and Focus courses can also count toward the major or Diversification. A course counts for Focus only if it had the Focus tag in the semester it was taken (tags change each semester and show in STAR).',
  'Every General Education course (Foundations, Diversification, Focus and HSL) needs a grade of D (not D-) or better to count, and cannot be taken Credit/No Credit unless the course is only offered that way.',
  'Hawaiian or Second Language (HSL): the College of Natural Sciences requires the 202 level in one language (usually 101, 102, 201 and 202). A placement exam or a waiver can also satisfy it.',
  'Transfer students from outside the UH System need fewer Focus courses, depending on how many credits transferred.',
];

// only B.S. degrees in the College of Natural Sciences (our B.S./M.S. BAM pathways). B.A. students don't need these
export const BS_REQUIREMENTS: string[] = [
  'Calculus I (MATH 215, 241 or 251A; also counts as FQ) and Calculus II (MATH 216, 242 or 252A).',
  'Chemistry: CHEM 161/161L and 162/162L, or CHEM 171/171L, or CHEM 181A/181L.',
  'Physics: PHYS 151/151L and 152/152L, or PHYS 170/170L and 272/272L.',
];
