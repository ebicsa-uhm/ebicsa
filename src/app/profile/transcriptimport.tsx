'use client';

// Issue 38: "Import transcript PDF" on the Profile page. Upload -> preview table (imported / skipped + reason) -> Save.
import { useState } from 'react';
import { useRouter } from 'next/navigation';                         // lets us ask Next.js to reload this page's server data
import { Button, Form, Table } from 'react-bootstrap';
import { saveMyTranscriptCourses } from '@/lib/db/completed-courses'; // server action: re-checks the rows, then saves them
import { formatTerm } from '@/lib/transcript';                         // "fall-2025" -> "Fall 2025"
import type { TranscriptPreview, TranscriptRow } from '@/lib/transcript';
import styles from './transcriptimport.module.css';

const MAX_PDF_BYTES = 4 * 1024 * 1024; // same 4 MB limit as the route; checking here too gives instant feedback

type Props = {
  onSaved?: (rows: TranscriptRow[]) => void; // tells the checklist which courses were saved, so it updates without a page reload
};

const TranscriptImport = ({ onSaved }: Props) => {
  const router = useRouter();                                           // used after Save to reload the page's data
  const [file, setFile] = useState<File | null>(null);                     // the PDF the student picked (stays in the browser until Read)
  const [preview, setPreview] = useState<TranscriptPreview | null>(null);  // the route's answer, shown as a table
  const [busy, setBusy] = useState<'reading' | 'saving' | null>(null);     // which button is working right now (null = neither)
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [inputKey, setInputKey] = useState(0); // changing a component's key makes React rebuild it, which clears the file input

  // forget the file and the preview (after Save or Cancel)
  const reset = () => {
    setFile(null);
    setPreview(null);
    setInputKey((key) => key + 1);
  };

  // sends the PDF to /api/transcript and shows the preview
  const handleRead = async () => {
    if (!file) return;
    setError('');
    setMessage('');
    if (file.type !== 'application/pdf') { setError('Please choose a PDF file.'); return; }
    if (file.size > MAX_PDF_BYTES) { setError('The PDF must be under 4 MB.'); return; }

    setBusy('reading');
    try {
      const form = new FormData();   // FormData = the browser's way to send a file in a request
      form.append('file', file);     // the route reads it with form.get('file')
      const response = await fetch('/api/transcript', { method: 'POST', body: form });
      const data = await response.json().catch(() => null); // null if the answer isn't JSON (e.g. the host rejected a big file)
      if (!response.ok) {
        setError(data?.error ?? "Sorry, we couldn't read that transcript. Please try again.");
        return;
      }
      setPreview(data as TranscriptPreview); // the route only answers 200 with a TranscriptPreview
    } catch {
      setError("Sorry, we couldn't reach the server. Please try again.");
    } finally {
      setBusy(null);                 // finally runs whether it worked or not
    }
  };

  // saves the imported rows (the server checks them again) and tells the checklist
  const handleSave = async () => {
    if (!preview) return;
    setError('');
    setBusy('saving');
    try {
      const saved = await saveMyTranscriptCourses(preview.imported);
      onSaved?.(saved);   // ?.( ) = call it only if a parent passed one
      router.refresh();   // re-runs the Profile page on the server, so the checklist below loads the newly saved courses
      setMessage(`Saved ${saved.length} course${saved.length === 1 ? '' : 's'} from your transcript.`);
      reset();
    } catch {
      setError("Couldn't save your courses. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const count = preview?.imported.length ?? 0; // how many rows Save would save

  return (
    <div className={styles.box}>
      <h3 className={styles.title}>Import transcript PDF</h3>
      {/* review #3: say plainly where the file goes */}
      <p className={styles.note}>
        Download your unofficial transcript from STAR and upload it here. The PDF is sent to Google Gemini to be read.
        We don&apos;t store the file.
      </p>
      <div className={styles.row}>
        <Form.Control
          key={inputKey}
          type="file"
          accept="application/pdf"
          aria-label="Transcript PDF"
          onChange={(e) => {
            const input = e.target as HTMLInputElement;      // file inputs keep the chosen files in .files
            setFile(input.files?.[0] ?? null);               // only one file; null if they cancelled the picker
            setPreview(null);                                // a new file means the old preview is out of date
          }}
        />
        <Button className="signin-submit" disabled={!file || busy !== null} onClick={handleRead}>
          {busy === 'reading' ? 'Reading...' : 'Read transcript'}
        </Button>
      </div>

      {error && <div className={styles.error}>{error}</div>}
      {message && <div className={styles.saved}>{message}</div>}

      {preview && (
        <>
          <Table size="sm" className={styles.table}>
            <thead>
              <tr><th>Course</th><th>Grade</th><th>Term</th><th>Result</th></tr>
            </thead>
            <tbody>
              {preview.imported.map((row) => (
                <tr key={`imported-${row.courseCode}`}>
                  <td>{row.courseCode}</td>
                  <td>{row.grade}</td>
                  <td>{formatTerm(row.term)}</td>
                  <td className={styles.imported}>Will be saved</td>
                </tr>
              ))}
              {preview.skipped.map((row, i) => (
                // a skipped course can appear twice (e.g. a W and an older attempt), so the position makes the key unique
                <tr key={`skipped-${row.courseCode}-${i}`}>
                  <td>{row.courseCode}</td>
                  <td>{row.grade || '—'}</td>
                  <td>{formatTerm(row.term)}</td>
                  <td className={styles.note}>Skipped: {row.reason}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          {/* review #4a: the PDF is read as an image, so a "B-" can come back as "B"; the student is the final check */}
          <p className={styles.note}>Check each grade against your transcript before saving.</p>
          {/* review #7: AP and other summarized credit has no course rows, so nothing can import it */}
          <p className={styles.note}>
            AP exam credit and other summarized credit aren&apos;t listed course by course, so add those by hand in the checklist.
          </p>
          <div className={styles.row}>
            <Button className="signin-submit" disabled={busy !== null || count === 0} onClick={handleSave}>
              {busy === 'saving' ? 'Saving...' : `Save ${count} course${count === 1 ? '' : 's'}`}
            </Button>
            <Button variant="outline-secondary" disabled={busy !== null} onClick={reset}>Cancel</Button>
          </div>
        </>
      )}
    </div>
  );
};

export default TranscriptImport;
