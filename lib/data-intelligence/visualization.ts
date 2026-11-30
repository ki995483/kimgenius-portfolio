import type { DataCell } from "./types";

export interface VisualizationColumn {
  key: string;
  label: string;
  type: "text" | "number" | "boolean" | "date" | "mixed";
}

export interface VisualizationDataset {
  columns: VisualizationColumn[];
  rows: Array<Record<string, DataCell>>;
}

export interface TablePreview {
  columns: VisualizationColumn[];
  rows: Array<Record<string, DataCell>>;
  totalRows: number;
  previewRows: number;
  truncated: boolean;
}

export interface ColumnProfile {
  key: string;
  label: string;
  type: VisualizationColumn["type"];
  total: number;
  missing: number;
  populated: number;
  distinct: number;
  numericCount: number;
  minimum: number | null;
  maximum: number | null;
  mean: number | null;
}

export interface NumericSeries {
  key: string;
  label: string;
  points: Array<{ index: number; value: number | null }>;
}

export interface CategoryDistribution {
  key: string;
  label: string;
  total: number;
  categories: Array<{
    value: DataCell;
    valueType: string;
    count: number;
    percentage: number;
  }>;
  truncated: boolean;
}

export interface NumericComparison {
  xKey: string;
  yKey: string;
  points: Array<{
    rowIndex: number;
    x: number;
    y: number;
  }>;
  excludedRows: number;
}

function isMissing(value: DataCell): boolean {
  return value === null || value === "";
}

function numericValue(value: DataCell): number | null {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : null;
}

function identity(value: DataCell): string {
  return `${typeof value}:${JSON.stringify(value)}`;
}

function requireColumn(
  dataset: VisualizationDataset,
  key: string,
): VisualizationColumn {
  const column = dataset.columns.find((item) => item.key === key);
  if (!column) {
    throw new Error(`Unknown dataset column: ${key}`);
  }
  return column;
}

function boundedLimit(value: number, fallback: number, maximum: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(1, Math.min(maximum, Math.floor(value)));
}

export function buildTablePreview(
  dataset: VisualizationDataset,
  requestedLimit = 10,
): TablePreview {
  const limit = boundedLimit(requestedLimit, 10, 500);
  const columns = dataset.columns.map((column) => ({ ...column }));
  const rows = dataset.rows.slice(0, limit).map((row) => {
    const previewRow: Record<string, DataCell> = {};
    for (const column of columns) {
      previewRow[column.key] = row[column.key] ?? null;
    }
    return previewRow;
  });

  return {
    columns,
    rows,
    totalRows: dataset.rows.length,
    previewRows: rows.length,
    truncated: dataset.rows.length > rows.length,
  };
}

export function profileDatasetColumns(
  dataset: VisualizationDataset,
): ColumnProfile[] {
  return dataset.columns.map((column) => {
    let missing = 0;
    let numericCount = 0;
    let sum = 0;
    let minimum = Number.POSITIVE_INFINITY;
    let maximum = Number.NEGATIVE_INFINITY;
    const distinctValues = new Set<string>();

    for (const row of dataset.rows) {
      const value = row[column.key] ?? null;

      if (isMissing(value)) {
        missing++;
        continue;
      }

      distinctValues.add(identity(value));

      const numeric = numericValue(value);
      if (numeric !== null) {
        numericCount++;
        sum += numeric;
        minimum = Math.min(minimum, numeric);
        maximum = Math.max(maximum, numeric);
      }
    }

    return {
      key: column.key,
      label: column.label,
      type: column.type,
      total: dataset.rows.length,
      missing,
      populated: dataset.rows.length - missing,
      distinct: distinctValues.size,
      numericCount,
      minimum: numericCount ? minimum : null,
      maximum: numericCount ? maximum : null,
      mean: numericCount ? sum / numericCount : null,
    };
  });
}

export function buildNumericSeries(
  dataset: VisualizationDataset,
  requestedKeys?: string[],
): NumericSeries[] {
  const selected = requestedKeys
    ? requestedKeys.map((key) => requireColumn(dataset, key))
    : dataset.columns.filter((column) => column.type === "number");

  return selected.map((column) => ({
    key: column.key,
    label: column.label,
    points: dataset.rows.map((row, index) => ({
      index,
      value: numericValue(row[column.key] ?? null),
    })),
  }));
}

export function buildCategoryDistribution(
  dataset: VisualizationDataset,
  key: string,
  requestedLimit = 10,
): CategoryDistribution {
  const column = requireColumn(dataset, key);
  const limit = boundedLimit(requestedLimit, 10, 100);
  const counts = new Map<string, {
    value: DataCell;
    valueType: string;
    count: number;
  }>();

  for (const row of dataset.rows) {
    const value = row[key] ?? null;
    if (isMissing(value)) continue;

    const id = identity(value);
    const existing = counts.get(id);

    if (existing) {
      existing.count++;
    } else {
      counts.set(id, {
        value,
        valueType: typeof value,
        count: 1,
      });
    }
  }

  const sorted = [...counts.values()].sort(
    (a, b) => b.count - a.count || identity(a.value).localeCompare(identity(b.value)),
  );

  const categories = sorted.slice(0, limit).map((item) => ({
    ...item,
    percentage: dataset.rows.length
      ? (item.count / dataset.rows.length) * 100
      : 0,
  }));

  return {
    key,
    label: column.label,
    total: dataset.rows.length,
    categories,
    truncated: sorted.length > categories.length,
  };
}

export function buildNumericComparison(
  dataset: VisualizationDataset,
  xKey: string,
  yKey: string,
): NumericComparison {
  requireColumn(dataset, xKey);
  requireColumn(dataset, yKey);

  const points: NumericComparison["points"] = [];
  let excludedRows = 0;

  dataset.rows.forEach((row, rowIndex) => {
    const x = numericValue(row[xKey] ?? null);
    const y = numericValue(row[yKey] ?? null);

    if (x === null || y === null) {
      excludedRows++;
      return;
    }

    points.push({ rowIndex, x, y });
  });

  return { xKey, yKey, points, excludedRows };
}