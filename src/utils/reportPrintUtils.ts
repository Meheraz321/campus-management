import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ResultRecord } from '../types';
import { SEMESTER_OPTIONS, extractSemesterNumber, normalizeDigits } from './academicUtils';

export interface ReportCardPrintPayload {
  campusName: string;
  campusTagline?: string;
  studentName: string;
  rollNumber: string;
  registrationNumber?: string;
  department: string;
  semester: string;
  session?: string;
  cgpa: number;
  results: ResultRecord[];
}

export interface BtebPrintPayload {
  campusName: string;
  studentName: string;
  rollNumber: string;
  regNo: string;
  technology: string;
  semesters: Array<{
    semesterLabel: string;
    examYear?: string | number;
    instituteName?: string;
    gpa: number;
    status: string;
    historyGpas: Array<{ sem: number; gpa: number }>;
    subjects: Array<{
      code: string;
      name: string;
      grade: string;
      gradePoint: string;
      status: string;
    }>;
  }>;
}

const BN_DEPT_TO_EN: Array<[RegExp, string]> = [
  [/কম্পিউটার/i, 'Computer Science & Technology'],
  [/ইলেকট্রিক্যাল/i, 'Electrical Technology'],
  [/ইলেকট্রনিক্স/i, 'Electronics Technology'],
  [/সিভিল/i, 'Civil Technology'],
  [/মেকানিক্যাল/i, 'Mechanical Technology'],
  [/পাওয়ার/i, 'Power Technology'],
  [/আর্কিটেকচার/i, 'Architecture & Interior Design'],
  [/ফুড/i, 'Food Technology'],
  [/রেফ্রিজারেশন/i, 'Refrigeration & Air Conditioning'],
  [/এনভায়রনমেন্টাল/i, 'Environmental Technology'],
  [/টেলিকমিউনিকেশন/i, 'Telecommunication Technology'],
  [/প্রশাসন/i, 'Administration'],
];

export function toPdfAscii(text: string | number | undefined | null, fallback = 'N/A'): string {
  const raw = normalizeDigits(String(text || '')).trim();
  if (!raw) return fallback;
  // Map common Bengali department/role labels before stripping non-ASCII
  for (const [pattern, label] of BN_DEPT_TO_EN) {
    if (pattern.test(raw)) return label;
  }
  const ascii = raw
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return ascii || fallback;
}

export function escapeHtml(str: string | number | undefined | null): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Safely triggers print inside a hidden offscreen iframe so embedded preview sandboxes
 * do not suffer from blocked window.open() popups or print dark-mode dashboard sidebars.
 */
export function printHtmlViaIframe(fullHtml: string): boolean {
  try {
    if (typeof document === 'undefined') return false;

    const existing = document.getElementById('__academia_hidden_print_frame');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }

    const iframe = document.createElement('iframe');
    iframe.id = '__academia_hidden_print_frame';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.style.border = '0';

    iframe.onload = () => {
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          try {
            window.print();
          } catch {
            // Silently handled by UI download fallback
          }
        }
      }, 220);

      setTimeout(() => {
        try {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        } catch {}
      }, 60_000);
    };

    iframe.srcdoc = fullHtml;
    document.body.appendChild(iframe);
    return true;
  } catch {
    return false;
  }
}

export function downloadHtmlFile(filename: string, fullHtml: string): void {
  const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildReportCardHtml(payload: ReportCardPrintPayload): string {
  const sortedResults = [...(payload.results || [])].sort(
    (a, b) => (extractSemesterNumber(a.semester) ?? 99) - (extractSemesterNumber(b.semester) ?? 99)
  );

  const semSummaryCells = SEMESTER_OPTIONS.map((sem) => {
    const rec = sortedResults.find(
      (r) => extractSemesterNumber(r.semester) === extractSemesterNumber(sem)
    );
    const val = rec ? (Number(rec.gpa) > 0 ? Number(rec.gpa).toFixed(2) : 'Ref') : '—';
    return `<td style="border:1px solid #cbd5e1;padding:8px 6px;text-align:center;">
      <div style="font-size:10px;color:#64748b;font-weight:700;">${escapeHtml(sem.replace(' Semester', ' Sem'))}</div>
      <div style="font-size:14px;font-weight:800;color:${rec && Number(rec.gpa) > 0 ? '#0f172a' : '#94a3b8'};margin-top:2px;">${val}</div>
    </td>`;
  }).join('');

  const semesterBlocks =
    sortedResults.length === 0
      ? `<div style="border:1px dashed #cbd5e1;border-radius:10px;padding:20px;text-align:center;color:#64748b;font-size:13px;margin-top:16px;">
          No semester results have been published for Roll ${escapeHtml(payload.rollNumber)} yet.
        </div>`
      : sortedResults
          .map((res) => {
            const rows = (res.subjectResults || [])
              .map(
                (sr) => `
                <tr>
                  <td style="border-bottom:1px solid #e2e8f0;padding:8px 10px;font-family:monospace;font-weight:700;">${escapeHtml(sr.subjectCode)}</td>
                  <td style="border-bottom:1px solid #e2e8f0;padding:8px 10px;font-weight:600;">${escapeHtml(sr.subjectName)}</td>
                  <td style="border-bottom:1px solid #e2e8f0;padding:8px 10px;text-align:center;font-family:monospace;">${escapeHtml(sr.credits)}</td>
                  <td style="border-bottom:1px solid #e2e8f0;padding:8px 10px;text-align:center;font-family:monospace;">${sr.marksObtained > 0 ? `${sr.marksObtained}/100` : '—'}</td>
                  <td style="border-bottom:1px solid #e2e8f0;padding:8px 10px;text-align:center;font-weight:800;color:${String(sr.grade).startsWith('F') || sr.grade === 'W/H' ? '#e11d48' : '#059669'};">${escapeHtml(sr.grade)}</td>
                  <td style="border-bottom:1px solid #e2e8f0;padding:8px 10px;text-align:center;font-family:monospace;font-weight:700;">${Number(sr.gradePoint || 0).toFixed(2)}</td>
                </tr>`
              )
              .join('');

            return `
              <div style="margin-top:20px;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;page-break-inside:avoid;">
                <div style="background:#f1f5f9;padding:10px 14px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #cbd5e1;">
                  <div>
                    <strong style="font-size:14px;color:#0f172a;">${escapeHtml(res.semester)}</strong>
                    <span style="font-size:11px;color:#64748b;margin-left:10px;">Published: ${escapeHtml(res.publishedDate || '—')}</span>
                  </div>
                  <div style="font-size:13px;font-weight:800;color:${Number(res.gpa) > 0 ? '#047857' : '#be123c'};">
                    ${Number(res.gpa) > 0 ? `Semester GPA: ${Number(res.gpa).toFixed(2)}` : 'Referred / Withheld'}
                  </div>
                </div>
                <table style="width:100%;border-collapse:collapse;font-size:12px;">
                  <thead>
                    <tr style="background:#f8fafc;color:#475569;text-align:left;">
                      <th style="padding:8px 10px;border-bottom:1px solid #cbd5e1;">Code</th>
                      <th style="padding:8px 10px;border-bottom:1px solid #cbd5e1;">Subject Title</th>
                      <th style="padding:8px 10px;border-bottom:1px solid #cbd5e1;text-align:center;">Credits</th>
                      <th style="padding:8px 10px;border-bottom:1px solid #cbd5e1;text-align:center;">Marks</th>
                      <th style="padding:8px 10px;border-bottom:1px solid #cbd5e1;text-align:center;">Grade</th>
                      <th style="padding:8px 10px;border-bottom:1px solid #cbd5e1;text-align:center;">GP</th>
                    </tr>
                  </thead>
                  <tbody>${rows}</tbody>
                </table>
              </div>`;
          })
          .join('');

  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>Academic_Report_Card_${escapeHtml(payload.rollNumber)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Plus Jakarta Sans', 'Hind Siliguri', Arial, sans-serif;
      background: #ffffff;
      color: #0f172a;
      padding: 24px;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      border: 2px solid #1e1b4b;
      border-radius: 12px;
      padding: 28px;
      background: #ffffff;
    }
    @media print {
      body { padding: 0; }
      .sheet { border: 1px solid #1e1b4b; border-radius: 0; padding: 18px; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #4338ca;padding-bottom:14px;margin-bottom:18px;">
      <div>
        <div style="font-size:20px;font-weight:800;color:#1e1b4b;">${escapeHtml(payload.campusName || 'EduCampus Portal')}</div>
        <div style="font-size:12px;color:#475569;margin-top:2px;">${escapeHtml(payload.campusTagline || 'Official Academic Transcript & Semester Grade Sheet')}</div>
      </div>
      <div style="background:#eef2ff;border:1px solid #c7d2fe;color:#3730a3;padding:6px 12px;border-radius:8px;font-size:11px;font-weight:800;">
        OFFICIAL REPORT CARD
      </div>
    </div>

    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:16px;">
      <tr>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;width:22%;">Student Name</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;font-weight:800;width:30%;">${escapeHtml(payload.studentName)}</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;width:20%;">Roll Number</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;font-family:monospace;font-weight:800;">${escapeHtml(payload.rollNumber)}</td>
      </tr>
      <tr>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Department</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;">${escapeHtml(payload.department)}</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Board Reg No</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;font-family:monospace;">${escapeHtml(payload.registrationNumber || '—')}</td>
      </tr>
      <tr>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Academic Session</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;font-weight:700;">${escapeHtml(payload.session || '—')}</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Cumulative CGPA</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;font-weight:800;color:#047857;">${payload.cgpa > 0 ? payload.cgpa.toFixed(2) : '0.00'} / 4.00</td>
      </tr>
    </table>

    <div style="font-size:12px;font-weight:800;color:#334155;margin-bottom:6px;">1st – 8th Semester GPA Summary</div>
    <table style="width:100%;border-collapse:collapse;">
      <tr>${semSummaryCells}</tr>
    </table>

    ${semesterBlocks}

    <div style="margin-top:34px;display:flex;justify-content:space-between;align-items:flex-end;font-size:11px;color:#64748b;border-top:1px dashed #cbd5e1;padding-top:16px;">
      <div>
        <div>Generated: ${new Date().toLocaleDateString()}</div>
        <div>Verified Electronically by Academic Portal</div>
      </div>
      <div style="text-align:center;">
        <div style="width:190px;border-top:1px solid #334155;padding-top:4px;font-weight:700;color:#0f172a;">Controller of Examinations / Head</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function downloadReportCardPDF(payload: ReportCardPrintPayload): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(30, 27, 75);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(toPdfAscii(payload.campusName, 'EduCampus Portal'), 14, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('OFFICIAL ACADEMIC TRANSCRIPT & REPORT CARD', 14, 19);
  doc.text(`Issued: ${new Date().toLocaleDateString()}`, pageWidth - 14, 19, { align: 'right' });

  // Student Info Box
  doc.setTextColor(15, 23, 42);
  autoTable(doc, {
    startY: 34,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2.5 },
    body: [
      [
        { content: 'Student Name', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        toPdfAscii(payload.studentName),
        { content: 'Roll Number', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        toPdfAscii(payload.rollNumber),
      ],
      [
        { content: 'Department', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        toPdfAscii(payload.department),
        { content: 'Board Reg No', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        toPdfAscii(payload.registrationNumber, 'N/A'),
      ],
      [
        { content: 'Academic Session', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        toPdfAscii(payload.session, 'N/A'),
        { content: 'Cumulative CGPA', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        `${payload.cgpa > 0 ? payload.cgpa.toFixed(2) : '0.00'} / 4.00`,
      ],
    ],
  });

  // 1st-8th Semester Strip
  const sortedResults = [...(payload.results || [])].sort(
    (a, b) => (extractSemesterNumber(a.semester) ?? 99) - (extractSemesterNumber(b.semester) ?? 99)
  );
  const stripY = ((doc as any).lastAutoTable?.finalY || 62) + 6;
  autoTable(doc, {
    startY: stripY,
    theme: 'grid',
    headStyles: { fillColor: [67, 56, 202], fontSize: 8, halign: 'center' },
    styles: { fontSize: 8.5, halign: 'center', cellPadding: 2 },
    head: [SEMESTER_OPTIONS.map((s) => s.replace(' Semester', ' Sem'))],
    body: [
      SEMESTER_OPTIONS.map((sem) => {
        const rec = sortedResults.find(
          (r) => extractSemesterNumber(r.semester) === extractSemesterNumber(sem)
        );
        return rec ? (Number(rec.gpa) > 0 ? Number(rec.gpa).toFixed(2) : 'Ref') : '—';
      }),
    ],
  });

  let cursorY = ((doc as any).lastAutoTable?.finalY || stripY + 18) + 8;

  if (sortedResults.length === 0) {
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`No semester results published yet for Roll ${toPdfAscii(payload.rollNumber)}.`, 14, cursorY);
  } else {
    for (const res of sortedResults) {
      if (cursorY > 250) {
        doc.addPage();
        cursorY = 18;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      const gpaTxt = Number(res.gpa) > 0 ? `GPA: ${Number(res.gpa).toFixed(2)}` : 'Referred / Withheld';
      doc.text(`${toPdfAscii(res.semester)}  (${gpaTxt})`, 14, cursorY);

      autoTable(doc, {
        startY: cursorY + 2.5,
        theme: 'striped',
        headStyles: { fillColor: [51, 65, 85], fontSize: 8.5 },
        styles: { fontSize: 8.5, cellPadding: 2 },
        head: [['Code', 'Subject Title', 'Credits', 'Marks', 'Grade', 'GP']],
        body: (res.subjectResults || []).map((sr) => [
          toPdfAscii(sr.subjectCode),
          toPdfAscii(sr.subjectName),
          String(sr.credits ?? 3),
          sr.marksObtained > 0 ? `${sr.marksObtained}/100` : '-',
          toPdfAscii(sr.grade),
          Number(sr.gradePoint || 0).toFixed(2),
        ]),
      });

      cursorY = ((doc as any).lastAutoTable?.finalY || cursorY + 20) + 8;
    }
  }

  const finalY = Math.min(280, Math.max(cursorY + 8, 265));
  doc.setDrawColor(148, 163, 184);
  doc.line(pageWidth - 74, finalY, pageWidth - 14, finalY);
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Controller of Examinations / Head', pageWidth - 44, finalY + 5, { align: 'center' });

  doc.save(`Report_Card_${toPdfAscii(payload.rollNumber, 'Student').replace(/\s+/g, '_')}.pdf`);
}

export function buildBtebTranscriptHtml(payload: BtebPrintPayload): string {
  const blocks = payload.semesters
    .map((sem) => {
      const subRows =
        sem.subjects.length === 0
          ? `<tr><td colspan="5" style="padding:10px;text-align:center;color:#64748b;">No detailed subject rows provided.</td></tr>`
          : sem.subjects
              .map(
                (s) => `
                <tr>
                  <td style="border-bottom:1px solid #e2e8f0;padding:7px 10px;font-family:monospace;font-weight:700;">${escapeHtml(s.code)}</td>
                  <td style="border-bottom:1px solid #e2e8f0;padding:7px 10px;">${escapeHtml(s.name)}</td>
                  <td style="border-bottom:1px solid #e2e8f0;padding:7px 10px;text-align:center;font-weight:800;">${escapeHtml(s.grade)}</td>
                  <td style="border-bottom:1px solid #e2e8f0;padding:7px 10px;text-align:center;font-family:monospace;">${escapeHtml(s.gradePoint)}</td>
                  <td style="border-bottom:1px solid #e2e8f0;padding:7px 10px;text-align:center;">${escapeHtml(s.status)}</td>
                </tr>`
              )
              .join('');

      const histLine =
        sem.historyGpas.length > 0
          ? `<div style="margin-top:8px;font-size:11px;color:#334155;">Previous Semesters: ${sem.historyGpas
              .map((h) => `<strong>${h.sem} Sem:</strong> ${h.gpa.toFixed(2)}`)
              .join(' &nbsp;|&nbsp; ')}</div>`
          : '';

      return `
        <div style="margin-top:16px;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;">
          <div style="background:#f1f5f9;padding:10px 14px;display:flex;justify-content:space-between;align-items:center;">
            <div>
              <strong>${escapeHtml(sem.semesterLabel)}</strong>
              ${sem.examYear ? ` • Exam Year ${escapeHtml(sem.examYear)}` : ''}
              ${sem.instituteName ? `<div style="font-size:11px;color:#64748b;">${escapeHtml(sem.instituteName)}</div>` : ''}
            </div>
            <div style="font-weight:800;color:${sem.gpa > 0 ? '#047857' : '#be123c'};">
              ${sem.gpa > 0 ? `GPA: ${sem.gpa.toFixed(2)} (${escapeHtml(sem.status)})` : escapeHtml(sem.status)}
            </div>
          </div>
          <div style="padding:10px 14px;">
            <table style="width:100%;border-collapse:collapse;font-size:12px;">
              <thead>
                <tr style="background:#f8fafc;text-align:left;color:#475569;">
                  <th style="padding:7px 10px;border-bottom:1px solid #cbd5e1;">Code</th>
                  <th style="padding:7px 10px;border-bottom:1px solid #cbd5e1;">Subject</th>
                  <th style="padding:7px 10px;border-bottom:1px solid #cbd5e1;text-align:center;">Grade</th>
                  <th style="padding:7px 10px;border-bottom:1px solid #cbd5e1;text-align:center;">GP</th>
                  <th style="padding:7px 10px;border-bottom:1px solid #cbd5e1;text-align:center;">Status</th>
                </tr>
              </thead>
              <tbody>${subRows}</tbody>
            </table>
            ${histLine}
          </div>
        </div>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>BTEB_Transcript_${escapeHtml(payload.rollNumber)}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 24px; color: #0f172a; background: #fff; }
    .box { max-width: 820px; margin: 0 auto; border: 2px solid #065f46; border-radius: 12px; padding: 24px; }
    @media print { body { padding: 0; } .box { border: 1px solid #065f46; border-radius: 0; } }
  </style>
</head>
<body>
  <div class="box">
    <div style="border-bottom:2px solid #059669;padding-bottom:12px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;">
      <div>
        <div style="font-size:18px;font-weight:800;color:#064e3b;">${escapeHtml(payload.campusName || 'BTEB Official Board Transcript')}</div>
        <div style="font-size:12px;color:#475569;">Verified Bangladesh Technical Education Board Result</div>
      </div>
      <div style="font-size:11px;font-weight:800;color:#047857;border:1px solid #6ee7b7;background:#ecfdf5;padding:5px 10px;border-radius:6px;">BTEB VERIFIED</div>
    </div>
    <div style="font-size:13px;margin-bottom:8px;">
      <strong>Student:</strong> ${escapeHtml(payload.studentName)} &nbsp;|&nbsp;
      <strong>Roll:</strong> ${escapeHtml(payload.rollNumber)} &nbsp;|&nbsp;
      <strong>Reg No:</strong> ${escapeHtml(payload.regNo)}
      ${payload.technology ? ` &nbsp;|&nbsp; <strong>Technology:</strong> ${escapeHtml(payload.technology)}` : ''}
    </div>
    ${blocks}
  </div>
</body>
</html>`;
}

export function downloadBtebTranscriptPDF(payload: BtebPrintPayload): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('OFFICIAL BTEB BOARD TRANSCRIPT', 14, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(toPdfAscii(payload.campusName, 'EduCampus Portal'), 14, 18);

  doc.setTextColor(15, 23, 42);
  autoTable(doc, {
    startY: 30,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2.5 },
    body: [
      ['Student Name', toPdfAscii(payload.studentName), 'Roll Number', toPdfAscii(payload.rollNumber)],
      ['Registration No', toPdfAscii(payload.regNo), 'Technology', toPdfAscii(payload.technology)],
    ],
  });

  let cursorY = ((doc as any).lastAutoTable?.finalY || 50) + 8;
  for (const sem of payload.semesters) {
    if (cursorY > 250) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text(
      `${toPdfAscii(sem.semesterLabel)}${sem.examYear ? ` (${sem.examYear})` : ''} — ${
        sem.gpa > 0 ? `GPA: ${sem.gpa.toFixed(2)} (${toPdfAscii(sem.status)})` : toPdfAscii(sem.status)
      }`,
      14,
      cursorY
    );

    if (sem.subjects.length > 0) {
      autoTable(doc, {
        startY: cursorY + 2.5,
        theme: 'striped',
        headStyles: { fillColor: [6, 95, 70], fontSize: 8.5 },
        styles: { fontSize: 8.5, cellPadding: 2 },
        head: [['Code', 'Subject', 'Grade', 'GP', 'Status']],
        body: sem.subjects.map((s) => [
          toPdfAscii(s.code),
          toPdfAscii(s.name),
          toPdfAscii(s.grade),
          toPdfAscii(s.gradePoint),
          toPdfAscii(s.status),
        ]),
      });
      cursorY = ((doc as any).lastAutoTable?.finalY || cursorY + 20) + 8;
    } else {
      cursorY += 10;
    }
  }

  doc.save(`BTEB_Transcript_${toPdfAscii(payload.rollNumber, 'Student')}.pdf`);
}
