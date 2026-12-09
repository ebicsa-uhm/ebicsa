'use client';

import { memo, Suspense, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Collapse,
  Container,
  Dropdown,
  Form,
  Pagination,
  Table,
} from 'react-bootstrap';
import { GridFill, List } from 'react-bootstrap-icons';
import { parseMeetings } from '@/lib/parse-meetings';
import { allCourses, CATALOG_SYNCED_AT, CATALOG_TERM } from '@/data/courseCatalog';
import { termLabel } from '@/lib/catalog-term';
import { ATTRIBUTE_LABELS } from '@/data/attributeLabels';
import {
  courseLevel,
  courseNumber,
  courseParticipation,
  courseStatus,
  sectionStatus,
  pathwayCodeMatches,
  DEGREE_PATHWAYS,
  RELATED_COURSE_TITLES,
  icsCourses as legacyIcsCourses,
  type IcsCourse,
  type CourseStatus,
  type Participation,
  type SectionStatus,
} from '@/data/icsCourses';
import styles from './courses.module.css';

const PARTICIPATION: ('Any' | Participation)[] = [
  'Any',
  'In-Person',
  'Hybrid',
  'Online',
  'Online Async',
  'TBA',
];
const STATUS_OPTIONS: ('Any' | SectionStatus)[] = [
  'Any',
  'Open',
  'Waitlist',
  'Closed',
  'Full',
  'Unknown',
];
const STATUS_BADGE: Record<CourseStatus, string> = {
  Core: 'success',
  Undergraduate: 'primary',
  Graduate: 'info',
  Noncredit: 'secondary',
};
const PAGE_SIZE = 10;
const BLOCK_PAGE_SIZE = 12;

/** Search scopes shown in the dropdown beside the search bar. */
const SEARCH_FIELDS: [key: string, label: string][] = [
  ['all', 'All Fields'],
  ['alpha', 'Course Alpha'],
  ['number', 'Course Number'],
  ['title', 'Course Name'],
  ['weekday', 'Weekday'],
  ['crn', 'CRN'],
  ['professor', 'Professor'],
];

const WEEKDAY_LETTERS: Record<string, string> = {
  monday: 'M',
  tuesday: 'T',
  wednesday: 'W',
  thursday: 'R',
  friday: 'F',
};

/** Maps a search term to day letters: 'f'/'friday' -> F, 'th'/'thursday' -> R, 'mw' -> MW. */
const weekdayLetters = (q: string): string => {
  if (/^[mtwrf]+$/i.test(q)) return q.toUpperCase();
  const name = Object.keys(WEEKDAY_LETTERS).find((d) => d.startsWith(q) || q.startsWith(d));
  return name ? WEEKDAY_LETTERS[name] : '';
};

const matchField = (c: IcsCourse, field: string, q: string): boolean => {
  const includes = (s?: string) => (s ?? '').toLowerCase().includes(q);
  switch (field) {
    case 'alpha':
      return includes(c.code.split(' ')[0]);
    case 'number':
      return includes(c.code.split(' ')[1]);
    case 'title':
      return includes(c.title);
    case 'crn':
      return includes(c.crn);
    case 'professor':
      return includes(c.faculty);
    case 'weekday': {
      const letters = weekdayLetters(q);
      if (!letters) return includes(c.schedule);
      const days = parseMeetings(c.schedule)
        .map((m) => m.days)
        .join('');
      return [...letters].every((l) => days.includes(l));
    }
    default:
      return false;
  }
};

interface SchedulePattern {
  label: string;
  location?: string;
  online: boolean;
}

/** Converts "9:00 AM"/"1:30 PM" style times to 24-hour "09:00"/"13:30". */
const to24h = (s: string): string =>
  s.replace(/\b(\d{1,2}):(\d{2})\s*(AM|PM)\b/gi, (_, h, m, ap) => {
    let hour = parseInt(h, 10) % 12;
    if (/pm/i.test(ap)) hour += 12;
    return `${String(hour).padStart(2, '0')}:${m}`;
  });

const scheduleCache = new Map<string, SchedulePattern[]>();

/** Splits a schedule string ("MW 9:00 AM - 10:15 AM, UHM KUY 101 + Online
 *  async") into meeting patterns with building locations separated out.
 *  Results are cached since many sections share identical schedule strings. */
const parseSchedule = (schedule: string | undefined): SchedulePattern[] => {
  if (!schedule) return [];
  const cached = scheduleCache.get(schedule);
  if (cached) return cached;
  const patterns = schedule.split(' + ').map((raw) => {
    const part = raw.trim();
    const idx = part.indexOf(', UHM');
    if (idx !== -1) {
      return {
        label: to24h(part.slice(0, idx)),
        location: part.slice(idx + 2),
        online: false,
      };
    }
    const cidx = part.lastIndexOf(', ');
    if (cidx !== -1 && /^online/i.test(part.slice(cidx + 2))) {
      return { label: to24h(part.slice(0, cidx)), online: true };
    }
    return { label: to24h(part), online: /^online/i.test(part) };
  });
  scheduleCache.set(schedule, patterns);
  return patterns;
};

const locationsOf = (patterns: SchedulePattern[]): string[] => {
  const locations = [
    ...new Set(patterns.map((p) => p.location).filter((l): l is string => !!l)),
  ];
  if (patterns.some((p) => p.online)) locations.push('Online');
  return locations;
};

/** Resolves a pathway course code to its catalog title. Live catalog entries
 *  win; courses not offered this term fall back to the legacy curated list,
 *  then to RELATED_COURSE_TITLES for non-ICS requirements. Suffix-less codes
 *  like 'ICS 691' fall back to numeric matching ('ICS 691B'/'ICS 691E'). */
const pathwayCourseTitle = (code: string): string | undefined => {
  const sources = [allCourses, legacyIcsCourses];
  for (const source of sources) {
    const exact = source.find((c) => c.code === code);
    if (exact) return exact.title;
  }
  if (RELATED_COURSE_TITLES[code]) return RELATED_COURSE_TITLES[code];
  const parts = code.split(' ');
  if (parts.length !== 2 || /[A-Za-z]$/.test(parts[1])) return undefined;
  const num = courseNumber(code);
  for (const source of sources) {
    const match = source.find(
      (c) => c.code.split(' ')[0] === parts[0] && courseNumber(c.code) === num
    );
    if (match) return match.title;
  }
  return undefined;
};

const ScheduleList = ({ patterns }: { patterns: SchedulePattern[] }) => {
  if (patterns.length <= 1) return <>{patterns[0]?.label ?? '—'}</>;
  const onsite = patterns.filter((p) => !p.online);
  const online = patterns.filter((p) => p.online);
  return (
    <ul className="list-unstyled mb-0">
      {[...onsite, ...online].map((p, i) => (
        <li key={`${p.label}-${i}`}>
          <span aria-hidden="true" className="me-1">
            {p.online ? '◦' : '•'}
          </span>
          {p.label}
        </li>
      ))}
    </ul>
  );
};

const CourseDetail = ({ course }: { course: IcsCourse }) => (
  <td colSpan={9} className="bg-light">
    <div className="small">{course.description ?? 'No description available.'}</div>
    {course.notes && (
      <div className="small text-muted mt-1 fst-italic" style={{ whiteSpace: 'pre-line' }}>
        {course.notes}
      </div>
    )}
    {(course.gradeMode || course.attributes) && (
      <div className="text-muted small mt-1">
        {[course.gradeMode, course.attributes].filter(Boolean).join(' · ')}
      </div>
    )}
  </td>
);

const CourseRow = memo(function CourseRow({ course }: { course: IcsCourse }) {
  const [open, setOpen] = useState(false);
  const patterns = parseSchedule(course.schedule);
  const status = courseStatus(course.code);
  const locations = locationsOf(patterns);
  return (
    <>
      <tr>
        <td className="text-center" style={{ width: '1%' }}>
          <Button
            size="sm"
            variant="link"
            className="p-0 text-secondary"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={`${open ? 'Hide' : 'Show'} details for ${course.code}`}
          >
            {open ? '▾' : '▸'}
          </Button>
        </td>
        <td className="text-nowrap fw-semibold">
          {course.code}
          {course.crn && (
            <div className="text-muted small fw-normal">
              CRN {course.crn}
              {course.section && ` · Sec ${course.section}`}
            </div>
          )}
        </td>
        <td>
          {course.title}
        </td>
        <td className="text-center">
          <Badge bg={STATUS_BADGE[status]}>{status}</Badge>
        </td>
        <td>{course.faculty ?? '—'}</td>
        <td className="small">{locations.length ? locations.join(', ') : '—'}</td>
        <td className="small">{course.prerequisites ?? 'Unknown'}</td>
        <td className="small">
          <ScheduleList patterns={patterns} />
        </td>
        <td className="text-nowrap">{courseParticipation(course)}</td>
      </tr>
      <tr className={open ? styles['course-detail'] : `${styles['course-detail']} d-none`}>
        <CourseDetail course={course} />
      </tr>
    </>
  );
});

const CourseCard = memo(function CourseCard({ course }: { course: IcsCourse }) {
  const patterns = parseSchedule(course.schedule);
  const status = courseStatus(course.code);
  const locations = locationsOf(patterns);
  return (
    <Card className="mb-2">
      <Card.Body className="py-2">
        <div className="d-flex justify-content-between align-items-start gap-2">
          <div>
            <span className="fw-semibold">{course.code}</span>
            {course.crn && (
              <span className="text-muted small ms-2">
                CRN {course.crn}
                {course.section && ` · Sec ${course.section}`}
              </span>
            )}
          </div>
          <Badge bg={STATUS_BADGE[status]}>{status}</Badge>
        </div>
        <div className="fw-semibold">{course.title}</div>
        {course.notes && (
          <details className="small text-muted mt-1">
            <summary className="fst-italic" style={{ cursor: 'pointer' }}>
              Section notes
            </summary>
            <div className="fst-italic mt-1" style={{ whiteSpace: 'pre-line' }}>
              {course.notes}
            </div>
          </details>
        )}
        <div className="small mt-1">
          <ScheduleList patterns={patterns} />
        </div>
        <div className="small text-muted mt-1">
          {[
            locations.length ? locations.join(', ') : '—',
            course.faculty ?? '—',
            courseParticipation(course),
            `Pre-req: ${course.prerequisites ?? 'Unknown'}`,
          ].join(' · ')}
        </div>
      </Card.Body>
    </Card>
  );
});

interface Filters {
  query: string;
  participation: 'Any' | Participation;
  pathway: string;
  status: 'Any' | SectionStatus;
  subject: string;
  attribute: string;
}

const DEFAULT_FILTERS: Filters = {
  query: '',
  participation: 'Any',
  pathway: 'Any',
  status: 'Open',
  subject: 'Any',
  attribute: 'Any',
};

/** Course alpha (subject) options derived from the merged catalog. */
const SUBJECT_OPTIONS = [
  ...new Set(allCourses.map((c) => c.code.split(' ')[0] ?? c.code)),
].sort((a, b) => a.localeCompare(b));

/** Attribute codes present in the catalog, sorted by display label. */
const ATTRIBUTE_OPTIONS = [
  ...new Set(allCourses.flatMap((c) => c.attrCodes ?? [])),
].sort((a, b) =>
  (ATTRIBUTE_LABELS[a] ?? a).localeCompare(ATTRIBUTE_LABELS[b] ?? b)
);

type SortKey = 'code' | 'title' | 'status' | 'faculty' | 'meets' | 'participation';

const sortValue = (c: IcsCourse, key: SortKey): string => {
  switch (key) {
    case 'code':
      return c.code;
    case 'title':
      return c.title;
    case 'status':
      return courseStatus(c.code);
    case 'faculty':
      return c.faculty ?? '';
    case 'meets':
      return c.schedule ?? '';
    case 'participation':
      return courseParticipation(c);
  }
};

const SortableTh = ({
  label,
  sortKey,
  activeKey,
  dir,
  onSort,
  className,
}: {
  label: string;
  sortKey: SortKey;
  activeKey: SortKey;
  dir: 1 | -1;
  onSort: (k: SortKey) => void;
  className?: string;
}) => (
  <th
    className={className}
    onClick={() => onSort(sortKey)}
    role="button"
    aria-label={
      activeKey === sortKey
        ? `${label}, sorted ${dir === 1 ? 'ascending' : 'descending'}`
        : `Sort by ${label}`
    }
  >
    <span className={styles['sortable-th']}>
      {label}
      {activeKey === sortKey && <span aria-hidden="true"> {dir === 1 ? '▲' : '▼'}</span>}
    </span>
  </th>
);

/** The ICS course browser page, styled after the Harvard DCE course catalog. */
const CourseBrowser = ({ initialQuery = '' }: { initialQuery?: string }) => {
  // Filters apply live; the search query is deferred so typing stays smooth.
  const [filters, setFilters] = useState<Filters>({ ...DEFAULT_FILTERS, query: initialQuery });
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<SortKey>('code');
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [pathwayOpen, setPathwayOpen] = useState(true);
  const [view, setView] = useState<'table' | 'block'>('table');
  const [searchField, setSearchField] = useState('all');
  const deferredQuery = useDeferredValue(filters.query);

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const toggleSort = (k: SortKey) => {
    if (k === sortKey) {
      setSortDir((d) => (d === 1 ? -1 : 1));
    } else {
      setSortKey(k);
      setSortDir(1);
    }
    setPage(1);
  };

  // "/" focuses the search box from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (
        e.key === '/' &&
        t.tagName !== 'INPUT' &&
        t.tagName !== 'SELECT' &&
        t.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        document.getElementById('course-search')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activePathway = useMemo(
    () => DEGREE_PATHWAYS.find((p) => p.key === filters.pathway),
    [filters.pathway]
  );

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    // Pathway courses are matched by full code (subject + number) so related
    // non-ICS requirements like MATH 215 aren't confused with ICS numbers.
    // Suffix-less requirements ('ICS 691') match suffixed sections ('ICS 691B').
    // Unlisted ICS 400-level courses still show as open electives.
    const pathwayCodes = activePathway ? new Set(activePathway.courses) : null;
    const pathwayMatches = (code: string) =>
      pathwayCodes !== null &&
      [...pathwayCodes].some((req) => pathwayCodeMatches(req, code));
    return allCourses.filter((c) => {
      // Pathway results are ICS-only: course numbers repeat across subjects
      // (e.g. MATH 111 vs ICS 111), so scope by alpha before matching numbers.
      if (pathwayCodes) {
        const listed = pathwayMatches(c.code);
        const icsElective =
          c.code.startsWith('ICS ') && courseLevel(c.code) === '400-Level';
        if (!listed && !icsElective) return false;
      }
      if (filters.subject !== 'Any' && c.code.split(' ')[0] !== filters.subject)
        return false;
      if (
        filters.attribute !== 'Any' &&
        !(c.attrCodes ?? []).includes(filters.attribute)
      )
        return false;
      if (filters.participation !== 'Any' && courseParticipation(c) !== filters.participation)
        return false;
      if (filters.status !== 'Any' && sectionStatus(c) !== filters.status)
        return false;
      if (!q) return true;
      if (searchField === 'all') {
        return (
          c.code.toLowerCase().includes(q)
          || SEARCH_FIELDS.some(([key]) => key !== 'all' && matchField(c, key, q))
        );
      }
      return matchField(c, searchField, q);
    });
  }, [filters, activePathway, deferredQuery, searchField]);

  const sorted = useMemo(
    () =>
      [...filtered].sort(
        (a, b) => sortValue(a, sortKey).localeCompare(sortValue(b, sortKey)) * sortDir
      ),
    [filtered, sortKey, sortDir]
  );

  // Bootstrap's md breakpoint (< 768px = mobile) keeps the 10-per-page list;
  // block view gets 12 per page on wider screens.
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767.98px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Mobile only renders the tile view — the table doesn't fit — so the view
  // toggle is hidden and block view is forced while isMobile is true.
  const effectiveView = isMobile ? 'block' : view;
  const pageSize = effectiveView === 'block' && !isMobile ? BLOCK_PAGE_SIZE : PAGE_SIZE;
  const pageCount = Math.ceil(sorted.length / pageSize);
  // Switching views or resizing can leave the stored page past the end.
  const currentPage = Math.min(page, Math.max(pageCount, 1));

  // Windowed page numbers: current page ±2, always including page 1 and the
  // last page, with 'ellipsis' markers for skipped ranges. The window slides
  // as the user navigates.
  const pageItems = useMemo<(number | 'ellipsis')[]>(() => {
    if (pageCount <= 7) {
      return Array.from({ length: pageCount }, (_, i) => i + 1);
    }
    const nums = new Set<number>([1, pageCount]);
    for (let n = currentPage - 2; n <= currentPage + 2; n++) {
      if (n >= 1 && n <= pageCount) nums.add(n);
    }
    const items: (number | 'ellipsis')[] = [];
    let prev = 0;
    for (const n of [...nums].sort((a, b) => a - b)) {
      if (n - prev > 1) items.push('ellipsis');
      items.push(n);
      prev = n;
    }
    return items;
  }, [pageCount, currentPage]);
  const paged = useMemo(
    () => sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [sorted, currentPage, pageSize]
  );

  const activeChips: { label: string; clear: () => void }[] = [];
  if (filters.query)
    activeChips.push({
      label: `Search: ${filters.query}`,
      clear: () => setFilter('query', ''),
    });
  if (filters.participation !== 'Any')
    activeChips.push({
      label: filters.participation,
      clear: () => setFilter('participation', 'Any'),
    });
  if (filters.pathway !== 'Any')
    activeChips.push({
      label: activePathway?.label ?? filters.pathway,
      clear: () => setFilter('pathway', 'Any'),
    });
  if (filters.status !== 'Any')
    activeChips.push({
      label: `Status: ${filters.status}`,
      clear: () => setFilter('status', 'Any'),
    });
  if (filters.subject !== 'Any')
    activeChips.push({
      label: `Subject: ${filters.subject}`,
      clear: () => setFilter('subject', 'Any'),
    });
  if (filters.attribute !== 'Any')
    activeChips.push({
      label: ATTRIBUTE_LABELS[filters.attribute] ?? filters.attribute,
      clear: () => setFilter('attribute', 'Any'),
    });

  const thProps = { activeKey: sortKey, dir: sortDir, onSort: toggleSort };

  return (
    <main>
      <Container className="py-4">
        <Breadcrumb className="justify-content-center">
          <Breadcrumb.Item href="/">Home</Breadcrumb.Item>
          <Breadcrumb.Item active>Search Courses</Breadcrumb.Item>
        </Breadcrumb>
        <h1 className="text-center">Search Courses</h1>

        <div className={`d-flex justify-content-center gap-2 mb-3 ${styles['no-print']}`}>
          <Dropdown className="flex-shrink-0">
            <Dropdown.Toggle
              variant="outline-secondary"
              className="rounded-pill h-100"
              id="search-scope"
              aria-label="Search fields"
            >
              <List />
            </Dropdown.Toggle>
            <Dropdown.Menu>
              <Dropdown.Header>Search in</Dropdown.Header>
              {SEARCH_FIELDS.map(([key, label]) => (
                <Dropdown.Item
                  key={key}
                  active={searchField === key}
                  onClick={() => setSearchField(key)}
                >
                  {label}
                </Dropdown.Item>
              ))}
            </Dropdown.Menu>
          </Dropdown>
          <Form.Select
            value={filters.subject}
            onChange={(e) => setFilter('subject', e.target.value)}
            className="rounded-pill flex-shrink-0 w-auto"
            aria-label="Filter by subject"
          >
            <option value="Any">All Subjects</option>
            {SUBJECT_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Form.Select>
          <Form.Control
            id="course-search"
            type="search"
            placeholder={`Search ${SEARCH_FIELDS.find(([key]) => key === searchField)?.[1] ?? 'courses'}`}
            value={filters.query}
            onChange={(e) => setFilter('query', e.target.value)}
            className="rounded-pill w-100"
            aria-label="Search courses"
          />
        </div>

        <div className={`row g-2 justify-content-center mb-2 ${styles['no-print']}`}>
          <div className="col-12 col-sm-6 col-lg-3">
            <Form.Select
              value={filters.participation}
              onChange={(e) =>
                setFilter('participation', e.target.value as 'Any' | Participation)
              }
              className="rounded-pill w-100"
              aria-label="Filter by participation"
            >
              {PARTICIPATION.map((p) => (
                <option key={p} value={p}>
                  {p === 'Any' ? 'Any Participation' : p}
                </option>
              ))}
            </Form.Select>
          </div>

          <div className="col-12 col-sm-6 col-lg-3">
            <Form.Select
              value={filters.pathway}
              onChange={(e) => setFilter('pathway', e.target.value)}
              className="rounded-pill w-100"
              aria-label="Filter by degree pathway"
            >
              <option value="Any">Any Pathway</option>
              {DEGREE_PATHWAYS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </Form.Select>
          </div>

          <div className="col-12 col-sm-6 col-lg-3">
            <Form.Select
              value={filters.status}
              onChange={(e) =>
                setFilter('status', e.target.value as 'Any' | SectionStatus)
              }
              className="rounded-pill w-100"
              aria-label="Filter by section status"
            >
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st === 'Any' ? 'Any Status' : st}
                </option>
              ))}
            </Form.Select>
          </div>

          <div className="col-12 col-sm-6 col-lg-3">
            <Form.Select
              value={filters.attribute}
              onChange={(e) => setFilter('attribute', e.target.value)}
              className="rounded-pill w-100"
              aria-label="Filter by course attribute"
            >
              <option value="Any">Any Attribute</option>
              {ATTRIBUTE_OPTIONS.map((code) => (
                <option key={code} value={code}>
                  {ATTRIBUTE_LABELS[code] ?? code}
                </option>
              ))}
            </Form.Select>
          </div>
        </div>

        {activeChips.length > 0 && (
          <div className={`d-flex justify-content-center gap-1 mb-2 flex-wrap ${styles['no-print']}`}>
            {activeChips.map((chip) => (
              <Badge
                key={chip.label}
                bg="secondary"
                role="button"
                tabIndex={0}
                onClick={chip.clear}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    chip.clear();
                  }
                }}
                style={{ cursor: 'pointer' }}
                title="Click to remove this filter"
              >
                {chip.label} ×
              </Badge>
            ))}
          </div>
        )}

        {activePathway && (
          <Card className={`mb-3 ${styles['pathway-card']} position-relative`}>
            <Card.Body className="text-center py-2">
              <Card.Title as="h2" className="h5 mb-0">
                {activePathway.label}
              </Card.Title>
              <Button
                size="sm"
                variant="link"
                className="p-0 text-secondary position-absolute bottom-0 end-0 m-2"
                onClick={() => setPathwayOpen((o) => !o)}
                aria-expanded={pathwayOpen}
                aria-label={`${pathwayOpen ? 'Hide' : 'Show'} ${activePathway.label} details`}
              >
                {pathwayOpen ? '▾' : '▸'}
              </Button>
              <Collapse in={pathwayOpen}>
                <div>
                  <Card.Text className="text-muted small">
                    {activePathway.description ?? activePathway.note}
                  </Card.Text>
                  {activePathway.requirements && (
                    <div className="row g-3 text-start mt-2">
                      {activePathway.requirements.map((req) => (
                        <div className="col-12 col-md-6 col-xl" key={req.title}>
                          <h3 className="h6 text-uppercase text-muted mb-2">
                            {req.title}
                          </h3>
                          {req.courses && (
                            <ul className="list-unstyled mb-1">
                              {req.courses.map((code) => {
                                const title = pathwayCourseTitle(code);
                                return (
                                  <li key={code} className="small">
                                    <span className="fw-semibold">{code}</span>
                                    {title && (
                                      <span className="text-muted">
                                        {' '}
                                        — {title}
                                      </span>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                          {req.hint && (
                            <div className="small text-muted fst-italic">
                              {req.hint}
                            </div>
                          )}
                          {req.text && <div className="small">{req.text}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                  {activePathway.note && (
                    <div className="text-muted small mt-3">
                      {activePathway.note}
                    </div>
                  )}
                </div>
              </Collapse>
            </Card.Body>
          </Card>
        )}

        {paged.length === 0 && (
          <p>No courses match your current filters.</p>
        )}

        <div className={`d-flex justify-content-between align-items-center mb-3 ${styles['no-print']}`}>
          {!isMobile && (
          <div className={styles['view-toggle']} role="group" aria-label="View mode">
            <Button
              variant="link"
              className={effectiveView === 'table' ? 'active' : ''}
              onClick={() => setView('table')}
              aria-pressed={effectiveView === 'table'}
              aria-label="Table view"
              title="Table view"
            >
              <List />
            </Button>
            <Button
              variant="link"
              className={effectiveView === 'block' ? 'active' : ''}
              onClick={() => setView('block')}
              aria-pressed={effectiveView === 'block'}
              aria-label="Block view"
              title="Block view"
            >
              <GridFill />
            </Button>
          </div>
          )}
          {pageCount > 1 && (
            <Pagination className={`${styles['pagination-compact']} mb-0`}>
              <Pagination.Prev
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => p - 1)}
              />
              {pageItems.map((item, idx) =>
                item === 'ellipsis' ? (
                  <Pagination.Ellipsis key={`ellipsis-${idx}`} />
                ) : (
                  <Pagination.Item
                    key={item}
                    active={currentPage === item}
                    onClick={() => setPage(item)}
                  >
                    {item}
                  </Pagination.Item>
                )
              )}
              <Pagination.Next
                disabled={currentPage >= pageCount}
                onClick={() => setPage((p) => p + 1)}
              />
            </Pagination>
          )}
        </div>

        {effectiveView === 'table' && (
          <>
            <Table
              striped
              hover
              className={`${styles['course-table']} align-middle d-none d-md-table`}
            >
              <thead>
                <tr>
                  <th style={{ width: '2.5rem' }}>
                    <span className="visually-hidden">Details</span>
                  </th>
                  <SortableTh label="Course #" sortKey="code" {...thProps} />
                  <SortableTh label="Title" sortKey="title" {...thProps} />
                  <SortableTh label="Status" sortKey="status" {...thProps} className="text-center" />
                  <SortableTh label="Faculty" sortKey="faculty" {...thProps} />
                  <th>Location</th>
                  <th>Prerequisites</th>
                  <SortableTh label="Meets" sortKey="meets" {...thProps} className={styles['meets-col']} />
                  <SortableTh label="Participation" sortKey="participation" {...thProps} />
                </tr>
              </thead>
              <tbody>
                {paged.map((c) => (
                  <CourseRow key={c.crn ?? c.code} course={c} />
                ))}
              </tbody>
            </Table>

            <div className={`${styles['course-cards']} d-md-none`}>
              {paged.map((c) => (
                <CourseCard key={c.crn ?? c.code} course={c} />
              ))}
            </div>
          </>
        )}

        {effectiveView === 'block' && (
          <div
            className={`${styles['course-cards']} ${styles['course-grid']} row row-cols-1 row-cols-md-3 row-cols-xl-4 g-2`}
          >
            {paged.map((c) => (
              <div className="col" key={c.crn ?? c.code}>
                <CourseCard course={c} />
              </div>
            ))}
          </div>
        )}
        <p className="text-muted small mt-3 mb-0">
          Showing {sorted.length} section{sorted.length === 1 ? '' : 's'} across{' '}
          {new Set(sorted.map((c) => c.code)).size} course
          {new Set(sorted.map((c) => c.code)).size === 1 ? '' : 's'} (of{' '}
          {allCourses.length} listings)
        </p>
        <p className="text-muted small">
          {termLabel(CATALOG_TERM)} (Banner term {CATALOG_TERM})
          {CATALOG_SYNCED_AT &&
            ` · Complete snapshot as of ${new Date(CATALOG_SYNCED_AT).toLocaleString()} · refreshed weekly`}
        </p>
      </Container>
    </main>
  );
};

/** Reads ?q= and remounts the browser when it changes, so deep links like
 *  /courses?q=ICS%20314 (and clicking View on another chat card while
 *  already on this page) load the term into the search box. */
const CourseBrowserGate = () => {
  const q = useSearchParams().get('q') ?? '';
  return <CourseBrowser key={q} initialQuery={q} />;
};

const CoursesPage = () => (
  // useSearchParams() needs a Suspense boundary for prerendering, or
  // `next build` fails.
  <Suspense fallback={null}>
    <CourseBrowserGate />
  </Suspense>
);

export default CoursesPage;
