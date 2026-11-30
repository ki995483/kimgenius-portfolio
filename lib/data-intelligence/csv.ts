import type { ValidationIssue } from "./types";

export type CsvColumn = {
  key: string;
  label: string;
};

export type CsvParseResult =
  | {
      success: true;
      columns: CsvColumn[];
      rows: Record<string, string>[];
      issues: ValidationIssue[];
    }
  | {
      success: false;
      issues: ValidationIssue[];
    };

function createIssue(
  code: string,
  message: string,
  row?: number,
  column?: string,
): ValidationIssue {
  return {
    code,
    severity: "error",
    message,
    ...(row !== undefined ? { row } : {}),
    ...(column !== undefined ? { column } : {}),
  };
}

function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function isBlankRow(row: string[]): boolean {
  return row.every((value) => value.trim() === "");
}

function parseRecords(
  source: string,
): { records: string[][]; issues: ValidationIssue[] } {
  const records: string[][] = [];
  const issues: ValidationIssue[] = [];

  let record: string[] = [];
  let field = "";
  let insideQuotes = false;
  let quoteClosed = false;

  const finishField = () => {
    record.push(field);
    field = "";
    quoteClosed = false;
  };

  const finishRecord = () => {
    finishField();

    if (!isBlankRow(record)) {
      records.push(record);
    }

    record = [];
  };

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    const nextCharacter = source[index + 1];

    if (insideQuotes) {
      if (character === '"') {
        if (nextCharacter === '"') {
          field += '"';
          index += 1;
        } else {
          insideQuotes = false;
          quoteClosed = true;
        }
      } else {
        field += character;
      }

      continue;
    }

    if (quoteClosed) {
      if (character === ",") {
        finishField();
      } else if (character === "\n" || character === "\r") {
        finishRecord();

        if (character === "\r" && nextCharacter === "\n") {
          index += 1;
        }
      } else {
        issues.push(
          createIssue(
            "MALFORMED_CSV",
            "Unexpected character after a closing quoted field.",
            records.length + 1,
          ),
        );
        return { records: [], issues };
      }

      continue;
    }

    if (character === '"') {
      if (field.length > 0) {
        issues.push(
          createIssue(
            "MALFORMED_CSV",
            "A quoted field must begin at the start of a cell.",
            records.length + 1,
          ),
        );
        return { records: [], issues };
      }

      insideQuotes = true;
    } else if (character === ",") {
      finishField();
    } else if (character === "\n" || character === "\r") {
      finishRecord();

      if (character === "\r" && nextCharacter === "\n") {
        index += 1;
      }
    } else {
      field += character;
    }
  }

  if (insideQuotes) {
    issues.push(
      createIssue(
        "MALFORMED_CSV",
        "The CSV ends before a quoted field is closed.",
        records.length + 1,
      ),
    );

    return { records: [], issues };
  }

  if (record.length > 0 || field.length > 0 || quoteClosed) {
    finishRecord();
  }

  return { records, issues };
}

export function parseCsv(source: string): CsvParseResult {
  if (typeof source !== "string" || source.trim().length === 0) {
    return {
      success: false,
      issues: [
        createIssue("EMPTY_CSV", "The CSV file contains no data."),
      ],
    };
  }

  // Remove a UTF-8 BOM without changing any other imported content.
  const normalizedSource = source.startsWith("\uFEFF")
    ? source.slice(1)
    : source;

  const parsed = parseRecords(normalizedSource);

  if (parsed.issues.length > 0) {
    return { success: false, issues: parsed.issues };
  }

  if (parsed.records.length === 0) {
    return {
      success: false,
      issues: [
        createIssue("EMPTY_CSV", "The CSV contains no usable records."),
      ],
    };
  }

  const rawHeaders = parsed.records[0];
  const columns: CsvColumn[] = [];
  const seenKeys = new Set<string>();
  const issues: ValidationIssue[] = [];

  for (let index = 0; index < rawHeaders.length; index += 1) {
    const label = rawHeaders[index].trim();
    const key = normalizeHeader(label);

    if (!label || !key) {
      issues.push(
        createIssue(
          "INVALID_HEADER",
          "Every CSV column must have a non-empty, usable header.",
          1,
        ),
      );
      continue;
    }

    if (seenKeys.has(key)) {
      issues.push(
        createIssue(
          "DUPLICATE_HEADER",
          `The CSV contains duplicate normalized header "${key}".`,
          1,
          label,
        ),
      );
      continue;
    }

    seenKeys.add(key);
    columns.push({ key, label });
  }

  if (issues.length > 0) {
    return { success: false, issues };
  }

  const rows: Record<string, string>[] = [];

  for (let index = 1; index < parsed.records.length; index += 1) {
    const values = parsed.records[index];
    const sourceRowNumber = index + 1;

    if (values.length !== columns.length) {
      issues.push(
        createIssue(
          "ROW_WIDTH_MISMATCH",
          `Expected ${columns.length} cells but found ${values.length}.`,
          sourceRowNumber,
        ),
      );
      continue;
    }

    const row: Record<string, string> = {};

    for (let columnIndex = 0; columnIndex < columns.length; columnIndex += 1) {
      row[columns[columnIndex].key] = values[columnIndex];
    }

    rows.push(row);
  }

  if (issues.length > 0) {
    return { success: false, issues };
  }

  return {
    success: true,
    columns,
    rows,
    issues: [],
  };
}