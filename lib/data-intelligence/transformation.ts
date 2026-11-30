import type {
  DataCell,
  DatasetColumn,
  DatasetRow,
  IntelligenceDataset,
  ValidationIssue,
} from "./types";
import { validateDataset } from "./validation";

export type FilterOperator =
  | "equals"
  | "not-equals"
  | "contains"
  | "greater-than"
  | "less-than";

export type TransformationOperation =
  | {
      type: "trim-text";
      columns?: string[];
    }
  | {
      type: "fill-missing";
      values: Record<string, DataCell>;
    }
  | {
      type: "remove-duplicates";
      columns?: string[];
    }
  | {
      type: "select-columns";
      columns: string[];
    }
  | {
      type: "rename-column";
      from: string;
      to: string;
      label?: string;
    }
  | {
      type: "filter-rows";
      column: string;
      operator: FilterOperator;
      value: DataCell;
    };

export type TransformationChange = {
  operation: TransformationOperation["type"];
  rowsBefore: number;
  rowsAfter: number;
  cellsChanged: number;
  columnsChanged: number;
};

export type TransformationReport = {
  operationsApplied: number;
  originalRowCount: number;
  finalRowCount: number;
  originalColumnCount: number;
  finalColumnCount: number;
  totalCellsChanged: number;
  totalRowsRemoved: number;
  totalColumnsChanged: number;
  changes: TransformationChange[];
};

export type TransformationResult =
  | {
      success: true;
      dataset: IntelligenceDataset;
      report: TransformationReport;
      issues: ValidationIssue[];
    }
  | {
      success: false;
      issues: ValidationIssue[];
    };

function isMissing(value: DataCell | undefined): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "")
  );
}

function sameValue(a: DataCell | undefined, b: DataCell): boolean {
  return typeof a === typeof b && Object.is(a, b);
}

function columnIndex(
  columns: DatasetColumn[],
  key: string,
): number {
  return columns.findIndex((column) => column.key === key);
}

function validReplacement(
  column: DatasetColumn,
  value: DataCell,
): boolean {
  if (value === null) {
    return true;
  }

  switch (column.type) {
    case "text":
    case "date":
      return typeof value === "string";

    case "number":
      return typeof value === "number" && Number.isFinite(value);

    case "boolean":
      return typeof value === "boolean";

    case "mixed":
      return (
        typeof value === "string" ||
        typeof value === "boolean" ||
        (typeof value === "number" && Number.isFinite(value))
      );
  }
}

function rowIdentity(
  row: DatasetRow,
  columns: DatasetColumn[],
): string {
  return JSON.stringify(
    columns.map((column) => {
      const value = row[column.key] ?? null;

      return [
        column.key,
        typeof value,
        value,
      ];
    }),
  );
}

function filterMatches(
  actual: DataCell | undefined,
  operator: FilterOperator,
  expected: DataCell,
): boolean {
  if (operator === "equals") {
    return sameValue(actual, expected);
  }

  if (operator === "not-equals") {
    return !sameValue(actual, expected);
  }

  if (operator === "contains") {
    return (
      typeof actual === "string" &&
      typeof expected === "string" &&
      actual.includes(expected)
    );
  }

  if (
    typeof actual !== "number" ||
    typeof expected !== "number" ||
    !Number.isFinite(actual) ||
    !Number.isFinite(expected)
  ) {
    return false;
  }

  return operator === "greater-than"
    ? actual > expected
    : actual < expected;
}

function failure(
  code: string,
  message: string,
  column?: string,
): TransformationResult {
  return {
    success: false,
    issues: [{
      code,
      severity: "error",
      message,
      ...(column ? { column } : {}),
    }],
  };
}

/**
 * Apply a sequence of explicit transformations.
 *
 * The input dataset is never mutated.
 * Failed operations return no partially transformed dataset.
 * No network requests or persistence are performed.
 */
export function transformDataset(
  input: IntelligenceDataset,
  operations: TransformationOperation[],
): TransformationResult {
  const initialIssues = validateDataset(input);
  const initialErrors = initialIssues.filter(
    (issue) => issue.severity === "error",
  );

  if (initialErrors.length > 0) {
    return {
      success: false,
      issues: initialIssues,
    };
  }

  if (!Array.isArray(operations)) {
    return failure(
      "INVALID_TRANSFORMATION_PLAN",
      "Transformation operations must be an array.",
    );
  }

  const dataset: IntelligenceDataset = {
    metadata: { ...input.metadata },
    columns: input.columns.map((column) => ({ ...column })),
    rows: input.rows.map((row) => ({ ...row })),
  };

  const changes: TransformationChange[] = [];

  for (const operation of operations) {
    const rowsBefore = dataset.rows.length;
    const columnsBefore = dataset.columns.length;
    let cellsChanged = 0;

    switch (operation.type) {
      case "trim-text": {
        const selected = operation.columns ?? dataset.columns
          .filter((column) => column.type === "text")
          .map((column) => column.key);

        if (
          new Set(selected).size !== selected.length ||
          selected.some((key) => columnIndex(dataset.columns, key) < 0)
        ) {
          return failure(
            "INVALID_TRIM_COLUMNS",
            "Text trimming references an unknown or duplicate column.",
          );
        }

        for (const row of dataset.rows) {
          for (const key of selected) {
            const value = row[key];

            if (typeof value !== "string") {
              continue;
            }

            const trimmed = value.trim();

            if (trimmed !== value) {
              row[key] = trimmed;
              cellsChanged += 1;
            }
          }
        }

        break;
      }

      case "fill-missing": {
        if (
          !operation.values ||
          typeof operation.values !== "object" ||
          Array.isArray(operation.values)
        ) {
          return failure(
            "INVALID_FILL_VALUES",
            "Missing-value replacements must be a column-value object.",
          );
        }

        for (const [key, replacement] of Object.entries(operation.values)) {
          const index = columnIndex(dataset.columns, key);

          if (index < 0) {
            return failure(
              "UNKNOWN_FILL_COLUMN",
              `Cannot fill unknown column "${key}".`,
              key,
            );
          }

          if (!validReplacement(dataset.columns[index], replacement)) {
            return failure(
              "INVALID_FILL_VALUE",
              `Replacement value does not match column "${key}".`,
              key,
            );
          }

          for (const row of dataset.rows) {
            if (isMissing(row[key])) {
              row[key] = replacement;
              cellsChanged += 1;
            }
          }

          dataset.columns[index] = {
            ...dataset.columns[index],
            nullable: dataset.rows.some((row) => isMissing(row[key])),
          };
        }

        break;
      }

      case "remove-duplicates": {
        const selected = operation.columns ?? dataset.columns.map(
          (column) => column.key,
        );

        if (
          selected.length === 0 ||
          new Set(selected).size !== selected.length ||
          selected.some((key) => columnIndex(dataset.columns, key) < 0)
        ) {
          return failure(
            "INVALID_DUPLICATE_COLUMNS",
            "Duplicate removal requires valid, unique columns.",
          );
        }

        const selectedColumns = selected.map(
          (key) => dataset.columns[columnIndex(dataset.columns, key)],
        );

        const seen = new Set<string>();
        const uniqueRows: DatasetRow[] = [];

        for (const row of dataset.rows) {
          const identity = rowIdentity(row, selectedColumns);

          if (!seen.has(identity)) {
            seen.add(identity);
            uniqueRows.push(row);
          }
        }

        dataset.rows = uniqueRows;
        break;
      }

      case "select-columns": {
        if (
          !Array.isArray(operation.columns) ||
          operation.columns.length === 0 ||
          new Set(operation.columns).size !== operation.columns.length ||
          operation.columns.some(
            (key) => columnIndex(dataset.columns, key) < 0,
          )
        ) {
          return failure(
            "INVALID_SELECTED_COLUMNS",
            "Column selection must contain valid, unique column keys.",
          );
        }

        const selected = operation.columns;

        dataset.columns = selected.map(
          (key) => ({ ...dataset.columns[columnIndex(dataset.columns, key)] }),
        );

        dataset.rows = dataset.rows.map((row) => {
          const projected: DatasetRow = {};

          for (const key of selected) {
            projected[key] = row[key] ?? null;
          }

          return projected;
        });

        break;
      }

      case "rename-column": {
        const index = columnIndex(dataset.columns, operation.from);

        if (
          index < 0 ||
          typeof operation.to !== "string" ||
          !operation.to.trim() ||
          dataset.columns.some(
            (column) => column.key === operation.to,
          )
        ) {
          return failure(
            "INVALID_COLUMN_RENAME",
            "Rename requires an existing source and a new, unused column key.",
            operation.from,
          );
        }

        const nextKey = operation.to.trim();

        dataset.columns[index] = {
          ...dataset.columns[index],
          key: nextKey,
          label: operation.label?.trim() || dataset.columns[index].label,
        };

        dataset.rows = dataset.rows.map((row) => {
          const renamed: DatasetRow = {};

          for (const [key, value] of Object.entries(row)) {
            renamed[key === operation.from ? nextKey : key] = value;
          }

          return renamed;
        });

        break;
      }

      case "filter-rows": {
        const index = columnIndex(dataset.columns, operation.column);

        if (index < 0) {
          return failure(
            "UNKNOWN_FILTER_COLUMN",
            `Cannot filter unknown column "${operation.column}".`,
            operation.column,
          );
        }

        const column = dataset.columns[index];

        if (
          operation.operator === "contains" &&
          (column.type !== "text" || typeof operation.value !== "string")
        ) {
          return failure(
            "INVALID_CONTAINS_FILTER",
            "Contains filtering requires a text column and text value.",
            operation.column,
          );
        }

        if (
          (operation.operator === "greater-than" ||
            operation.operator === "less-than") &&
          (column.type !== "number" ||
            typeof operation.value !== "number" ||
            !Number.isFinite(operation.value))
        ) {
          return failure(
            "INVALID_NUMERIC_FILTER",
            "Numeric comparisons require a number column and finite number.",
            operation.column,
          );
        }

        dataset.rows = dataset.rows.filter((row) =>
          filterMatches(
            row[operation.column],
            operation.operator,
            operation.value,
          ),
        );

        break;
      }

      default:
        return failure(
          "UNSUPPORTED_TRANSFORMATION",
          "The requested transformation operation is not supported.",
        );
    }

    changes.push({
      operation: operation.type,
      rowsBefore,
      rowsAfter: dataset.rows.length,
      cellsChanged,
      columnsChanged: Math.abs(
        columnsBefore - dataset.columns.length,
      ) + (
        operation.type === "rename-column" ? 1 : 0
      ),
    });
  }

  const finalIssues = validateDataset(dataset);
  const finalErrors = finalIssues.filter(
    (issue) => issue.severity === "error",
  );

  if (finalErrors.length > 0) {
    return {
      success: false,
      issues: finalIssues,
    };
  }

  return {
    success: true,
    dataset,
    report: {
      operationsApplied: changes.length,
      originalRowCount: input.rows.length,
      finalRowCount: dataset.rows.length,
      originalColumnCount: input.columns.length,
      finalColumnCount: dataset.columns.length,
      totalCellsChanged: changes.reduce(
        (total, change) => total + change.cellsChanged,
        0,
      ),
      totalRowsRemoved: input.rows.length - dataset.rows.length,
      totalColumnsChanged: Math.abs(
        input.columns.length - dataset.columns.length,
      ) + changes.filter(
        (change) => change.operation === "rename-column",
      ).length,
      changes,
    },
    issues: finalIssues,
  };
}