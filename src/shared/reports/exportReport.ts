/** RNF-32 - Exportar reportes a Excel (CSV UTF-8) y PDF (impresión del navegador). */

export type ReportTable = {
  title: string;
  headers: string[];
  rows: Array<Array<string | number | null | undefined>>;
};

function csvEscape(cell: string | number | null | undefined): string {
  const s = cell == null ? '' : String(cell);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function downloadReportCsv(
  filenameBase: string,
  tables: ReportTable[],
): void {
  const parts: string[] = [];
  for (const t of tables) {
    parts.push(csvEscape(t.title));
    parts.push(t.headers.map(csvEscape).join(','));
    for (const row of t.rows) {
      parts.push(row.map(csvEscape).join(','));
    }
    parts.push('');
  }
  const bom = '\uFEFF';
  const blob = new Blob([bom + parts.join('\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filenameBase}.csv`;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Abre una hoja imprimible; el usuario elige «Guardar como PDF» en el diálogo. */
export function openReportPdfPrint(
  title: string,
  tables: ReportTable[],
  meta?: string,
): void {
  const w = window.open('', '_blank', 'noopener,noreferrer,width=900,height=700');
  if (!w) return;
  const sections = tables
    .map((t) => {
      const head = t.headers
        .map((h) => `<th style="text-align:left;padding:6px 8px;border-bottom:1px solid #ccc">${escapeHtml(h)}</th>`)
        .join('');
      const body = t.rows
        .map(
          (row) =>
            `<tr>${row
              .map(
                (c) =>
                  `<td style="padding:6px 8px;border-bottom:1px solid #eee">${escapeHtml(c == null ? '' : String(c))}</td>`,
              )
              .join('')}</tr>`,
        )
        .join('');
      return `<h2 style="font:700 16px system-ui;margin:24px 0 8px">${escapeHtml(t.title)}</h2>
        <table style="width:100%;border-collapse:collapse;font:13px system-ui">${`<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`}</table>`;
    })
    .join('');
  w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title></head>
    <body style="margin:24px;color:#1e1e1e">
      <h1 style="font:800 22px system-ui;margin:0 0 8px">${escapeHtml(title)}</h1>
      ${meta ? `<p style="color:#635a52;font:13px system-ui">${escapeHtml(meta)}</p>` : ''}
      ${sections}
      <script>window.onload=function(){setTimeout(function(){window.print()},250)}</script>
    </body></html>`);
  w.document.close();
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
