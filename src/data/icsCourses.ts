/**
 * ICS course data for Spring 2027 (Jan 11 - May 14, 2027), transcribed from
 * UH Mānoa Star GPS schedule listings. Each CRN section is a separate entry,
 * so the same course code can appear multiple times with different times.
 * Seat availability is captured per section via optional seatsOpen /
 * waitlistOpen counts (used to derive Open / Waitlist / Full status);
 * sections without seat data default to Open.
 */

export type Participation =
  | 'In-Person'
  | 'Hybrid'
  | 'Online'
  | 'Online Async'
  | 'TBA';

export type IcsCourse = {
  code: string;
  title: string;
  crn?: string;
  section?: string;
  credits: string;
  gradeMode?: string;
  attributes?: string;
  /** Banner attribute codes for this section (e.g. "FQ", "ETH", "HAP") —
   *  populated by courses/sync.ts; used by the GenEd filter. */
  attrCodes?: string[];
  participation?: Participation;
  prerequisites?: string;
  schedule?: string;
  faculty?: string;
  description?: string;
  rating?: string;
  notes?: string;
  seatsOpen?: number;
  waitlistOpen?: number;
  /** Enrollment/capacity, for the "seats taken of total" fraction. */
  enrolled?: number;
  maxEnrollment?: number;
  /** Students already on the waitlist; capacity = waitlistOpen + waitlistCount. */
  waitlistCount?: number;
  /** Catalog-only entry not offered in the current term; shows 'Closed'. */
  closed?: boolean;
};

const GRADE_CN = 'Letter Plus/Minus, Credit/No Credit';
const GRADE_L = 'Letter Plus/Minus';

export const icsCourses: IcsCourse[] = [
  // 100-Level: Introductory & Foundational
  {
    code: 'ICS 101',
    title: 'Tools for the Info World',
    crn: '54558',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'Hybrid',
    schedule:
      'T 10:30 AM - 11:45 AM, UHM POST 318A + Online async + T 9:00 AM - 10:15 AM, UHM ART 132',
    faculty: 'Michael-Brian Ogawa',
    description:
      'Fundamental information technology concepts and computing terminology, productivity software for problem solving, computer technology trends and impact on individuals and society. Emphasizes the utilization of operating systems and the production of professional documents, spreadsheets, etc.',
  },
  {
    code: 'ICS 101',
    title: 'Tools for the Info World',
    crn: '54562',
    section: '006',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'Hybrid',
    schedule:
      'F 12:00 PM - 1:15 PM, UHM POST 318A + Online async + T 9:00 AM - 10:15 AM, UHM ART 132',
    faculty: 'Michael-Brian Ogawa',
    description:
      'Fundamental information technology concepts and computing terminology, productivity software for problem solving, computer technology trends and impact on individuals and society. Emphasizes the utilization of operating systems and the production of professional documents, spreadsheets, etc.',
  },
  {
    code: 'ICS 101',
    title: 'Tools for the Info World',
    crn: '55342',
    section: '004',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'Hybrid',
    schedule:
      'Online async + T 9:00 AM - 10:15 AM, UHM ART 132 + R 10:30 AM - 11:45 AM, UHM POST 318A',
    faculty: 'Michael-Brian Ogawa',
    description:
      'Fundamental information technology concepts and computing terminology, productivity software for problem solving, computer technology trends and impact on individuals and society. Emphasizes the utilization of operating systems and the production of professional documents, spreadsheets, etc.',
  },
  {
    code: 'ICS 101',
    title: 'Tools for the Info World',
    crn: '69111',
    section: '002',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'Hybrid',
    schedule:
      'T 12:00 PM - 1:15 PM, UHM POST 318A + Online async + T 9:00 AM - 10:15 AM, UHM ART 132',
    faculty: 'Michael-Brian Ogawa',
    description:
      'Fundamental information technology concepts and computing terminology, productivity software for problem solving, computer technology trends and impact on individuals and society. Emphasizes the utilization of operating systems and the production of professional documents, spreadsheets, etc.',
  },
  {
    code: 'ICS 101',
    title: 'Tools for the Info World',
    crn: '69112',
    section: '003',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'Hybrid',
    schedule:
      'F 10:30 AM - 11:45 AM, UHM POST 318A + Online async + T 9:00 AM - 10:15 AM, UHM ART 132',
    faculty: 'Michael-Brian Ogawa',
    description:
      'Fundamental information technology concepts and computing terminology, productivity software for problem solving, computer technology trends and impact on individuals and society. Emphasizes the utilization of operating systems and the production of professional documents, spreadsheets, etc.',
  },
  {
    code: 'ICS 101',
    title: 'Tools for the Info World',
    crn: '69113',
    section: '005',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'Hybrid',
    schedule:
      'T 9:00 AM - 10:15 AM, UHM ART 132 + R 12:00 PM - 1:15 PM, UHM POST 318A + Online async',
    faculty: 'Michael-Brian Ogawa',
    description:
      'Fundamental information technology concepts and computing terminology, productivity software for problem solving, computer technology trends and impact on individuals and society. Emphasizes the utilization of operating systems and the production of professional documents, spreadsheets, etc.',
  },
  {
    code: 'ICS 101',
    title: 'Tools for the Info World',
    crn: '71090',
    section: '008',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'Hybrid',
    schedule:
      'T 9:00 AM - 10:15 AM, UHM ART 132 + F 3:00 PM - 4:15 PM, UHM POST 318A + Online async',
    faculty: 'Michael-Brian Ogawa',
    description:
      'Fundamental information technology concepts and computing terminology, productivity software for problem solving, computer technology trends and impact on individuals and society. Emphasizes the utilization of operating systems and the production of professional documents, spreadsheets, etc.',
  },
  {
    code: 'ICS 101',
    title: 'Tools for the Info World',
    crn: '71092',
    section: '007',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'Hybrid',
    schedule:
      'T 9:00 AM - 10:15 AM, UHM ART 132 + W 10:30 AM - 11:45 AM, UHM POST 318A + Online async',
    faculty: 'Michael-Brian Ogawa',
    description:
      'Fundamental information technology concepts and computing terminology, productivity software for problem solving, computer technology trends and impact on individuals and society. Emphasizes the utilization of operating systems and the production of professional documents, spreadsheets, etc.',
  },
  {
    code: 'ICS 110P',
    title: 'Programming: Python',
    crn: '55344',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    schedule: 'MW 1:30 PM - 2:45 PM, UHM POST 318B',
    faculty: 'Kyungim Baek',
    description:
      'Basic concepts needed to write computer programs. Simple program design and implementation using a specific programming language; (C) C; (D) through animations; (P) Python. Each alpha repeatable unlimited times, but credit earned one time only. ((P) Cross-listed as DATA 110P)',
  },
  {
    code: 'ICS 111',
    title: 'Introduction to Computer Science I',
    crn: '51174',
    section: '001',
    credits: '4',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    schedule:
      'TR 4:30 PM - 5:45 PM, UHM POST 318A + MW 10:30 AM - 11:45 AM, UHM SPAL 155',
    faculty: 'Kyle Berney',
    description:
      'Overview of the fundamentals of computer science emphasizing problem solving, algorithm development, implementation, and debugging/testing using an object-oriented programming language.',
    notes: 'Computer experience recommended',
  },
  {
    code: 'ICS 111',
    title: 'Introduction to Computer Science I',
    crn: '51908',
    section: '003',
    credits: '4',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    schedule:
      'MW 4:30 PM - 5:45 PM, UHM POST 318A + MW 10:30 AM - 11:45 AM, UHM SPAL 155',
    faculty: 'Kyle Berney',
    description:
      'Overview of the fundamentals of computer science emphasizing problem solving, algorithm development, implementation, and debugging/testing using an object-oriented programming language.',
    notes: 'Computer experience recommended',
  },
  {
    code: 'ICS 111',
    title: 'Introduction to Computer Science I',
    crn: '52047',
    section: '004',
    credits: '4',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    schedule:
      'WF 9:00 AM - 10:15 AM, UHM POST 318A + MW 10:30 AM - 11:45 AM, UHM SPAL 155',
    faculty: 'Kyle Berney',
    description:
      'Overview of the fundamentals of computer science emphasizing problem solving, algorithm development, implementation, and debugging/testing using an object-oriented programming language.',
    notes: 'Computer experience recommended',
  },
  {
    code: 'ICS 111',
    title: 'Introduction to Computer Science I',
    crn: '52925',
    section: '002',
    credits: '4',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    schedule:
      'TR 3:00 PM - 4:15 PM, UHM POST 318A + MW 10:30 AM - 11:45 AM, UHM SPAL 155',
    faculty: 'Kyle Berney',
    description:
      'Overview of the fundamentals of computer science emphasizing problem solving, algorithm development, implementation, and debugging/testing using an object-oriented programming language.',
    notes: 'Computer experience recommended',
  },
  {
    code: 'ICS 141',
    title: 'Discrete Math for CS I',
    crn: '53961',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    attributes: 'FQ',
    participation: 'In-Person',
    prerequisites: 'MATH 215, 241, or 251A (C or better)',
    schedule: 'TRF 1:30 PM - 2:45 PM, UHM POST 318A',
    faculty: 'Kyle Berney',
    description:
      'Includes logic, sets, functions, matrices, algorithmic concepts, mathematical reasoning, recursion, counting techniques, and probability theory.',
  },

  // 200-Level: Intermediate Core
  {
    code: 'ICS 211',
    title: 'Intro to Computer Science II',
    crn: '53785',
    section: '003',
    credits: '4',
    gradeMode: GRADE_CN,
    attributes: 'NI',
    participation: 'In-Person',
    prerequisites: 'ICS 111 (C or better)',
    schedule:
      'MW 9:00 AM - 10:15 AM, UHM KUY 101 + MW 3:00 PM - 4:15 PM, UHM POST 319',
    faculty: 'Kyle Berney',
    description:
      '(3 Lec, 1 3-hr. Lab) Reinforce and strengthen problem-solving skills using abstract data types and introduce software development practices. Emphasize the use of searching and sorting algorithms and their complexity, recursion, object-oriented programming, and data structures.',
  },
  {
    code: 'ICS 211',
    title: 'Intro to Computer Science II',
    crn: '52203',
    section: '002',
    credits: '4',
    gradeMode: GRADE_CN,
    attributes: 'NI',
    participation: 'In-Person',
    prerequisites: 'ICS 111 (C or better)',
    schedule:
      'MW 9:00 AM - 10:15 AM, UHM KUY 101 + TR 1:30 PM - 2:45 PM, UHM POST 319',
    faculty: 'Kyle Berney',
    description:
      '(3 Lec, 1 3-hr. Lab) Reinforce and strengthen problem-solving skills using abstract data types and introduce software development practices. Emphasize the use of searching and sorting algorithms and their complexity, recursion, object-oriented programming, and data structures.',
  },
  {
    code: 'ICS 211',
    title: 'Intro to Computer Science II',
    crn: '51653',
    section: '001',
    credits: '4',
    gradeMode: GRADE_CN,
    attributes: 'NI',
    participation: 'In-Person',
    prerequisites: 'ICS 111 (C or better)',
    schedule:
      'MW 4:30 PM - 5:45 PM, UHM POST 319 + MW 9:00 AM - 10:15 AM, UHM KUY 101',
    faculty: 'Kyle Berney',
    description:
      '(3 Lec, 1 3-hr. Lab) Reinforce and strengthen problem-solving skills using abstract data types and introduce software development practices. Emphasize the use of searching and sorting algorithms and their complexity, recursion, object-oriented programming, and data structures.',
  },
  {
    code: 'ICS 212',
    title: 'Program Structure',
    crn: '51775',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    attributes: 'NI',
    participation: 'In-Person',
    prerequisites: 'ICS 211 (C or better)',
    schedule:
      'TR 10:30 AM - 11:45 AM, UHM KUY 210 + T 1:30 PM - 2:45 PM, UHM KUY 210',
    faculty: 'Katy Tarrit Mirakhorli',
    description:
      'Program organization paradigms, programming environments, implementation of a module from specifications, the C and C++ programming languages.',
  },
  {
    code: 'ICS 212',
    title: 'Program Structure',
    crn: '52926',
    section: '002',
    credits: '3',
    gradeMode: GRADE_CN,
    attributes: 'NI',
    participation: 'In-Person',
    prerequisites: 'ICS 211 (C or better)',
    schedule:
      'W 7:30 PM - 8:45 PM, UHM POST 318A + M 6:00 PM - 8:30 PM, UHM KUY 210',
    faculty: 'Ravi Narayan',
    description:
      'Program organization paradigms, programming environments, implementation of a module from specifications, the C and C++ programming languages.',
  },
  {
    code: 'ICS 241',
    title: 'Discrete Mathematics II',
    crn: '51175',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    attributes: 'NI',
    participation: 'In-Person',
    prerequisites: 'ICS 141 (C or better)',
    schedule:
      'F 9:00 AM - 10:15 AM, UHM POST 126 + TR 9:00 AM - 10:15 AM, UHM POST 318A',
    faculty: 'Andrey Popov',
    description:
      'Includes program correctness, recurrence relations and their solutions, relations and their properties, divide and conquer relations, graph theory, trees and their applications, Boolean algebra, introduction to formal languages and automata theory.',
  },

  // 300-Level: Upper-Division Required Core
  {
    code: 'ICS 311',
    title: 'Algorithms',
    crn: '52928',
    section: '002',
    credits: '4',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'ICS 211 (C or better); see department for additional prerequisites',
    schedule: 'MW 2:00 PM - 3:40 PM, UHM POST 318A',
    faculty: 'Kyle Berney',
    description:
      '(4 1-hr Lec) Design and correctness of algorithms, including divide-and-conquer, greedy and dynamic programming methods. Complexity analyses using recurrence relations, probabilistic methods, and NP-completeness. Applications to order statistics, disjoint sets, B-trees and balanced trees, graphs, network flows, and string matching.',
  },
  {
    code: 'ICS 312',
    title: 'Machine-Level and Systems Programming',
    crn: '57042',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites:
      'ICS 311 or ECE 367 (C), ICS 212 or ECE 205 (C or concurrent), and ICS 314 (C)',
    schedule: 'MW 10:30 AM - 11:45 AM, UHM MSB 114',
    faculty: 'Peter-Michael Seidel',
    description:
      'Machine organization, machine instructions, addressing modes, assembler language, subroutine linkage, linking to higher-level languages, interface to operating systems, introduction to assemblers, loaders and compilers.',
  },
  {
    code: 'ICS 313',
    title: 'Programming Language Theory',
    crn: '70564',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites:
      'ICS 311 or ECE 367 (C), ICS 212 or ECE 205 (C), and ICS 314 (C)',
    schedule: 'TR 10:30 AM - 11:45 AM, UHM KUY 306',
    faculty: 'Kimberly Binsted',
    description:
      'Syntax, semantics, control structures, variable binding and scopes, data and control abstractions. Programming in functional (LISP) and logic (Prolog) programming styles.',
  },
  {
    code: 'ICS 314',
    title: 'Software Engineering I',
    crn: '56046',
    section: '003',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites:
      'ICS 211 or ECE 205 (C), and ICS 241, ECE 362, or MATH 301 & 372 (C)',
    schedule: 'TR 9:00 AM - 10:15 AM, UHM POST 319',
    faculty: 'David Conner',
    description:
      'Problem analysis and design, team-oriented development, quality assurance, configuration management, project planning. These topics are covered in the sequence 314-414.',
  },
  {
    code: 'ICS 314',
    title: 'Software Engineering I',
    crn: '52204',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites:
      'ICS 211 or ECE 205 (C), and ICS 241, ECE 362, or MATH 301 & 372 (C)',
    schedule: 'MW 12:00 PM - 1:15 PM, UHM POST 319',
    faculty: 'Anthony Peruma',
    description:
      'Problem analysis and design, team-oriented development, quality assurance, configuration management, project planning. These topics are covered in the sequence 314-414.',
  },
  {
    code: 'ICS 314',
    title: 'Software Engineering I',
    crn: '52436',
    section: '002',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites:
      'ICS 211 or ECE 205 (C), and ICS 241, ECE 362, or MATH 301 & 372 (C)',
    schedule: 'TR 10:30 AM - 11:45 AM, UHM POST 319',
    faculty: 'David Conner',
    description:
      'Problem analysis and design, team-oriented development, quality assurance, configuration management, project planning. These topics are covered in the sequence 314-414.',
  },
  {
    code: 'ICS 321',
    title: 'Database Systems I',
    crn: '52016',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'Online',
    prerequisites: 'ICS 311 or ECE 367 (C) and ICS 314 (C)',
    schedule: 'Online async',
    faculty: 'Depeng Li',
    description:
      'Introduction to relational database systems, data modeling, query processing, transaction processing, storage, and indexing.',
  },
  {
    code: 'ICS 332',
    title: 'Operating Systems',
    crn: '53224',
    section: '001',
    credits: '3',
    gradeMode: GRADE_L,
    participation: 'In-Person',
    prerequisites: 'ICS 311 or ECE 367 (C) and ICS 314 (C)',
    schedule: 'R 6:00 PM - 8:30 PM, UHM POST 127',
    faculty: 'Ravi Narayan',
    description:
      'Operating system concepts and structure, processes and threads, CPU scheduling, memory management, scheduling, file systems, inter-process communication, virtualization, popular operating systems. A-F only.',
  },
  {
    code: 'ICS 355',
    title: 'Security and Trust I',
    crn: '53530',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'ICS 241 or MATH 301 & 372 (C or better)',
    schedule: 'MW 1:30 PM - 2:45 PM, UHM KUY 306',
    faculty: 'Peter-Michael Seidel',
    description:
      'Security and trust in computers, networks, and society. Security models. Access and authorization. Availability and Denial-of-Service. Trust processes and network interactions.',
  },
  {
    code: 'ICS 390',
    title: 'Computing Ethics for LAs',
    crn: '51654',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    attributes: 'ETH, OC, WI',
    participation: 'Hybrid',
    prerequisites: 'Consent',
    schedule: 'T 4:30 PM - 5:45 PM, UHM POST 302 + Online async',
    faculty: 'Martha Crosby',
    description:
      'Lecture/discussion/internship on ethical issues and instructional techniques for students assisting computer sciences classes in various settings. The class uses multiple significant writing and oral presentation activities to help students learn course content.',
    notes: 'Instructor approval required',
  },

  // 400-Level & Elective Specializations
  {
    code: 'ICS 414',
    title: 'Software Engineering II',
    crn: '69109',
    section: '001',
    credits: '3',
    gradeMode: GRADE_L,
    participation: 'In-Person',
    prerequisites: 'ICS 311 or ECE 367 (C) and ICS 314 (C)',
    schedule: 'TR 10:30 AM - 11:45 AM, UHM POST 325',
    faculty: 'Anthony Peruma',
    description:
      'Continuation of 314. Project management, quality, and productivity control, testing and validation, team management. Team-oriented software-implementation project.',
  },
  {
    code: 'ICS 425',
    title: 'Computer Security and Ethics',
    crn: '52048',
    section: '001',
    credits: '3',
    gradeMode: GRADE_L,
    participation: 'Online',
    prerequisites: 'ICS 355 (C or better)',
    schedule: 'Online async',
    faculty: 'David Conner',
    description:
      'Theoretical results, security policy, encryption, key management, digital signatures, certificates, passwords. Ethics: privacy, computer crime, professional ethics. Effects of the computer revolution on society. A-F only. (Once a year)',
  },
  {
    code: 'ICS 426',
    title: 'Computer System Security',
    crn: '68907',
    section: '001',
    credits: '3',
    gradeMode: GRADE_L,
    participation: 'Online',
    prerequisites: 'ICS 355 (C or better)',
    schedule: 'Online async',
    faculty: 'David Conner',
    description:
      'Information flow, confinement, information assurance, malicious programs, vulnerability analysis, network security, writing secure programs. A-F only. (Once a year)',
  },
  {
    code: 'ICS 434',
    title: 'Data Science Fundamentals',
    crn: '55409',
    section: '001',
    credits: '3',
    gradeMode: GRADE_L,
    participation: 'In-Person',
    prerequisites: 'ICS 211 (C or better)',
    schedule: 'MW 10:30 AM - 11:45 AM, UHM POST 319',
    faculty: 'Kyungim Baek',
    description:
      'Introduction to critical statistical and probabilistic concepts that underlie data science as well as tools that play a central role in the daily work of a data scientist. A-F only. (Once a year) (Cross-listed as DATA 434)',
  },
  {
    code: 'ICS 435',
    title: 'Machine Learning Fundamentals',
    crn: '53487',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'Online',
    prerequisites: 'ICS 235 (C or better)',
    schedule: 'TR 9:00 AM - 10:15 AM, Online sync',
    faculty: 'Peter Sadowski',
    description:
      'Introduction to machine learning concepts with a focus on relevant ideas from computational neuroscience. Information processing and learning in the nervous system. Neural networks. Supervised and unsupervised learning. Basics of statistical learning theory. Recommended: MATH 307. (Once a year) (Cross-listed as DATA 435)',
  },
  {
    code: 'ICS 462',
    title: 'AI for Games',
    crn: '68910',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites:
      'ICS 311 or ECE 367 (C), ICS 212 or ECE 205 (C), ICS 314 (C), and PHYS 151 or 170 (D- or better)',
    schedule: 'TR 12:00 PM - 1:15 PM, UHM KELL 103',
    faculty: 'Nurit Kirshenbaum',
    description:
      'Techniques to stimulate intelligence in video games: movement, pathfinding with A* search, decision/behavior trees, state machines, machine learning, tactics. Extend games with your own AI implementations; experience "shootout" contests for the best AI algorithm/implementation. (Alt. years)',
  },
  {
    code: 'ICS 464',
    title: 'Human Computer Interaction I',
    crn: '57299',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'ICS 311 or ECE 367 (C) and ICS 314 (C)',
    schedule: 'TR 3:00 PM - 4:15 PM, UHM POST 318B',
    faculty: 'Daniel Suthers',
    description:
      'Application of concepts and methodologies of human factors, psychology and software engineering to address ergonomic, cognitive, and social factors in the design and evaluation of human-computer systems.',
  },
  {
    code: 'ICS 469',
    title: 'Cognitive Science',
    crn: '56934',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    attributes: 'WI',
    participation: 'Online',
    prerequisites: 'ICS 311 or ECE 367 (C) and ICS 314 (C)',
    schedule: 'Online async + T 1:30 PM - 2:45 PM, Online sync',
    faculty: 'Martha Crosby',
    description:
      'Introduces basic concepts, central problems, and methods from cognitive science. Identifies contributions from disciplines such as cognitive psychology, linguistics, artificial intelligence, philosophy, and neuroscience. A-F only.',
  },
  {
    code: 'ICS 485',
    title: 'Video Game Design',
    crn: '55095',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'ICS 110, ICS 111, or CINE 215 (C or better)',
    schedule: 'W 3:00 PM - 5:30 PM, UHM KELL 103',
    faculty: 'Jason Leigh',
    description:
      'Students will team design, build, and demonstrate video games or related interactive entertainment environments and applications. Topics will include emerging computer science techniques relevant to the development of these types of environments. Junior standing or higher. (Cross-listed as CINE 487)',
  },
  {
    code: 'ICS 487',
    title: '3D Modeling and Animation',
    crn: '68908',
    section: '001',
    credits: '3',
    gradeMode: GRADE_L,
    participation: 'In-Person',
    prerequisites: 'ICS 369 (C or better)',
    schedule: 'TR 1:30 PM - 2:45 PM, UHM POST 325',
    faculty: 'Kaveh Kardan',
    description:
      'Principles, techniques, and history of 3D computer graphics. Modeling and animation techniques will be covered, as well as basic lighting and rendering. A-F only.',
  },
  {
    code: 'ICS 488',
    title: '3D Rendering Techniques',
    crn: '57927',
    section: '001',
    credits: '3',
    gradeMode: GRADE_L,
    participation: 'In-Person',
    prerequisites: 'ICS 369 (C or better)',
    schedule: 'MW 1:30 PM - 2:45 PM, UHM POST 319',
    faculty: 'Kaveh Kardan',
    description:
      'Software development within a commercial 3D application with a focus on scripting and plugin development for procedural modeling, animation, and shading. A-F only.',
  },
  {
    code: 'ICS 491',
    title: 'Special Topics',
    crn: '68909',
    section: '002',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'Two 300-level ICS courses (C or better)',
    schedule: 'MW 12:00 PM - 1:15 PM, UHM POST 318B',
    faculty: 'Katy Tarrit Mirakhorli',
    description:
      'Reflects special interests of faculty. Oriented toward juniors and seniors. Repeatable one time for BS/CS students.',
  },
  {
    code: 'ICS 491',
    title: 'Special Topics',
    crn: '57950',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'Two 300-level ICS courses (C or better)',
    schedule: 'TR 3:00 PM - 4:15 PM, UHM POST 325',
    faculty: 'Kaveh Kardan',
    description:
      'Reflects special interests of faculty. Oriented toward juniors and seniors. Repeatable one time for BS/CS students.',
  },
  {
    code: 'ICS 496',
    title: 'Capstone Project',
    crn: '55461',
    section: '001',
    credits: '3',
    gradeMode: GRADE_L,
    participation: 'In-Person',
    prerequisites: 'ICS 311 or ECE 367 (C) and ICS 314 (C)',
    schedule: 'M 9:00 AM - 11:30 AM, UHM POST 318A',
    faculty: 'Italo De Oliveira Santos',
    description:
      'Project-based course where students work in teams on a software project. Knowledge acquired in the computer science curriculum will be applied to design and implement a software product with potential real-world applicability. Repeatable one time. CS majors only. Senior standing or higher. A-F only.',
  },
  {
    code: 'ICS 499',
    title: 'Computer Project',
    crn: '56284',
    section: '016',
    credits: '1',
    gradeMode: GRADE_CN,
    schedule: 'TBA',
    faculty: 'Peter Sadowski',
    description:
      'Individual or small-group projects in system design or application under faculty supervision.',
    prerequisites: 'Consent',
  },

  // Graduate Level
  {
    code: 'ICS 621',
    title: 'Analysis of Algorithms',
    crn: '57947',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'Graduate standing or consent',
    schedule: 'TR 10:30 AM - 11:45 AM, UHM POST 318B',
    faculty: 'Nodar Sitchinava',
    description:
      'Analysis and design of algorithms: modeling, comparison, measures, applications.',
  },
  {
    code: 'ICS 623',
    title: 'Advanced Cryptography',
    crn: '69108',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'Graduate standing or consent',
    schedule: 'MW 3:00 PM - 4:15 PM, UHM POST 325',
    faculty: 'Depeng Li',
    description:
      'Taxonomy of security properties: methods for defining and proving security. Randomness, pseudorandomness, and indistinguishability. Functional encryption and obfuscation. Zero knowledge.',
  },
  {
    code: 'ICS 635',
    title: 'Machine Learning',
    crn: '69085',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'Online',
    prerequisites: 'Consent',
    schedule: 'TR 9:00 AM - 10:15 AM, Online sync',
    faculty: 'Peter Sadowski',
    description:
      'Introduction to key theoretical concepts of machine learning. Practical experience with decision free methods, artificial neural networks. Bayesian belief networks and contemporary statistical methods including regression, clustering and classification. (Once a year)',
  },
  {
    code: 'ICS 664',
    title: 'Adv Human-Computer Interaction',
    crn: '68917',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'Graduate standing or consent',
    schedule: 'T 3:00 PM - 5:30 PM, UHM KELL 103',
    faculty: 'Nurit Kirshenbaum',
    description:
      'Studies of human performance in designing and using information systems. Emphasizes concepts and methodologies from human factors, psychology, and software engineering relating to human performance.',
  },
  {
    code: 'ICS 668',
    title: 'Social Informatics',
    crn: '68913',
    section: '001',
    credits: '3',
    gradeMode: GRADE_L,
    participation: 'In-Person',
    prerequisites: 'ICS 464, 465, 664, 665, or 667, or LIS 677; or consent',
    schedule: 'TR 6:00 PM - 7:15 PM, UHM SAKAM D101',
    faculty: 'Daniel Suthers',
    description:
      'An advanced introduction to the design of human-computer systems and other technological artifacts for supporting human collaboration in learning, work and social contexts, and to theoretical perspectives and empirical studies of collaboration that inform such design. A-F only.',
  },
  {
    code: 'ICS 682',
    title: 'Numerical Computation',
    crn: '68938',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'Consent',
    schedule: 'TR 1:30 PM - 2:45 PM, UHM POST 318B',
    faculty: 'Andrey Popov',
    description:
      'Selected topics in numerical analysis, mathematical software, and scientific computation; examples include sparse matrix methods, finite element methods, mathematical programming.',
  },
  {
    code: 'ICS 691B',
    title: 'Topics in CS: Area 1',
    crn: '68916',
    section: '002',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'Consent',
    schedule: 'F 1:30 PM - 4:00 PM, UHM POST 325',
    faculty: 'Dusko Pavlovic',
    description:
      'Reflects special interests of faculty in various areas of computer science. (B) area 1; (C) area 2; (D) area 3; (E) area 4; (G) general. Repeatable unlimited times in different topics and different areas.',
  },
  {
    code: 'ICS 691B',
    title: 'Topics in CS: Area 1',
    crn: '57059',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'Consent',
    schedule: 'MW 1:30 PM - 2:45 PM, UHM POST 325',
    faculty: 'Yifan Wang',
    description:
      'Reflects special interests of faculty in various areas of computer science. (B) area 1; (C) area 2; (D) area 3; (E) area 4; (G) general. Repeatable unlimited times in different topics and different areas.',
  },
  {
    code: 'ICS 691E',
    title: 'Topics in CS: Area 4',
    crn: '56047',
    section: '001',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'Consent',
    schedule: 'W 3:00 PM - 5:30 PM, UHM KELL 103',
    faculty: 'Jason Leigh',
    description:
      'Reflects special interests of faculty in various areas of computer science. (B) area 1; (C) area 2; (D) area 3; (E) area 4; (G) general. Repeatable unlimited times in different topics and different areas.',
  },
  {
    code: 'ICS 691E',
    title: 'Topics in CS: Area 4',
    crn: '68912',
    section: '002',
    credits: '3',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    prerequisites: 'Consent',
    schedule: 'MW 12:00 PM - 1:15 PM, UHM POST 325',
    faculty: 'Mehdi Tarrit Mirakhorli',
    description:
      'Reflects special interests of faculty in various areas of computer science. (B) area 1; (C) area 2; (D) area 3; (E) area 4; (G) general. Repeatable unlimited times in different topics and different areas.',
  },
  {
    code: 'ICS 692',
    title: 'Topics Seminar',
    crn: '69100',
    section: '002',
    credits: '1',
    gradeMode: GRADE_CN,
    participation: 'In-Person',
    schedule: 'F 12:00 PM - 1:15 PM, UHM POST 302',
    faculty: 'Peter Sadowski',
    description:
      'Seminar discussing special topics in information and computer science. Topics and number of credits vary. Repeatable unlimited times.',
  },
  {
    code: 'ICS 692',
    title: 'Topics Seminar',
    crn: '56324',
    section: '001',
    credits: '1',
    gradeMode: GRADE_CN,
    participation: 'Online',
    schedule: 'F 9:00 AM - 10:15 AM, Online sync',
    faculty: 'Guylaine Poisson',
    description:
      'Seminar discussing special topics in information and computer science. Topics and number of credits vary. Repeatable unlimited times.',
    notes: 'Waitlist only',
    seatsOpen: 0,
    waitlistOpen: 1,
  },

  // Catalog entries (not offered in Spring 2027 - closed). Added so
  // pathway/prerequisite course references resolve to real titles.
  {
    code: 'ICS 235',
    title: 'Machine Learning Methods',
    credits: '3',
    gradeMode: 'A-F only',
    prerequisites: 'MATH 241, MATH 203, MATH 215, or MATH 251A',
    description:
      'Introduction to contemporary mathematical methods for empirical inference, data modeling, and machine learning.',
    notes: 'Fall only - Cross-listed: DATA 235',
    closed: true,
  },
  {
    code: 'ICS 369',
    title: 'Computational Media Systems',
    credits: '3',
    gradeMode: 'A-F only',
    prerequisites: 'Any ICS 110 (Alpha), ICS 111, or ECE 160, or instructor approval',
    description:
      'Intermediate object-oriented programming within the context of interactive media systems and video game development. Topics: classes, objects, inheritance, polymorphism, abstract classes, interfaces, event-driven programming, vectors, geometric primitives, game mechanics, and relevant design patterns.',
    notes:
      'Restricted to EE, CENG, ICS, CM, CSCI, THEA, DNCE, THDN majors - Cross-listed: ECE 369',
    closed: true,
  },
  {
    code: 'ICS 481',
    title: 'Introduction to Computer Graphics',
    credits: '3',
    prerequisites:
      '(ICS 369 or ECE 369) and (MATH 307 or MATH 311); or consent',
    description:
      'Fundamentals of computer graphics including graphics hardware, representation, manipulation, and display of two- and three-dimensional objects, use of commercial software.',
    closed: true,
  },
  {
    code: 'ICS 482',
    title: 'Topics in Computer Graphics',
    credits: '3',
    gradeMode: 'A-F only',
    prerequisites: 'ICS 369',
    description:
      'Review of selected graphics literature, with a software development project based on a topic of interest.',
    closed: true,
  },
  {
    code: 'ICS 484',
    title: 'Data Visualization',
    credits: '3',
    prerequisites: 'Any ICS 110 (Alpha), ICS 111, or CINE 215',
    description:
      'Introduction to data visualization through practical techniques for turning data into images to produce insight. Topics include: information visualization, geospatial visualization, scientific visualization, social network visualization, and medical visualization.',
    notes:
      'Junior standing or higher - Cross-listed: CINE 484, DATA 484',
    closed: true,
  },
  {
    code: 'ICS 486',
    title: 'Virtual and Augmented Reality Programming',
    credits: '3',
    prerequisites: 'Any ICS 110 (Alpha), ICS 111, or CINE 215',
    description:
      'Students will learn to develop virtual reality and augmented reality applications with turnkey tools as well as through programming. Prior programming experience is not required for this course.',
    notes: 'Cross-listed: CINE 419',
    closed: true,
  },
  {
    code: 'ICS 489',
    title: 'Software Techniques for Computer Visual Effects',
    credits: '3',
    gradeMode: 'A-F only',
    prerequisites: 'ICS 369',
    description:
      'Principles, techniques, and history of visual effects and underlying software techniques for computer visual effects. Project-based course involving the merging of computer generated imagery with live action footage.',
    closed: true,
  },

  {
    code: 'ICS 101A',
    title: 'Digital Tools for the Information World',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 102',
    title: 'Introduction to Data Science',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 103',
    title: 'Introduction to Computer Science Principles',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 104',
    title: 'Introduction to Generative AI',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 110',
    title: 'Introduction to Computer Programming',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 110C',
    title: 'Introduction to Computer Programming: C',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 110D',
    title: 'Introduction to Computer Programming: through animations',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 111A',
    title: 'Introduction to Computer Science I',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 210',
    title: 'Information Systems in Society',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 211A',
    title: 'Introduction to Computer Science II',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 215',
    title: 'Introduction to Scripting',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 222',
    title: 'Basic Concepts of Computer Science',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 290',
    title: 'Computer Science Careers: An Exploration of the Specialties of Computer Science',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 296',
    title: 'Sophomore Project',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 331',
    title: 'Logic Design and Microprocessors',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 351',
    title: 'Network Design and Management',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 361',
    title: 'Foundations of Artificial Intelligence',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 396',
    title: 'Junior Project',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 415',
    title: 'Introduction to Programming for the Web',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 419',
    title: 'The Science, Psychology and Philosophy of Systems Design',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 421',
    title: 'Database Systems II',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 422',
    title: 'Network Science Methodology',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 423',
    title: 'Data Security and Cryptography I',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 424',
    title: 'Application Frameworks',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 427',
    title: 'Programming Approaches to Software Quality Assurance',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 428',
    title: 'Digital Forensics',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 429',
    title: 'Blockchain and Cryptocurrencies',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 431',
    title: 'Computer Architecture',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 432',
    title: 'Concurrent and High-Performance Programming',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 438',
    title: 'Big Data Analytics',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 441',
    title: 'Theory of Computation',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 442',
    title: 'Analytical Models and Methods',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 443',
    title: 'Parallel Algorithms',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 444',
    title: 'Security Science of Machine Learning and Natural Language Processing',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 451',
    title: 'Data Networks',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 452',
    title: 'Software Design for Robotics',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 455',
    title: 'Security and Trust II: Information Assurance',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 461',
    title: 'Artificial Intelligence',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 465',
    title: 'Introduction to Hypermedia',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 466',
    title: 'Design for Mobile Devices',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 471',
    title: 'Probability, Statistics, and Queuing',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 475',
    title: 'Introduction to Bioinformatics Sequences and Genomes Analysis',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 476',
    title: 'Bioinformatics Algorithms and Tool Development',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 483',
    title: 'Computer Vision',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 495',
    title: 'Special Topics in Security',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 601',
    title: 'Applied Computing Industry Seminar',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 602',
    title: 'Practical Problem Solving with Algorithms',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 603',
    title: 'Applied Computing Fundamentals',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 604',
    title: 'Applied Data Science',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 605',
    title: 'Applied Artificial Intelligence',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 606',
    title: 'Intelligent Autonomous Agents',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 609',
    title: 'Practicum / Internship',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 611',
    title: 'Compiler Theory and Construction',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 612',
    title: 'Theory of Operating Systems',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 613',
    title: 'Advanced Software Engineering',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 614',
    title: 'Medical Informatics I',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 615',
    title: 'Software Quality and Maintenance',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 616',
    title: 'Information Architecture and Web Design',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 622',
    title: 'Network Science',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 624',
    title: 'Advanced Data Management',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 632',
    title: 'Principles of High Performance Computing',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 636',
    title: 'Information Theory in Machine Learning',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 637',
    title: 'Deep Learning with Neural Networks',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 639',
    title: 'Human-Centered Artificial Intelligence',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 641',
    title: 'Advanced Theory of Computation',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 643',
    title: 'Advanced Parallel Algorithms',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 644',
    title: 'Advanced Security Science of Machine Learning and Natural Language Processing',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 651',
    title: 'Computer Networks',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 655',
    title: 'Security and Trust III: Cyber Security and Commerce',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 660',
    title: 'Computer Architecture I',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 661',
    title: 'Advanced Artificial Intelligence',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 663',
    title: 'Pattern Recognition',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 665',
    title: 'User Interfaces and Hypermedia',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 667',
    title: 'HCI Design Methods',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 669',
    title: 'Social Computing',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 674',
    title: 'Evolutionary Computation I: Survey of Methods',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 675',
    title: 'Bioinformatics: Sequences Analysis',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 676',
    title: 'Bioinformatics: Microarrays',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 681',
    title: 'Computer Graphics',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 683',
    title: 'Advanced Computer Vision',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 684',
    title: 'Advanced Data Visualization',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 685',
    title: 'Virtual and Augmented Reality',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 686',
    title: 'Digital Video Information',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 690',
    title: 'Seminar in ICS',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 691',
    title: 'Topics in Computer Science',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 691C',
    title: 'Topics in Computer Science: area 2',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 691D',
    title: 'Topics in Computer Science: area 3',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 691G',
    title: 'Topics in Computer Science: general',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 695',
    title: 'Advanced Special Topics in Security',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 699',
    title: 'Directed Reading/Research',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 700',
    title: 'Thesis Research',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },

  {
    code: 'ICS 800',
    title: 'Dissertation Research',
    credits: '—',
    notes: 'Catalog entry - not offered in Spring 2027',
    closed: true,
  },
];

/**
 * Modality for a course. Sections with only online meeting patterns are
 * 'Online', a mix of in-person and online is 'Hybrid', and courses without
 * participation info default to 'In-Person'.
 */
export const courseParticipation = (course: IcsCourse): Participation =>
  course.participation ?? 'In-Person';

export type SectionStatus = 'Open' | 'Waitlist' | 'Closed' | 'Full' | 'Unknown';

/** Section availability status. Missing seat-count data -> 'Unknown' (the
 *  sync had no count row for the CRN); seatsOpen > 0 -> 'Open';
 *  seatsOpen == 0 -> 'Waitlist' when the waitlist has space, else 'Full'.
 *  'Closed' is reserved for sections closed to enrollment. */
export const sectionStatus = (course: IcsCourse): SectionStatus => {
  if (course.closed) return 'Closed';
  if (course.seatsOpen === undefined) return 'Unknown';
  if (course.seatsOpen > 0) return 'Open';
  return (course.waitlistOpen ?? 0) > 0 ? 'Waitlist' : 'Full';
};

/** Returns the catalog level group for a course code like "ICS 311". */
export const courseLevel = (code: string): string => {
  const num = parseInt(code.split(' ')[1], 10);
  if (num < 200) return '100-Level';
  if (num < 300) return '200-Level';
  if (num < 400) return '300-Level';
  if (num < 600) return '400-Level';
  return 'Graduate';
};

/** Extracts the numeric course number: 'ICS 691B' -> 691, 'ICS 110P' -> 110. */
export const courseNumber = (code: string): number => {
  const n = parseInt(code.split(' ')[1] ?? '', 10);
  return Number.isNaN(n) ? -1 : n;
};

/** Pathway/requirement codes may be suffix-less ('ICS 691') while Banner
 *  schedules suffixed variants ('ICS 691B', 'ICS 691E'). A suffix-less
 *  requirement matches any same-subject variant; a requirement that DOES
 *  carry a suffix ('ICS 691B') stays exact. */
export const pathwayCodeMatches = (requirement: string, code: string): boolean => {
  if (requirement === code) return true;
  const [reqSubject, reqNumber] = requirement.split(' ');
  const [subject] = code.split(' ');
  if (reqSubject !== subject || !reqNumber || /[A-Za-z]$/.test(reqNumber)) {
    return false;
  }
  return courseNumber(requirement) === courseNumber(code);
};

export type CourseStatus = 'Core' | 'Undergraduate' | 'Graduate' | 'Noncredit';

/** BA ICS General Track core courses (ics.hawaii.edu BA flowchart).
 *  Pair-choice requirements (312/331, 313/361, 351/451, 222+355) are
 *  options rather than fixed core and are intentionally excluded. */
const CORE_CODES = new Set<string>([
  'ICS 111',
  'ICS 141',
  'ICS 211',
  'ICS 212',
  'ICS 241',
  'ICS 311',
  'ICS 314',
  'ICS 321',
  'ICS 332',
]);

/** Course codes that do not count toward degree credit. Empty until the
 *  noncredit course list is confirmed. */
const NONCREDIT_CODES = new Set<string>([]);

/** Academic status of a course: BA core courses -> 'Core'; explicit
 *  noncredit codes -> 'Noncredit'; 500-level and above -> 'Graduate';
 *  everything else -> 'Undergraduate'. */
export const courseStatus = (code: string): CourseStatus => {
  if (CORE_CODES.has(code)) return 'Core';
  if (NONCREDIT_CODES.has(code)) return 'Noncredit';
  return courseNumber(code) >= 500 ? 'Graduate' : 'Undergraduate';
};

export interface PathwayRequirement {
  /** Column heading shown above the list, e.g. "Core Courses". */
  title: string;
  /** Course codes listed with their catalog titles when available. */
  courses?: string[];
  /** Selection rule shown under the course list, e.g. "choose one". */
  hint?: string;
  /** Free-text requirement shown instead of a course list. */
  text?: string;
}

/** Titles for non-ICS courses required by degree pathways. Fallback for
 *  pathwayCourseTitle when the course isn't offered in the current term and
 *  therefore has no live catalog entry. */
export const RELATED_COURSE_TITLES: Record<string, string> = {
  'MATH 215': 'Applied Calculus I',
  'MATH 216': 'Applied Calculus II',
  'MATH 241': 'Calculus I',
  'MATH 242': 'Calculus II',
  'MATH 251A': 'Accelerated Calculus I',
  'MATH 252A': 'Accelerated Calculus II',
  'MATH 301': 'Introduction to Discrete Mathematics',
  'MATH 307': 'Linear Alg & Diff Eq',
  'MATH 311': 'Introduction to Linear Algebra',
  'MATH 372': 'Elem Probability & Statistics',
  'ECE 406': 'Introduction to Computer and Network Security',
  'ICS 110D': 'Introduction to Computer Programming Through Animations',
  'ICS 215': 'Introduction to Scripting',
  'ICS 222': 'Basic Concepts of Computer Science',
  'ICS 235': 'Machine Learning Methods',
  'ICS 331': 'Logic Design and Microprocessors',
  'ICS 351': 'Network Design and Management',
  'ICS 361': 'Introduction to Artificial Intelligence Programming',
  'ICS 369': 'Computational Media Systems',
  'ICS 422': 'Network Science Methodology',
  'ICS 423': 'Data Security and Cryptography I',
  'ICS 428': 'Digital Forensics',
  'ICS 438': 'Big Data Analytics',
  'ICS 451': 'Data Networks',
  'ICS 455': 'Security and Trust II: Information Assurance',
  'ICS 475': 'Introduction to Bioinformatics Sequences and Genomes Analysis',
  'ICS 481': 'Introduction to Computer Graphics',
  'ICS 482': 'Topics in Computer Graphics',
  'ICS 483': 'Computer Vision',
  'ICS 484': 'Data Visualization',
  'ICS 486': 'Virtual and Augmented Reality',
  'ICS 489': 'Software Techniques for Computer Visual Effects',
  'ICS 495': 'Special Topics in Security',
};

export interface DegreePathway {
  key: string;
  label: string;
  /** Every course code eligible for this pathway (shared core + options). */
  courses: string[];
  /** One-line summary of the double-count rules shown when filter is active. */
  note?: string;
  /** Longer description of the degree track shown in the pathway card. */
  description?: string;
  /** Structured requirement groups rendered as columns in the pathway card. */
  requirements?: PathwayRequirement[];
}

/** Courses every ICS degree pathway requires (BS/MS bulletin assumption). */
const SHARED_PATHWAY_COURSES = [
  'ICS 111',
  'ICS 141',
  'ICS 211',
  'ICS 212',
  'ICS 241',
  'ICS 311',
  'ICS 314',
];

/** Calculus I/II pick-one groups — non-ICS "related requirements" shared by
 *  the BA tracks (ics.hawaii.edu BA ICS page). */
const CALC_I_CODES = ['MATH 215', 'MATH 241', 'MATH 251A'];
const CALC_II_CODES = ['MATH 216', 'MATH 242', 'MATH 252A'];
const CALC_RELATED_CODES = [...CALC_I_CODES, ...CALC_II_CODES];
const CALC_RELATED_HINT =
  'Calc I: MATH 215, 241, or 251A — Calc II: MATH 216, 242, or 252A';

/** Discrete-math + stats related requirements shared by the CCM and
 *  Data Science tracks, in the order the department lists them:
 *  MATH 301, then MATH 307 or 311, then MATH 372. */
const DS_MATH_CODES = ['MATH 301', 'MATH 307', 'MATH 311', 'MATH 372'];
const DS_MATH_HINT = 'MATH 301, MATH 307 or 311, and MATH 372';

/** Shared BAM pathway notes. */
const BAM_690_HINT = 'BAM students also take ICS 690 (1 cr)';
const MATH_307_OR_372_HINT =
  'Either MATH 307 (Linear Algebra) or MATH 372 (Probability & Statistics)';

const BA_CORE_COURSES = [
  'ICS 111',
  'ICS 141',
  'ICS 211',
  'ICS 212',
  'ICS 241',
  'ICS 311',
  'ICS 314',
  'ICS 321',
  'ICS 332',
];

/** B.S. requirement wording shared across the four BS tracks. */
const BS_400E_HINT =
  'At least four ICS or other approved courses at the 400 level or above';
const ICS_212_OR_215 = 'ICS 212 or ICS 215';
const DS_ELECTIVES_HINT =
  'Three approved 400+ electives — non-ICS data-modeling courses may count ' +
  '(e.g. ECON 425/427, MATH 407/471/472)';

/**
 * Degree pathways. Undergraduate group = pick one course;
 * graduate group = pick up to two. Minimum grade B (not B-) in all cases.
 * BAM students additionally take ICS 690 (1 cr) beyond BS requirements.
 */
export const DEGREE_PATHWAYS: DegreePathway[] = [
  {
    key: 'ba-ics',
    label: 'B.A. ICS - General Track',
    courses: [
      'ICS 111',
      'ICS 141',
      'ICS 211',
      'ICS 212',
      'ICS 222',
      'ICS 241',
      'ICS 311',
      'ICS 312',
      'ICS 313',
      'ICS 314',
      'ICS 321',
      'ICS 331',
      'ICS 332',
      'ICS 351',
      'ICS 355',
      'ICS 361',
      'ICS 451',
    ],
    description:
      'The B.A. ICS General Track combines the ICS core sequence with an approved concentration in a second field. Students submit a short degree proposal describing their plan of study.',
    requirements: [
      { title: 'Core Courses', courses: BA_CORE_COURSES },
      {
        title: 'Required Options',
        courses: [
          'ICS 312',
          'ICS 331',
          'ICS 313',
          'ICS 361',
          'ICS 351',
          'ICS 451',
          'ICS 222',
          'ICS 355',
        ],
        hint: 'Choose two of the four options — ICS 312 or 331, ICS 313 or 361, ICS 351 or 451, or both ICS 222 and 355',
      },
      {
        title: 'Concentration',
        text: 'At least one ICS 400-level+ course and four 300-level+ concentration courses, which may come from any department (min. 12 credits).',
      },
    ],
  },
  {
    key: 'ba-ics-sec',
    label: 'B.A. ICS - Security Science',
    courses: [
      'ICS 111',
      'ICS 141',
      'ICS 211',
      'ICS 212',
      'ICS 215',
      'ICS 241',
      'ICS 311',
      'ICS 314',
      'ICS 321',
      'ICS 332',
      'ICS 222',
      'ICS 351',
      'ICS 355',
      'ICS 423',
      'ICS 425',
      'ICS 426',
      'ICS 428',
      'ICS 451',
      'ICS 455',
      'ICS 495',
      'ECE 406',
      ...CALC_RELATED_CODES,
    ],
    description:
      'The B.A. ICS Security Science track layers security and trust coursework on top of the ICS core, preparing students for security-focused careers or graduate study.',
    requirements: [
      {
        title: 'Core Courses',
        courses: [
          'ICS 111',
          'ICS 141',
          'ICS 211',
          'ICS 212',
          'ICS 215',
          'ICS 241',
          'ICS 311',
          'ICS 314',
          'ICS 321',
          'ICS 332',
        ],
        hint: 'ICS 212 or ICS 215',
      },
      {
        title: 'Required',
        courses: ['ICS 222', 'ICS 355', 'ICS 351', 'ICS 451'],
        hint: 'ICS 351 or ICS 451',
      },
      {
        title: 'Electives (pick 4)',
        courses: ['ICS 423', 'ICS 425', 'ICS 426', 'ICS 428', 'ICS 455', 'ICS 495', 'ECE 406'],
      },
      {
        title: 'Related Courses',
        courses: CALC_RELATED_CODES,
        hint: CALC_RELATED_HINT,
      },
    ],
  },
  {
    key: 'ba-ics-ccm',
    label: 'B.A. ICS - Creative Computational Media',
    courses: [
      'ICS 110D',
      'ICS 111',
      'ICS 211',
      'ICS 212',
      'ICS 235',
      'ICS 311',
      'ICS 314',
      'ICS 321',
      'ICS 355',
      'ICS 369',
      'ICS 464',
      'ICS 481',
      'ICS 482',
      'ICS 484',
      'ICS 485',
      'ICS 486',
      'ICS 487',
      'ICS 488',
      'ICS 489',
      'ICS 496',
      ...CALC_RELATED_CODES,
      ...DS_MATH_CODES,
    ],
    description:
      'The B.A. ICS Creative Computational Media track blends the ICS core with electives in computer graphics, games, and digital content creation.',
    requirements: [
      {
        title: 'Core Courses',
        courses: [
          'ICS 110D',
          'ICS 111',
          'ICS 211',
          'ICS 212',
          'ICS 235',
          'ICS 311',
          'ICS 314',
          'ICS 321',
          'ICS 355',
          'ICS 369',
          'ICS 481',
          'ICS 487',
        ],
        hint: 'ICS 235 is offered Fall only',
      },
      {
        title: 'Electives (pick 4)',
        courses: [
          'ICS 464',
          'ICS 482',
          'ICS 484',
          'ICS 485',
          'ICS 486',
          'ICS 488',
          'ICS 489',
          'ICS 496',
        ],
      },
      {
        title: 'Related Courses',
        courses: [...CALC_RELATED_CODES, ...DS_MATH_CODES],
        hint: `${CALC_RELATED_HINT}; also ${DS_MATH_HINT}`,
      },
    ],
  },
  {
    key: 'bs-cs',
    label: 'B.S. CS - General Track',
    courses: [
      'ICS 111', 'ICS 141', 'ICS 211', 'ICS 212', 'ICS 215', 'ICS 241',
      'ICS 311', 'ICS 312', 'ICS 313', 'ICS 314', 'ICS 321', 'ICS 331',
      'ICS 332', 'ICS 351', 'ICS 355', 'ICS 361', 'ICS 451', 'ICS 496',
      'MATH 307', 'MATH 372',
    ],
    description:
      'In-depth CS foundation for software careers or graduate school. Requires the ICS 496 Capstone Project. 57 credits, 18 courses.',
    requirements: [
      {
        title: 'Core Courses',
        courses: ['ICS 111', 'ICS 141', 'ICS 211', 'ICS 212', 'ICS 241',
          'ICS 311', 'ICS 314', 'ICS 321', 'ICS 332', 'ICS 355', 'ICS 496'],
        hint: ICS_212_OR_215,
      },
      {
        title: 'Required Options',
        courses: ['ICS 312', 'ICS 331', 'ICS 313', 'ICS 361', 'ICS 351', 'ICS 451'],
        hint: 'One course in two of the three pairs — ICS 312 or 331, ICS 313 or 361, ICS 351 or 451',
      },
      { title: 'Electives (400+)', hint: BS_400E_HINT },
      {
        title: 'Related Courses',
        courses: ['MATH 307', 'MATH 372'],
        hint: MATH_307_OR_372_HINT,
      },
    ],
  },
  {
    key: 'bs-cs-ds',
    label: 'B.S. CS - Data Science',
    courses: [
      'ICS 111', 'ICS 211', 'ICS 212', 'ICS 235', 'ICS 311', 'ICS 314',
      'ICS 321', 'ICS 355', 'ICS 422', 'ICS 434', 'ICS 435', 'ICS 438',
      'ICS 475', 'ICS 483', 'ICS 484', 'ICS 496',
      ...DS_MATH_CODES,
    ],
    description:
      'CS foundation focused on data modeling, visualization, statistics, and machine learning. 57 credits, 18 courses.',
    requirements: [
      {
        title: 'Core Courses',
        courses: ['ICS 111', 'ICS 211', 'ICS 212', 'ICS 235', 'ICS 311',
          'ICS 314', 'ICS 321', 'ICS 355', 'ICS 434', 'ICS 435', 'ICS 438', 'ICS 484'],
      },
      {
        title: 'Electives (pick 3)',
        courses: ['ICS 422', 'ICS 475', 'ICS 483', 'ICS 496'],
        hint: DS_ELECTIVES_HINT,
      },
      {
        title: 'Related Courses',
        courses: DS_MATH_CODES,
        hint: DS_MATH_HINT,
      },
    ],
  },
  {
    key: 'bs-cs-sec',
    label: 'B.S. CS - Security Science',
    courses: [
      'ICS 111', 'ICS 141', 'ICS 211', 'ICS 212', 'ICS 215', 'ICS 222',
      'ICS 241', 'ICS 311', 'ICS 312', 'ICS 314', 'ICS 321', 'ICS 331',
      'ICS 332', 'ICS 351', 'ICS 355', 'ICS 423', 'ICS 425', 'ICS 426',
      'ICS 428', 'ICS 451', 'ICS 455', 'ICS 495', 'ECE 406',
      'MATH 307', 'MATH 372',
    ],
    description:
      'CS foundation focused on cyber security — technical capabilities and conceptual background for the field. 54 credits, 17 courses.',
    requirements: [
      {
        title: 'Core Courses',
        courses: ['ICS 111', 'ICS 141', 'ICS 211', 'ICS 212', 'ICS 241',
          'ICS 311', 'ICS 314', 'ICS 321', 'ICS 222', 'ICS 355'],
        hint: ICS_212_OR_215,
      },
      {
        title: 'Required Options',
        courses: ['ICS 351', 'ICS 451', 'ICS 312', 'ICS 331', 'ICS 332'],
        hint: 'ICS 351 or 451 — and one of ICS 312, 331, or 332',
      },
      {
        title: 'Electives (pick 4)',
        courses: ['ICS 423', 'ICS 425', 'ICS 426', 'ICS 428', 'ICS 455', 'ICS 495', 'ECE 406'],
      },
      {
        title: 'Related Courses',
        courses: ['MATH 307', 'MATH 372'],
        hint: MATH_307_OR_372_HINT,
      },
    ],
  },
  {
    key: 'bs-cs-ccm',
    label: 'B.S. CS - Creative Computational Media',
    courses: [
      'ICS 110D', 'ICS 111', 'ICS 211', 'ICS 212', 'ICS 235', 'ICS 311',
      'ICS 314', 'ICS 321', 'ICS 355', 'ICS 369', 'ICS 464', 'ICS 481',
      'ICS 482', 'ICS 484', 'ICS 485', 'ICS 486', 'ICS 487', 'ICS 488',
      'ICS 489', 'ICS 496',
      ...DS_MATH_CODES,
    ],
    description:
      'CS with a Creative Computational Media concentration, in collaboration with the Academy for Creative Media. 62 credits.',
    requirements: [
      {
        title: 'Core Courses',
        courses: ['ICS 110D', 'ICS 111', 'ICS 211', 'ICS 212', 'ICS 235',
          'ICS 311', 'ICS 314', 'ICS 321', 'ICS 355', 'ICS 369', 'ICS 481',
          'ICS 487', 'ICS 488', 'ICS 496'],
      },
      {
        title: 'Electives (pick 2)',
        courses: ['ICS 464', 'ICS 482', 'ICS 484', 'ICS 485', 'ICS 486', 'ICS 489'],
      },
      {
        title: 'Related Courses',
        courses: DS_MATH_CODES,
        hint: DS_MATH_HINT,
      },
    ],
  },
  {
    key: 'bs-ms-cs',
    label: 'B.S. & M.S. in Computer Science',
    courses: [
      ...SHARED_PATHWAY_COURSES,
      'ICS 414',
      'ICS 435',
      'ICS 451',
      'ICS 466',
      'ICS 613',
      'ICS 621',
      'ICS 632',
      'ICS 664',
      'ICS 691',
      'MATH 307',
      'MATH 372',
    ],
    description:
      'Double-count pathway: approved courses count toward both the B.S. and M.S. in Computer Science. Minimum grade of B (not B-) is required in all double-counted courses.',
    requirements: [
      { title: 'Shared Core', courses: SHARED_PATHWAY_COURSES },
      {
        title: 'Undergraduate Pick (1)',
        courses: ['ICS 414', 'ICS 435', 'ICS 451', 'ICS 466'],
      },
      {
        title: 'Graduate Picks (up to 2)',
        courses: ['ICS 613', 'ICS 621', 'ICS 632', 'ICS 664', 'ICS 691'],
        hint: BAM_690_HINT,
      },
      {
        title: 'Related Courses',
        courses: ['MATH 307', 'MATH 372'],
        hint: MATH_307_OR_372_HINT,
      },
    ],
  },
  {
    key: 'bs-ms-cs-ds',
    label: 'B.S. CS/Data Science + M.S. CS',
    courses: [
      ...SHARED_PATHWAY_COURSES,
      'ICS 451',
      'ICS 466',
      'ICS 483',
      'ICS 491',
      'ICS 613',
      'ICS 621',
      'ICS 622',
      'ICS 664',
      'ICS 691',
      ...DS_MATH_CODES,
    ],
    description:
      'Double-count pathway for the CS/Data Science B.S.: approved courses count toward both degrees. Minimum grade of B (not B-) is required in all double-counted courses.',
    requirements: [
      { title: 'Shared Core', courses: SHARED_PATHWAY_COURSES },
      {
        title: 'Undergraduate Pick (1)',
        courses: ['ICS 451', 'ICS 466', 'ICS 483', 'ICS 491'],
      },
      {
        title: 'Graduate Picks (up to 2)',
        courses: ['ICS 613', 'ICS 621', 'ICS 622', 'ICS 664', 'ICS 691'],
        hint: BAM_690_HINT,
      },
      {
        title: 'Related Courses',
        courses: DS_MATH_CODES,
        hint: DS_MATH_HINT,
      },
    ],
  },
  {
    key: 'bs-ms-cs-sec',
    label: 'B.S. CS/Security Science + M.S. CS',
    courses: [
      ...SHARED_PATHWAY_COURSES,
      'ICS 423',
      'ICS 426',
      'ICS 455',
      'ICS 495',
      'ICS 621',
      'ICS 623',
      'ICS 655',
      'ICS 691',
      'ECE 406',
      'MATH 307',
      'MATH 372',
    ],
    description:
      'Double-count pathway for the CS/Security Science B.S.: approved courses count toward both degrees. Minimum grade of B (not B-) is required in all double-counted courses.',
    requirements: [
      { title: 'Shared Core', courses: SHARED_PATHWAY_COURSES },
      {
        title: 'Undergraduate Pick (1)',
        courses: ['ICS 423', 'ICS 426', 'ICS 455', 'ICS 495'],
      },
      {
        title: 'Graduate Picks (up to 2)',
        courses: ['ICS 621', 'ICS 623', 'ICS 655', 'ICS 691'],
        hint: BAM_690_HINT,
      },
      {
        title: 'Related Courses',
        courses: ['MATH 307', 'MATH 372'],
        hint: MATH_307_OR_372_HINT,
      },
    ],
  },
  {
    key: 'bs-ms-cs-ccm',
    label: 'B.S. CS/Creative Computational Media + M.S. CS',
    courses: [
      ...SHARED_PATHWAY_COURSES,
      'ICS 487',
      'ICS 488',
      'ICS 621',
      'ICS 664',
      'ICS 681',
      'ICS 684',
      'ICS 685',
      'ICS 691',
      ...DS_MATH_CODES,
    ],
    description:
      'Double-count pathway for the CS/Creative Computational Media B.S.: approved courses count toward both degrees. Minimum grade of B (not B-) is required in all double-counted courses.',
    requirements: [
      { title: 'Shared Core', courses: SHARED_PATHWAY_COURSES },
      {
        title: 'Undergraduate Pick (1)',
        courses: ['ICS 487', 'ICS 488'],
      },
      {
        title: 'Graduate Picks (up to 2)',
        courses: ['ICS 621', 'ICS 664', 'ICS 681', 'ICS 684', 'ICS 685', 'ICS 691'],
        hint: BAM_690_HINT,
      },
      {
        title: 'Related Courses',
        courses: DS_MATH_CODES,
        hint: DS_MATH_HINT,
      },
    ],
  },
];
