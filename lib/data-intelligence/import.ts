import type {
  DataDomain,
  DatasetImportResult,
  DatasetVisibility,
  IntelligenceDataset,
  ValidationIssue,
} from "./types";
import { parseCsv } from "./csv";
import { parseJson } from "./json";
import { validateDataset } from "./validation";

export type ImportFormat = "csv" | "json";

/**
 * Metadata comes from trusted application code, never uploaded file content.
 * Upload origin is assigned internally.
 */
export type DatasetImportMetadata = {
  id: string;
  name: string;
  description?: string;
  domain: DataDomain;
  visibility: DatasetVisibility;
  createdAt?: string;
};

function hasErrors(issues: ValidationIssue[]): boolean {
  return issues.some((issue) => issue.severity === "error");
}

function fail(issues: ValidationIssue[]): DatasetImportResult {
  return { success: false, issues };
}

/**
 * Parse and validate a local CSV or JSON upload.
 *
 * CSV cells remain strings. JSON primitive values retain their source types.
 * Metadata is trusted caller input; uploaded metadata is ignored.
 * No network requests or persistence are performed.
 */
export function importDataset(
  source: string,
  format: ImportFormat,
  metadata: DatasetImportMetadata,
): DatasetImportResult {
  let columns: IntelligenceDataset["columns"];
  let rows: IntelligenceDataset["rows"];

  if (format === "csv") {
    const parsed = parseCsv(source);

    if (!parsed.success) {
      return fail(parsed.issues);
    }

    columns = parsed.columns.map((column) => ({
      key: column.key,
      label: column.label,
      type: "text",
      nullable: parsed.rows.some(
        (row) => row[column.key].trim() === "",
      ),
    }));

    rows = parsed.rows;
  } else if (format === "json") {
    const parsed = parseJson(source);

    if (!parsed.success) {
      return fail(parsed.issues);
    }

    columns = parsed.columns;
    rows = parsed.rows;
  } else {
    return fail([{
      code: "UNSUPPORTED_IMPORT_FORMAT",
      severity: "error",
      message: "The requested import format is not supported.",
    }]);
  }

  const dataset: IntelligenceDataset = {
    metadata: {
      id: metadata.id,
      name: metadata.name,
      ...(metadata.description !== undefined
        ? { description: metadata.description }
        : {}),
      createdAt: metadata.createdAt ?? new Date().toISOString(),
      origin: "local-upload",
      domain: metadata.domain,
      visibility: metadata.visibility,
    },
    columns,
    rows,
  };

  const issues = validateDataset(dataset);

  if (hasErrors(issues)) {
    return fail(issues);
  }

  return {
    success: true,
    dataset,
    issues,
  };
}