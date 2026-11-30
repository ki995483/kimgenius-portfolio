export type DataCell = string | number | boolean | null;

export type DataDomain =
  | "general"
  | "kg-registry"
  | "kgcf"
  | "kghq"
  | "mql5"
  | "kg-hq-trade";

export type DatasetOrigin = "built-in" | "local-upload";

export type DatasetVisibility = "public" | "private" | "restricted";

export type ColumnType =
  | "text"
  | "number"
  | "boolean"
  | "date"
  | "mixed";

export type DatasetColumn = {
  key: string;
  label: string;
  type: ColumnType;
  nullable: boolean;
};

export type DatasetRow = Record<string, DataCell>;

export type ValidationSeverity = "error" | "warning" | "info";

export type ValidationIssue = {
  code: string;
  severity: ValidationSeverity;
  message: string;
  row?: number;
  column?: string;
};

export type DatasetMetadata = {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  origin: DatasetOrigin;
  domain: DataDomain;
  visibility: DatasetVisibility;
};

export type IntelligenceDataset = {
  metadata: DatasetMetadata;
  columns: DatasetColumn[];
  rows: DatasetRow[];
};

export type DatasetStatistics = {
  rowCount: number;
  columnCount: number;
  missingCellCount: number;
  duplicateRowCount: number;
  numericColumnCount: number;
};

export type DatasetImportResult =
  | {
      success: true;
      dataset: IntelligenceDataset;
      issues: ValidationIssue[];
    }
  | {
      success: false;
      issues: ValidationIssue[];
    };