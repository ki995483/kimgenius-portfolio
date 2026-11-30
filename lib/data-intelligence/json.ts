import type {
  ColumnType,
  DataCell,
  DatasetColumn,
  ValidationIssue,
} from "./types";

export type JsonParseResult =
  | {
      success: true;
      columns: DatasetColumn[];
      rows: Record<string, DataCell>[];
      issues: ValidationIssue[];
    }
  | {
      success: false;
      issues: ValidationIssue[];
    };

const MAX_JSON_CHARACTERS = 5_000_000;
const MAX_JSON_ROWS = 100_000;

const UNSAFE_KEYS = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);

function issue(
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

function isRecord(value: unknown): value is Record<string, unknown> {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function normalizeKey(key: string): string {
  return key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function isDataCell(value: unknown): value is DataCell {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (
      typeof value === "number" &&
      Number.isFinite(value)
    )
  );
}

function inferColumnType(values: unknown[]): ColumnType {
  const present = values.filter(
    (value) => value !== null,
  );

  if (present.length === 0) {
    return "mixed";
  }

  if (
    present.every(
      (value) => typeof value === "string",
    )
  ) {
    return "text";
  }

  if (
    present.every(
      (value) => typeof value === "number",
    )
  ) {
    return "number";
  }

  if (
    present.every(
      (value) => typeof value === "boolean",
    )
  ) {
    return "boolean";
  }

  return "mixed";
}

function fail(
  code: string,
  message: string,
  row?: number,
  column?: string,
): JsonParseResult {
  return {
    success: false,
    issues: [
      issue(code, message, row, column),
    ],
  };
}

export function parseJson(source: string): JsonParseResult {
  if (
    typeof source !== "string" ||
    source.trim().length === 0
  ) {
    return fail(
      "EMPTY_JSON",
      "The JSON file contains no data.",
    );
  }

  if (source.length > MAX_JSON_CHARACTERS) {
    return fail(
      "JSON_TOO_LARGE",
      `JSON input exceeds the ${MAX_JSON_CHARACTERS.toLocaleString()} character limit.`,
    );
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(source);
  } catch {
    return fail(
      "INVALID_JSON",
      "The input is not valid JSON.",
    );
  }

  let records: unknown[];

  if (Array.isArray(parsed)) {
    records = parsed;
  } else if (
    isRecord(parsed) &&
    Array.isArray(parsed.rows)
  ) {
    records = parsed.rows;
  } else {
    return fail(
      "UNSUPPORTED_JSON_SHAPE",
      'Expected an array of records or an object containing a "rows" array.',
    );
  }

  if (records.length === 0) {
    return fail(
      "EMPTY_JSON_ROWS",
      "The JSON dataset contains no records.",
    );
  }

  if (records.length > MAX_JSON_ROWS) {
    return fail(
      "JSON_TOO_MANY_ROWS",
      `JSON input exceeds the ${MAX_JSON_ROWS.toLocaleString()} record limit.`,
    );
  }

  const sourceKeys: string[] = [];
  const normalizedKeys = new Map<string, string>();

  // Validate records and construct a consistent schema.
  for (
    let rowIndex = 0;
    rowIndex < records.length;
    rowIndex += 1
  ) {
    const record = records[rowIndex];

    if (!isRecord(record)) {
      return fail(
        "INVALID_JSON_RECORD",
        "Every dataset record must be a plain JSON object.",
        rowIndex + 1,
      );
    }

    for (const key of Object.keys(record)) {
      if (UNSAFE_KEYS.has(key)) {
        return fail(
          "UNSAFE_JSON_KEY",
          `The property "${key}" is not allowed.`,
          rowIndex + 1,
          key,
        );
      }

      const normalized = normalizeKey(key);

      if (!normalized) {
        return fail(
          "INVALID_JSON_KEY",
          "Every property must have a non-empty usable name.",
          rowIndex + 1,
          key,
        );
      }

      const previous = normalizedKeys.get(normalized);

      if (
        previous !== undefined &&
        previous !== key
      ) {
        return fail(
          "DUPLICATE_JSON_KEY",
          `Properties "${previous}" and "${key}" normalize to the same column.`,
          rowIndex + 1,
          key,
        );
      }

      normalizedKeys.set(normalized, key);

      if (!sourceKeys.includes(key)) {
        sourceKeys.push(key);
      }

      if (!isDataCell(record[key])) {
        return fail(
          "UNSUPPORTED_JSON_VALUE",
          "Nested objects, arrays, undefined values and non-finite numbers are not supported as cells.",
          rowIndex + 1,
          key,
        );
      }
    }
  }

  if (sourceKeys.length === 0) {
    return fail(
      "EMPTY_JSON_SCHEMA",
      "No usable columns were found in the JSON records.",
    );
  }

  // Build column definitions.
  const columns: DatasetColumn[] = sourceKeys.map(
    (sourceKey) => {
      const values = records.map((record) =>
        isRecord(record) &&
        Object.prototype.hasOwnProperty.call(
          record,
          sourceKey,
        )
          ? record[sourceKey]
          : null,
      );

      const present = records.filter(
        (record) =>
          isRecord(record) &&
          Object.prototype.hasOwnProperty.call(
            record,
            sourceKey,
          ) &&
          record[sourceKey] !== null,
      );

      return {
        key: normalizeKey(sourceKey),
        label: sourceKey,
        type: inferColumnType(values),
        nullable: present.length !== records.length,
      };
    },
  );

  // Materialize rows without changing primitive values.
  const rows: Record<string, DataCell>[] = records.map(
    (record) => {
      const row: Record<string, DataCell> = {};

      for (const sourceKey of sourceKeys) {
        const value =
          Object.prototype.hasOwnProperty.call(
            record,
            sourceKey,
          )
            ? (
                record as Record<string, DataCell>
              )[sourceKey]
            : null;

        row[normalizeKey(sourceKey)] = value;
      }

      return row;
    },
  );

  return {
    success: true,
    columns,
    rows,
    issues: [],
  };
}