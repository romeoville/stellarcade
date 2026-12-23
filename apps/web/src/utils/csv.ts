export interface CsvColumn<T> {
  header: string;
  accessor: (row: T) => string | number | boolean | null | undefined;
}

export interface SerializeCsvOptions<T> {
  columns: CsvColumn<T>[];
  rows: T[];
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value == null) return "";
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

/**
 * Serializes columns as the header and rows in their input order, using CRLF
 * between records. With no rows, nonempty columns still produce a header-only
 * CSV; with no columns, the header (and a zero-row result) is an empty string.
 */
export function serializeToCsv<T>(options: SerializeCsvOptions<T>): string {
  const { columns, rows } = options;

  const header = columns.map((c) => escapeCsvCell(c.header)).join(",");
  if (rows.length === 0) return header;

  const body = rows.map((row) =>
    columns.map((c) => escapeCsvCell(c.accessor(row))).join(",")
  );

  return [header, ...body].join("\r\n");
}

export interface DownloadCsvOptions {
  filename: string;
  content: string;
}

/**
 * Downloads CSV content when the required browser APIs are available.
 * Returns false on non-DOM environments or failed browser operations, while
 * always attempting to remove the temporary anchor and revoke its object URL.
 */
export function downloadCsv(options: DownloadCsvOptions): boolean {
  const { filename, content } = options;

  if (
    typeof document === "undefined" ||
    !document.body ||
    typeof document.createElement !== "function" ||
    typeof document.body.appendChild !== "function" ||
    typeof document.body.removeChild !== "function" ||
    typeof Blob === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function" ||
    typeof URL.revokeObjectURL !== "function"
  ) {
    return false;
  }

  let anchor: HTMLAnchorElement | null = null;
  let url: string | null = null;
  let completed = false;
  let cleanupSucceeded = true;

  try {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    anchor = document.createElement("a");
    url = URL.createObjectURL(blob);
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    completed = true;
  } catch {
    return false;
  } finally {
    if (anchor?.parentNode) {
      try {
        anchor.parentNode.removeChild(anchor);
      } catch {
        cleanupSucceeded = false;
      }
    }
    if (url !== null) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        cleanupSucceeded = false;
      }
    }
  }

  return completed && cleanupSucceeded;
}
