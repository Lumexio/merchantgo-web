// CSV that spreadsheets open as UTF-8 (the leading byte-order mark), with fields quoted only when they need it.
export function toCsv(rows) {
  const field = value => {
    const raw = String(value ?? '');
    // A name such as =HYPERLINK(...) would run as a formula in Excel or Sheets; a leading ' keeps it text. Plain numbers stay numbers.
    const text = /^[=+\-@\t\r]/.test(raw) && !/^-?\d+(\.\d+)?$/.test(raw) ? `'${raw}` : raw;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return '﻿' + rows.map(row => row.map(field).join(',')).join('\r\n');
}

export function downloadCsv(filename, rows) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
