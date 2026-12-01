// Suggesterd by AI to include as a course viewer within widget; may remove this before M2/M3
import Link from 'next/link'; // Next.js's <a>: navigates inside the app without a full page reload (the chat widget stays open)
import type { Course } from './types';

type CourseCardProps = {
  course: Course; // the whole course object as ONE prop, instead of 5 separate props
};


// format is subject to change, because I want it to look less generic, or if it looks too "AI"-like
// TODO: show ✗ next to the prereq once the chat knows the student's completed courses
const CourseCard = ({ course }: CourseCardProps) => (
  <div className="d-flex justify-content-between align-items-center border rounded-3 bg-white px-3 py-2 mb-2">
    <div>
      <div>
        <span className="fw-bold">{course.code}</span> · {course.title}
        {course.taken && <span className="badge bg-success ms-2">✓ Taken</span>} {/* && = only draw the badge when taken is true; ms-2 = small space on its left */}
      </div>
      <small className="text-muted">
        {course.credits} credits · {course.prereqText ? `Prereq: ${course.prereqText}` : 'No prerequisites'} · {course.status} {/* cond ? a : b, because prereqText can be null */}
      </small>
    </div>
    {/* opens the course browser searched to this course. encodeURIComponent turns 'ICS 314' into 'ICS%20314', because URLs can't contain raw spaces */}
    <Link href={`/courses?q=${encodeURIComponent(course.code)}`} className="btn btn-link btn-sm text-success">
      View
    </Link>
  </div>
);

export default CourseCard;
