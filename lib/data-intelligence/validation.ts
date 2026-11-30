import type {
  DatasetStatistics,
  IntelligenceDataset,
  ValidationIssue,
} from "./types";

const DOMAINS = [
  "general",
  "kg-registry",
  "kgcf",
  "kghq",
  "mql5",
  "kg-hq-trade",
] as const;

const ORIGINS = ["built-in", "local-upload"] as const;
const VISIBILITIES = ["public", "private", "restricted"] as const;
const COLUMN_TYPES = ["text", "number", "boolean", "date", "mixed"] as const;

type RecordValue = Record<string, unknown>;

type ValidColumn = {
  key: string;
  type: (typeof COLUMN_TYPES)[number];
  nullable: boolean;
};

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMissing(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "")
  );
}

function isValidColumnValue(
  value: unknown,
  type: ValidColumn["type"],
): boolean {
  switch (type) {
    case "text":
      return typeof value === "string";

    case "number":
      return typeof value === "number" && Number.isFinite(value);

    case "boolean":
      return typeof value === "boolean";

    case "date":
      return (
        typeof value === "string" &&
        value.trim().length > 0 &&
        Number.isFinite(Date.parse(value))
      );

    case "mixed":
      return (
        typeof value === "string" ||
        typeof value === "boolean" ||
        (typeof value === "number" && Number.isFinite(value))
      );

    default:
      return false;
  }
}

function addIssue(
  issues: ValidationIssue[],
  code: string,
  severity: ValidationIssue["severity"],
  message: string,
  row?: number,
  column?: string,
): void {
  issues.push({
    code,
    severity,
    message,
    ...(row !== undefined ? { row } : {}),
    ...(column !== undefined ? { column } : {}),
  });
}

export function validateDataset(dataset: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!isRecord(dataset)) {
    return [{
      code: "INVALID_DATASET",
      severity: "error",
      message: "Dataset must be a valid object.",
    }];
  }

  const metadata = dataset.metadata;

  if (!isRecord(metadata)) {
    addIssue(
      issues,
      "INVALID_METADATA",
      "error",
      "Dataset metadata must be an object.",
    );
  } else {
    if (typeof metadata.id !== "string" || !metadata.id.trim()) {
      addIssue(issues, "INVALID_DATASET_ID", "error", "Dataset ID is required.");
    }

    if (typeof metadata.name !== "string" || !metadata.name.trim()) {
      addIssue(issues, "INVALID_DATASET_NAME", "error", "Dataset name is required.");
    }

    if (
      typeof metadata.createdAt !== "string" ||
      !Number.isFinite(Date.parse(metadata.createdAt))
    ) {
      addIssue(
        issues,
        "INVALID_CREATED_AT",
        "error",
        "Dataset creation date must be a valid date string.",
      );
    }

    if (!(ORIGINS as readonly unknown[]).includes(metadata.origin)) {
      addIssue(
        issues,
        "INVALID_DATASET_ORIGIN",
        "error",
        "Dataset origin is not supported.",
      );
    }

    if (!(DOMAINS as readonly unknown[]).includes(metadata.domain)) {
      addIssue(
        issues,
        "INVALID_DATA_DOMAIN",
        "error",
        "Dataset domain is not supported.",
      );
    }

    if (!(VISIBILITIES as readonly unknown[]).includes(metadata.visibility)) {
      addIssue(
        issues,
        "INVALID_DATASET_VISIBILITY",
        "error",
        "Dataset visibility classification is not supported.",
      );
    }

    if (
      metadata.description !== undefined &&
      typeof metadata.description !== "string"
    ) {
      addIssue(
        issues,
        "INVALID_DESCRIPTION",
        "error",
        "Dataset description must be text when provided.",
      );
    }
  }

  if (!Array.isArray(dataset.columns)) {
    addIssue(issues, "INVALID_COLUMNS", "error", "Dataset columns must be an array.");
    return issues;
  }

  if (!Array.isArray(dataset.rows)) {
    addIssue(issues, "INVALID_ROWS", "error", "Dataset rows must be an array.");
    return issues;
  }

  if (dataset.columns.length === 0) {
    addIssue(issues, "EMPTY_SCHEMA", "error", "Dataset must define at least one column.");
  }

  const validColumns: ValidColumn[] = [];
  const knownKeys = new Set<string>();

  dataset.columns.forEach((candidate: unknown, index: number) => {
    if (!isRecord(candidate)) {
      addIssue(
        issues,
        "INVALID_COLUMN",
        "error",
        `Column definition ${index + 1} must be an object.`,
      );
      return;
    }

    const { key, label, type, nullable } = candidate;

    if (typeof key !== "string" || !key.trim()) {
      addIssue(
        issues,
        "INVALID_COLUMN_KEY",
        "error",
        `Column ${index + 1} must have a non-empty key.`,
      );
      return;
    }

    if (knownKeys.has(key)) {
      addIssue(
        issues,
        "DUPLICATE_COLUMN_KEY",
        "error",
        `Column key "${key}" is defined more than once.`,
        undefined,
        key,
      );
      return;
    }

    knownKeys.add(key);

    if (typeof label !== "string" || !label.trim()) {
      addIssue(
        issues,
        "INVALID_COLUMN_LABEL",
        "error",
        `Column "${key}" must have a non-empty label.`,
        undefined,
        key,
      );
    }

    if (!(COLUMN_TYPES as readonly unknown[]).includes(type)) {
      addIssue(
        issues,
        "INVALID_COLUMN_TYPE",
        "error",
        `Column "${key}" has an unsupported data type.`,
        undefined,
        key,
      );
      return;
    }

    if (typeof nullable !== "boolean") {
      addIssue(
        issues,
        "INVALID_NULLABLE_SETTING",
        "error",
        `Column "${key}" must define whether null values are allowed.`,
        undefined,
        key,
      );
      return;
    }

    validColumns.push({
      key,
      type: type as ValidColumn["type"],
      nullable,
    });
  });

  if (dataset.rows.length === 0) {
    addIssue(
      issues,
      "EMPTY_DATASET",
      "warning",
      "Dataset contains no records.",
    );
  }

  const seenRows = new Set<string>();

  dataset.rows.forEach((candidate: unknown, rowIndex: number) => {
    const rowNumber = rowIndex + 1;

    if (!isRecord(candidate)) {
      addIssue(
        issues,
        "INVALID_ROW",
        "error",
        "Dataset record must be an object.",
        rowNumber,
      );
      return;
    }

    for (const column of validColumns) {
      const value = candidate[column.key];

      if (isMissing(value)) {
        if (!column.nullable) {
          addIssue(
            issues,
            "MISSING_REQUIRED_VALUE",
            "error",
            `Required value is missing from column "${column.key}".`,
            rowNumber,
            column.key,
          );
        }

        continue;
      }

      if (!isValidColumnValue(value, column.type)) {
        addIssue(
          issues,
          "INVALID_CELL_TYPE",
          "error",
          `Value does not match the "${column.type}" type in column "${column.key}".`,
          rowNumber,
          column.key,
        );
      }
    }

    for (const key of Object.keys(candidate)) {
      if (!knownKeys.has(key)) {
        addIssue(
          issues,
          "UNEXPECTED_FIELD",
          "warning",
          `Record contains an undefined field "${key}".`,
          rowNumber,
          key,
        );
      }
    }

    const canonicalRow = JSON.stringify(
      validColumns.map((column) => [
        column.key,
        candidate[column.key] ?? null,
      ]),
    );

    if (seenRows.has(canonicalRow)) {
      addIssue(
        issues,
        "DUPLICATE_ROW",
        "warning",
        "Record duplicates an earlier dataset row.",
        rowNumber,
      );
    } else {
      seenRows.add(canonicalRow);
    }
  });

  return issues;
}

export function calculateDatasetStatistics(
  dataset: IntelligenceDataset,
): DatasetStatistics {
  const columns = Array.isArray(dataset?.columns) ? dataset.columns : [];
  const rows = Array.isArray(dataset?.rows) ? dataset.rows : [];

  let missingCellCount = 0;
  let duplicateRowCount = 0;

  const seenRows = new Set<string>();

  for (const row of rows) {
    if (!isRecord(row)) {
      continue;
    }

    for (const column of columns) {
      if (isMissing(row[column.key])) {
        missingCellCount += 1;
      }
    }

    const canonicalRow = JSON.stringify(
      columns.map((column) => [column.key, row[column.key] ?? null]),
    );

    if (seenRows.has(canonicalRow)) {
      duplicateRowCount += 1;
    } else {
      seenRows.add(canonicalRow);
    }
  }

  return {
    rowCount: rows.length,
    columnCount: columns.length,
    missingCellCount,
    duplicateRowCount,
    numericColumnCount: columns.filter(
      (column) => column.type === "number",
    ).length,
  };
}