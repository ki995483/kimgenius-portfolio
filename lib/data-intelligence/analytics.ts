import type {
  DataCell,
  IntelligenceDataset,
} from "./types";

export type NumericColumnSummary = {
  columnKey: string;
  count: number;
  missingCount: number;
  invalidCount: number;
  sum: number;
  mean: number | null;
  median: number | null;
  minimum: number | null;
  maximum: number | null;
  standardDeviation: number | null;
};

export type DataValueType = "string" | "number" | "boolean";

export type CategoryFrequency = {
  value: string;
  valueType: DataValueType;
  count: number;
  percentage: number;
};

export type AggregationOperation =
  | "count"
  | "sum"
  | "average"
  | "minimum"
  | "maximum";

export type GroupAggregation = {
  groupValue: string;
  groupType: DataValueType;
  rowCount: number;
  value: number | null;
};

export type NumericComparison = {
  baseline: number;
  current: number;
  difference: number;
  percentageChange: number | null;
};

function numericValue(value: DataCell | undefined): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== "string" || value.trim() === "") {
    return null;
  }

  const parsed = Number(value.trim());

  return Number.isFinite(parsed) ? parsed : null;
}

function isMissing(value: DataCell | undefined): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "")
  );
}

function medianOf(sorted: number[]): number {
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 0) {
    return sorted[middle - 1] / 2 + sorted[middle] / 2;
  }

  return sorted[middle];
}

/**
 * Summarize an explicitly selected column.
 * Numeric strings are interpreted for analysis without mutating source rows.
 * Booleans and other values are never coerced into numbers.
 */
export function summarizeNumericColumn(
  dataset: IntelligenceDataset,
  columnKey: string,
): NumericColumnSummary | null {
  if (!dataset.columns.some((column) => column.key === columnKey)) {
    return null;
  }

  const values: number[] = [];
  let missingCount = 0;
  let invalidCount = 0;

  for (const row of dataset.rows) {
    const raw = row[columnKey];

    if (isMissing(raw)) {
      missingCount += 1;
      continue;
    }

    const value = numericValue(raw);

    if (value === null) {
      invalidCount += 1;
      continue;
    }

    values.push(value);
  }

  if (values.length === 0) {
    return {
      columnKey,
      count: 0,
      missingCount,
      invalidCount,
      sum: 0,
      mean: null,
      median: null,
      minimum: null,
      maximum: null,
      standardDeviation: null,
    };
  }

  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((total, value) => total + value, 0);
  const mean = sum / values.length;

  const variance =
    values.reduce(
      (total, value) => total + (value - mean) ** 2,
      0,
    ) / values.length;

  return {
    columnKey,
    count: values.length,
    missingCount,
    invalidCount,
    sum,
    mean,
    median: medianOf(sorted),
    minimum: sorted[0],
    maximum: sorted[sorted.length - 1],
    standardDeviation: Math.sqrt(variance),
  };
}

/**
 * Return the most frequent values in a selected categorical column.
 * Values are grouped by their source type as well as their representation.
 */
export function getCategoryFrequencies(
  dataset: IntelligenceDataset,
  columnKey: string,
  limit = 20,
): CategoryFrequency[] {
  if (
    !dataset.columns.some((column) => column.key === columnKey) ||
    !Number.isInteger(limit) ||
    limit < 1
  ) {
    return [];
  }

  const counts = new Map<string, number>();
  let includedCount = 0;

  for (const row of dataset.rows) {
    const raw = row[columnKey];

    if (isMissing(raw)) {
      continue;
    }

    const type = typeof raw;
    const value = String(raw);
    const identity = `${type}:${value}`;

    counts.set(identity, (counts.get(identity) ?? 0) + 1);
    includedCount += 1;
  }

  return [...counts.entries()]
    .map(([identity, count]) => ({
      value: identity.slice(identity.indexOf(":") + 1),
      valueType: identity.slice(0, identity.indexOf(":")) as DataValueType,
      count,
      percentage:
        includedCount === 0 ? 0 : (count / includedCount) * 100,
    }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
    .slice(0, limit);
}

/**
 * Aggregate rows by a grouping column.
 * Numeric operations ignore missing and invalid numeric values.
 * Count counts every row in each group.
 */
export function aggregateBy(
  dataset: IntelligenceDataset,
  groupColumnKey: string,
  valueColumnKey: string,
  operation: AggregationOperation,
): GroupAggregation[] {
  const hasGroupColumn = dataset.columns.some(
    (column) => column.key === groupColumnKey,
  );
  const hasValueColumn = dataset.columns.some(
    (column) => column.key === valueColumnKey,
  );

  if (!hasGroupColumn || !hasValueColumn) {
    return [];
  }

  const groups = new Map<
    string,
    {
      groupValue: string;
      groupType: DataValueType;
      rowCount: number;
      values: number[];
    }
  >();

  for (const row of dataset.rows) {
    const rawGroup = row[groupColumnKey];

    if (isMissing(rawGroup)) {
      continue;
    }

    const groupValue = String(rawGroup);
    const groupType = typeof rawGroup as DataValueType;
    const identity = `${groupType}:${groupValue}`;

    const group = groups.get(identity) ?? {
      groupValue,
      groupType,
      rowCount: 0,
      values: [],
    };

    group.rowCount += 1;

    if (operation !== "count") {
      const value = numericValue(row[valueColumnKey]);

      if (value !== null) {
        group.values.push(value);
      }
    }

    groups.set(identity, group);
  }

  return [...groups.values()]
    .map((group) => {
      if (operation === "count") {
        return {
          groupValue: group.groupValue,
          groupType: group.groupType,
          rowCount: group.rowCount,
          value: group.rowCount,
        };
      }

      const values = group.values;
      let result: number | null = null;

      if (values.length > 0) {
        switch (operation) {
          case "sum":
            result = values.reduce((total, value) => total + value, 0);
            break;
          case "average":
            result =
              values.reduce((total, value) => total + value, 0) /
              values.length;
            break;
          case "minimum":
            result = values.reduce(
              (minimum, value) => Math.min(minimum, value),
              values[0],
            );
            break;
          case "maximum":
            result = values.reduce(
              (maximum, value) => Math.max(maximum, value),
              values[0],
            );
            break;
        }
      }

      return {
        groupValue: group.groupValue,
        groupType: group.groupType,
        rowCount: group.rowCount,
        value: result,
      };
    })
    .sort(
      (a, b) =>
        a.groupValue.localeCompare(b.groupValue) ||
        a.groupType.localeCompare(b.groupType),
    );
}

/**
 * Compare two numeric measurements.
 * Percentage change is null when the baseline is zero.
 */
export function compareNumericValues(
  baseline: number,
  current: number,
): NumericComparison | null {
  if (
    !Number.isFinite(baseline) ||
    !Number.isFinite(current)
  ) {
    return null;
  }

  const difference = current - baseline;

  return {
    baseline,
    current,
    difference,
    percentageChange:
      baseline === 0 ? null : (difference / Math.abs(baseline)) * 100,
  };
}