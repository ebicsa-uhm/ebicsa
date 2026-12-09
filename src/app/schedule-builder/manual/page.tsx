import { allCourses } from '@/data/courseCatalog';
import { courseParticipation, courseStatus, sectionStatus } from '@/data/icsCourses';
import { parseMeetings } from '@/lib/parse-meetings';
import { ICS_COURSE_TERM } from '@/lib/schedule-builder';
import ManualBuilder from './manual-builder';
import type { ManualCourse } from './manual-builder';

export default function ManualBuilderPage() {
  const courses = new Map<string, ManualCourse>();
  for (const row of allCourses) {
    if (!row.crn || row.closed) continue;

    const course = courses.get(row.code) ?? {
      code: row.code,
      title: row.title,
      status: courseStatus(row.code),
      sections: [],
    };
    course.sections.push({
      crn: row.crn,
      number: row.section ?? row.crn,
      credits: row.credits,
      format: courseParticipation(row),
      status: sectionStatus(row),
      meetings: parseMeetings(row.schedule),
      attributes: row.attrCodes ?? [],
    });
    courses.set(row.code, course);
  }

  const sortedCourses = [...courses.values()].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  return <ManualBuilder term={ICS_COURSE_TERM} courses={sortedCourses} />;
}
