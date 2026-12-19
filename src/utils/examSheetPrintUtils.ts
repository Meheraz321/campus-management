import { ExamAssessmentRecord, ResultRecord } from '../types';
import { escapeHtml, printHtmlViaIframe, downloadHtmlFile } from './reportPrintUtils';

export const BTEB_GRADING_SCALE = [
  { range: '80 - 100', grade: 'A+', point: '4.00', remark: 'Outstanding' },
  { range: '75 - 79', grade: 'A', point: '3.75', remark: 'Excellent' },
  { range: '70 - 74', grade: 'A-', point: '3.50', remark: 'Very Good' },
  { range: '65 - 69', grade: 'B+', point: '3.25', remark: 'Good' },
  { range: '60 - 64', grade: 'B', point: '3.00', remark: 'Satisfactory' },
  { range: '55 - 59', grade: 'B-', point: '2.75', remark: 'Above Average' },
  { range: '50 - 54', grade: 'C+', point: '2.50', remark: 'Average' },
  { range: '45 - 49', grade: 'C', point: '2.25', remark: 'Below Average' },
  { range: '40 - 44', grade: 'D', point: '2.00', remark: 'Pass' },
  { range: '00 - 39', grade: 'F', point: '0.00', remark: 'Referred / Fail' },
];

export function exportCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildUniqueGradeSheetHtml(opts: {
  instituteName: string;
  studentName: string;
  rollNumber: string;
  registrationNumber?: string;
  department: string;
  semester: string;
  session?: string;
  gpa: number;
  meritRank?: number | null;
  cohortSize?: number;
  publishedDate?: string;
  subjects: ResultRecord['subjectResults'];
  assessments?: ExamAssessmentRecord[];
}): string {
  const failedCount = (opts.subjects || []).filter(s => s.grade === 'F' || Number(s.gradePoint) <= 0).length;
  const totalMarks = (opts.subjects || []).reduce((sum, s) => sum + (Number(s.marksObtained) || 0), 0);
  const totalCredits = (opts.subjects || []).reduce((sum, s) => sum + (Number(s.credits) || 0), 0);
  const statusText = failedCount === 0 && opts.subjects.length > 0 ? 'PASSED' : failedCount > 0 ? `REFERRED (${failedCount})` : 'PENDING';
  const verifyCode = `SGPI-${(opts.rollNumber || '000000').slice(-6)}-${(opts.semester || 'S1').replace(/\D/g, '') || '1'}-${Number(opts.gpa || 0).toFixed(2).replace('.', '')}`;

  const subjectRows = (opts.subjects || [])
    .map((s, idx) => {
      const asm = (opts.assessments || []).find(
        a => a.examType === 'SUBJECT_FINAL' && a.subjectCode.toUpperCase() === String(s.subjectCode || '').toUpperCase()
      );
      const isFail = s.grade === 'F' || Number(s.gradePoint) <= 0;
      return `
        <tr>
          <td style="text-align:center">${idx + 1}</td>
          <td style="font-family:monospace;font-weight:700">${escapeHtml(s.subjectCode)}</td>
          <td>${escapeHtml(s.subjectName)}</td>
          <td style="text-align:center">${escapeHtml(s.credits)}</td>
          <td style="text-align:center">${asm?.midtermMarks ?? '—'}</td>
          <td style="text-align:center">${asm?.ctMarks ?? '—'}</td>
          <td style="text-align:center">${asm?.quizMarks ?? '—'}</td>
          <td style="text-align:center;font-weight:700">${Number(s.marksObtained || 0).toFixed(0)}</td>
          <td style="text-align:center;font-weight:800;color:${isFail ? '#be123c' : '#065f46'}">${escapeHtml(s.grade)}</td>
          <td style="text-align:center;font-weight:700">${Number(s.gradePoint || 0).toFixed(2)}</td>
        </tr>`;
    })
    .join('');

  const scaleRows = BTEB_GRADING_SCALE.map(
    g => `<tr><td>${g.range}</td><td><strong>${g.grade}</strong></td><td>${g.point}</td></tr>`
  ).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Grade Sheet - ${escapeHtml(opts.rollNumber)}</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; background: #fff; }
  .sheet { border: 2px solid #0f766e; border-radius: 14px; padding: 20px 24px; position: relative; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px double #0f766e; padding-bottom: 14px; margin-bottom: 14px; }
  .brand h1 { margin: 0; font-size: 19px; color: #0f172a; letter-spacing: 0.2px; }
  .brand p { margin: 3px 0 0; font-size: 11px; color: #475569; font-weight: 600; }
  .badge { background: linear-gradient(135deg, #0f766e, #1e3a8a); color: #fff; padding: 8px 14px; border-radius: 10px; text-align: center; }
  .badge .t1 { font-size: 10px; text-transform: uppercase; opacity: 0.85; letter-spacing: 1px; }
  .badge .t2 { font-size: 18px; font-weight: 800; }
  .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px 14px; background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 10px; padding: 12px 14px; font-size: 12px; margin-bottom: 14px; }
  .meta div span { display: block; color: #0f766e; font-size: 10px; font-weight: 700; text-transform: uppercase; }
  table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
  th { background: #0f172a; color: #fff; padding: 7px 6px; border: 1px solid #0f172a; font-size: 10.5px; }
  td { padding: 7px 6px; border: 1px solid #cbd5e1; }
  tr:nth-child(even) td { background: #f8fafc; }
  .summary { display: grid; grid-template-columns: 1.4fr 1fr; gap: 14px; margin-top: 14px; align-items: start; }
  .stat-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .stat { border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px; background: #f8fafc; }
  .stat .lbl { font-size: 10px; color: #64748b; text-transform: uppercase; font-weight: 700; }
  .stat .val { font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 2px; }
  .scale th { background: #1e293b; font-size: 9.5px; padding: 4px; }
  .scale td { font-size: 9.5px; padding: 3px 5px; text-align: center; }
  .sigs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 38px; text-align: center; font-size: 11px; }
  .sigs .line { border-top: 1px dashed #334155; padding-top: 6px; font-weight: 700; color: #1e293b; }
  .footer { margin-top: 16px; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 8px; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="brand">
        <h1>${escapeHtml(opts.instituteName)}</h1>
        <p>Bangladesh Technical Education Board (BTEB) • Probidhan-2022</p>
        <p style="color:#0f766e;margin-top:4px;font-size:12px;">ACADEMIC GRADE SHEET &amp; ASSESSMENT TRANSCRIPT</p>
      </div>
      <div class="badge">
        <div class="t1">Semester GPA</div>
        <div class="t2">${Number(opts.gpa || 0).toFixed(2)}</div>
      </div>
    </div>

    <div class="meta">
      <div><span>Student Name</span><strong>${escapeHtml(opts.studentName)}</strong></div>
      <div><span>Board Roll No</span><strong style="font-family:monospace">${escapeHtml(opts.rollNumber)}</strong></div>
      <div><span>Registration No</span><strong style="font-family:monospace">${escapeHtml(opts.registrationNumber || 'N/A')}</strong></div>
      <div><span>Technology / Dept</span><strong>${escapeHtml(opts.department)}</strong></div>
      <div><span>Semester</span><strong>${escapeHtml(opts.semester)}</strong></div>
      <div><span>Session</span><strong>${escapeHtml(opts.session || '2023-2024')}</strong></div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:32px">#</th>
          <th style="width:68px">Code</th>
          <th style="text-align:left">Subject Name</th>
          <th style="width:40px">Cr.</th>
          <th style="width:44px">Mid</th>
          <th style="width:38px">CT</th>
          <th style="width:40px">Quiz</th>
          <th style="width:52px">Total</th>
          <th style="width:46px">Grade</th>
          <th style="width:46px">GP</th>
        </tr>
      </thead>
      <tbody>
        ${subjectRows || '<tr><td colspan="10" style="text-align:center;padding:16px">No subject marks recorded yet.</td></tr>'}
      </tbody>
    </table>

    <div class="summary">
      <div class="stat-grid">
        <div class="stat">
          <div class="lbl">Result Status</div>
          <div class="val" style="color:${failedCount === 0 ? '#065f46' : '#be123c'}">${statusText}</div>
        </div>
        <div class="stat">
          <div class="lbl">Merit Position</div>
          <div class="val">${opts.meritRank ? `#${opts.meritRank}${opts.cohortSize ? ` / ${opts.cohortSize}` : ''}` : '—'}</div>
        </div>
        <div class="stat">
          <div class="lbl">Total Marks</div>
          <div class="val">${totalMarks.toFixed(0)}</div>
        </div>
        <div class="stat">
          <div class="lbl">Total Credits</div>
          <div class="val">${totalCredits.toFixed(1)}</div>
        </div>
      </div>
      <table class="scale">
        <thead><tr><th>Marks (%)</th><th>Grade</th><th>Point</th></tr></thead>
        <tbody>${scaleRows}</tbody>
      </table>
    </div>

    <div class="sigs">
      <div><div class="line">Prepared By (Tabulator)</div></div>
      <div><div class="line">Head of Department (HOD)</div></div>
      <div><div class="line">Principal / Controller</div></div>
    </div>

    <div class="footer">
      <span>Verification ID: <strong>${escapeHtml(verifyCode)}</strong></span>
      <span>Published: ${escapeHtml(opts.publishedDate || new Date().toISOString().split('T')[0])}</span>
    </div>
  </div>
</body>
</html>`;
}

export function printTabulationSheet(opts: {
  instituteName: string;
  department: string;
  semester: string;
  subjectCols: Array<{ code: string; name: string }>;
  rows: Array<{
    rank: number;
    roll: string;
    name: string;
    marksByCode: Record<string, { marks: number; grade: string; gp: number } | undefined>;
    totalMarks: number;
    gpa: number;
    status: string;
  }>;
}) {
  const thCols = opts.subjectCols
    .map(c => `<th>${escapeHtml(c.code)}<br/><span style="font-weight:400;font-size:8.5px">${escapeHtml(c.name.slice(0, 18))}</span></th>`)
    .join('');

  const bodyRows = opts.rows
    .map(r => {
      const cells = opts.subjectCols
        .map(c => {
          const d = r.marksByCode[c.code];
          if (!d) return `<td style="text-align:center;color:#94a3b8">—</td>`;
          return `<td style="text-align:center;font-weight:600;color:${d.grade === 'F' ? '#be123c' : '#0f172a'}">${d.marks.toFixed(0)}<br/><span style="font-size:8.5px">${d.grade} (${d.gp.toFixed(2)})</span></td>`;
        })
        .join('');
      return `<tr>
        <td style="text-align:center;font-weight:700">${r.rank}</td>
        <td style="font-family:monospace;font-weight:700">${escapeHtml(r.roll)}</td>
        <td style="white-space:nowrap">${escapeHtml(r.name)}</td>
        ${cells}
        <td style="text-align:center;font-weight:700">${r.totalMarks.toFixed(0)}</td>
        <td style="text-align:center;font-weight:800;color:#0f766e">${r.gpa.toFixed(2)}</td>
        <td style="text-align:center;font-weight:700;color:${r.status === 'PASSED' ? '#065f46' : '#be123c'}">${escapeHtml(r.status)}</td>
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Tabulation Sheet - ${escapeHtml(opts.semester)}</title>
<style>
  @page { size: A4 landscape; margin: 8mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; }
  h1 { margin: 0; font-size: 16px; }
  p { margin: 2px 0 10px; font-size: 11px; color: #475569; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; }
  th { background: #0f172a; color: #fff; padding: 6px 4px; border: 1px solid #0f172a; }
  td { padding: 5px 4px; border: 1px solid #cbd5e1; }
  tr:nth-child(even) td { background: #f8fafc; }
  .sigs { display: flex; justify-content: space-between; margin-top: 32px; font-size: 11px; }
  .sigs span { border-top: 1px dashed #334155; padding-top: 5px; width: 200px; text-align: center; font-weight: 700; }
</style>
</head>
<body>
  <div style="text-align:center;margin-bottom:10px;border-bottom:2px solid #0f766e;padding-bottom:6px">
    <h1>${escapeHtml(opts.instituteName)} — Official Tabulation Sheet</h1>
    <p>BTEB Probidhan-2022 • Department: <strong>${escapeHtml(opts.department)}</strong> • Semester: <strong>${escapeHtml(opts.semester)}</strong> • Generated: ${new Date().toLocaleDateString()}</p>
  </div>
  <table>
    <thead>
      <tr>
        <th>Merit</th><th>Roll</th><th style="text-align:left">Student Name</th>${thCols}<th>Total</th><th>SGPA</th><th>Status</th>
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  </table>
  <div class="sigs">
    <span>Tabulator</span><span>Head of Department</span><span>Principal / Controller</span>
  </div>
</body>
</html>`;

  printHtmlViaIframe(html);
}

export function printMeritList(opts: {
  instituteName: string;
  department: string;
  semester: string;
  title: string;
  rows: Array<{ rank: number; roll: string; name: string; dept: string; totalMarks: number; gpa: number; status: string }>;
}) {
  const bodyRows = opts.rows
    .map(
      r => `<tr>
        <td style="text-align:center;font-weight:800">#${r.rank}</td>
        <td style="font-family:monospace;font-weight:700">${escapeHtml(r.roll)}</td>
        <td>${escapeHtml(r.name)}</td>
        <td>${escapeHtml(r.dept)}</td>
        <td style="text-align:center;font-weight:700">${r.totalMarks.toFixed(0)}</td>
        <td style="text-align:center;font-weight:800;color:#0f766e">${r.gpa.toFixed(2)}</td>
        <td style="text-align:center;font-weight:700;color:${r.status === 'PASSED' ? '#065f46' : '#be123c'}">${escapeHtml(r.status)}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Merit List - ${escapeHtml(opts.semester)}</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; }
  .head { text-align: center; border-bottom: 3px double #0f766e; padding-bottom: 10px; margin-bottom: 14px; }
  .head h1 { margin: 0; font-size: 18px; }
  .head p { margin: 4px 0 0; font-size: 11px; color: #475569; }
  table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
  th { background: #0f766e; color: #fff; padding: 8px 6px; border: 1px solid #0f766e; }
  td { padding: 7px 6px; border: 1px solid #cbd5e1; }
  tr:nth-child(even) td { background: #f0fdfa; }
</style>
</head>
<body>
  <div class="head">
    <h1>${escapeHtml(opts.instituteName)}</h1>
    <p><strong>${escapeHtml(opts.title)}</strong> — ${escapeHtml(opts.department)} • ${escapeHtml(opts.semester)}</p>
  </div>
  <table>
    <thead>
      <tr><th>Rank</th><th>Roll No</th><th style="text-align:left">Student Name</th><th style="text-align:left">Department</th><th>Total</th><th>GPA</th><th>Status</th></tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  </table>
</body>
</html>`;

  printHtmlViaIframe(html);
}

export { printHtmlViaIframe, downloadHtmlFile };
