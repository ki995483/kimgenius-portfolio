"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import styles from "./data-intelligence.module.css";

import type {
  DataDomain,
  DatasetVisibility,
  IntelligenceDataset,
  ValidationIssue,
} from "@/lib/data-intelligence/types";

import { importDataset } from "@/lib/data-intelligence/import";
import { transformDataset } from "@/lib/data-intelligence/transformation";
import {
  buildCategoryDistribution,
  buildNumericSeries,
  buildTablePreview,
  profileDatasetColumns,
} from "@/lib/data-intelligence/visualization";

const demoDataset: IntelligenceDataset = {
  metadata: {
    id: "xyz-regional-demo",
    name: "Regional Intelligence Sample",
    description: "Illustrative regional indicators for the workspace demo.",
    createdAt: "2026-11-30T00:00:00.000Z",
    origin: "built-in",
    domain: "general",
    visibility: "public",
  },
  columns: [
    { key: "region", label: "Region", type: "text", nullable: false },
    { key: "population", label: "Population", type: "number", nullable: false },
    { key: "rainfall", label: "Rainfall (mm)", type: "number", nullable: false },
    { key: "temperature", label: "Temperature", type: "number", nullable: false },
    { key: "development", label: "Development index", type: "number", nullable: false },
  ],
  rows: [
    { region: "Central", population: 4200000, rainfall: 1180, temperature: 19.4, development: 78 },
    { region: "Coast", population: 3900000, rainfall: 1040, temperature: 27.1, development: 64 },
    { region: "Eastern", population: 6100000, rainfall: 760, temperature: 24.8, development: 57 },
    { region: "Nairobi", population: 4800000, rainfall: 920, temperature: 18.9, development: 91 },
    { region: "Western", population: 5800000, rainfall: 1460, temperature: 21.7, development: 61 },
  ],
};

const domains: { value: DataDomain; label: string }[] = [
  { value: "general", label: "General data" },
  { value: "kg-registry", label: "KG Registry" },
  { value: "kgcf", label: "KGCF" },
  { value: "kghq", label: "KGHQ" },
  { value: "mql5", label: "MQL5" },
  { value: "kg-hq-trade", label: "KG HQ Trade" },
];

function displayCell(value: string | number | boolean | null | undefined) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "True" : "False";
  return String(value);
}

function formatNumber(value: number | null, digits = 2) {
  if (value === null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en", {
    maximumFractionDigits: digits,
  }).format(value);
}

export default function DataIntelligencePage() {
  const [dataset, setDataset] = useState<IntelligenceDataset>(demoDataset);
  const [domain, setDomain] = useState<DataDomain>("general");
  const [visibility, setVisibility] = useState<DatasetVisibility>("private");
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [message, setMessage] = useState("Sample dataset loaded.");
  const [selectedNumericKey, setSelectedNumericKey] = useState("");
  const [selectedCategoryKey, setSelectedCategoryKey] = useState("");
  const [busy, setBusy] = useState(false);

  const visualDataset = useMemo(() => ({
    columns: dataset.columns.map((column) => ({
      key: column.key,
      label: column.label,
      type: column.type,
    })),
    rows: dataset.rows,
  }), [dataset]);

  const profiles = useMemo(
    () => profileDatasetColumns(visualDataset),
    [visualDataset],
  );

  const numericProfiles = profiles.filter(
    (profile) => profile.type === "number" && profile.numericCount > 0,
  );

  const categoricalProfiles = profiles.filter(
    (profile) => profile.type !== "number" && profile.populated > 0,
  );

  const activeNumeric = numericProfiles.find(
    (profile) => profile.key === selectedNumericKey,
  ) ?? numericProfiles[0];

  const activeCategory = categoricalProfiles.find(
    (profile) => profile.key === selectedCategoryKey,
  ) ?? categoricalProfiles[0];

  const preview = useMemo(
    () => buildTablePreview(visualDataset, 12),
    [visualDataset],
  );

  const series = activeNumeric
    ? buildNumericSeries(visualDataset, [activeNumeric.key])[0]
    : null;

  const distribution = activeCategory
    ? buildCategoryDistribution(visualDataset, activeCategory.key, 8)
    : null;

  const missingCells = profiles.reduce(
    (total, profile) => total + profile.missing,
    0,
  );

  const applyTransformation = (
    operation: Parameters<typeof transformDataset>[1][number],
  ) => {
    const result = transformDataset(dataset, [operation]);

    if (!result.success) {
      setIssues(result.issues);
      setMessage("Transformation rejected. The dataset was not changed.");
      return;
    }

    setDataset(result.dataset);
    setIssues(result.issues);
    setMessage(
      `${result.report.operationsApplied} operation applied · ` +
      `${result.report.totalRowsRemoved} rows removed · ` +
      `${result.report.totalCellsChanged} cells changed.`,
    );
  };

  const handleFile = async (file?: File) => {
    if (!file) return;

    const extension = file.name.split(".").pop()?.toLowerCase();
    if (extension !== "csv" && extension !== "json") {
      setMessage("Unsupported file. Choose a CSV or JSON file.");
      return;
    }

    setBusy(true);
    setIssues([]);
    setMessage("Reading and validating the local file...");

    try {
      const source = await file.text();
      const result = importDataset(
        source,
        extension,
        {
          id: `local-${Date.now()}`,
          name: file.name.replace(/\.[^.]+$/, ""),
          description: `Local ${extension.toUpperCase()} import`,
          domain,
          visibility,
        },
      );

      if (!result.success) {
        setIssues(result.issues);
        setMessage("Import rejected. The active dataset remains unchanged.");
        return;
      }

      setDataset(result.dataset);
      setSelectedNumericKey("");
      setSelectedCategoryKey("");
      setIssues(result.issues);
      setMessage(
        `Imported ${file.name} · ${result.dataset.rows.length} rows · ` +
        `${result.dataset.columns.length} columns. Local preview only.`,
      );
    } catch {
      setMessage("The file could not be read. The active dataset is unchanged.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand} aria-label="XYZ Home">
            <span className={styles.brandMark}>
              <Image src="/XYZ_Official_Icon.png" alt="XYZ" width={28} height={28} />
            </span>
            <span>XYZ</span>
          </Link>
          <span className={styles.status}>
            <span className={styles.statusDot} />
            LOCAL WORKSPACE
          </span>
        </div>
      </header>

      <section className={styles.hero}>
        <div className={styles.heroGlow} />
        <div className={styles.container}>
          <p className={styles.eyebrow}>PROJECT 04 / DATA INTELLIGENCE LABORATORY</p>
          <h1>
            Data
            <span> → Intelligence</span>
          </h1>
          <p className={styles.heroText}>
            A structured workspace for importing, validating, cleaning,
            profiling and exploring data across the KG ecosystem.
          </p>
          <div className={styles.pipeline}>
            <span>DATA</span><i>→</i>
            <span>VALIDATION</span><i>→</i>
            <span>ANALYTICS</span><i>→</i>
            <span>VISUALIZATION</span><i>→</i>
            <span>INTELLIGENCE</span>
          </div>
        </div>
      </section>

      <section className={styles.analytics}>
        <div className={styles.container}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.sectionLabel}>01 — DATA WORKSPACE</p>
              <h2>Bring the data. Explore the signal.</h2>
            </div>
            <p>
              Import CSV or JSON files into a browser-local session.
              Validate structure, inspect fields and analyze the active dataset.
            </p>
          </div>

          <div className={styles.workspace}>
            <div className={styles.uploadPanel}>
              <div>
                <p className={styles.panelKicker}>LOCAL DATA INGESTION</p>
                <h3>Import a dataset</h3>
                <p className={styles.panelDescription}>
                  Supported formats: CSV and JSON. Files are read in this
                  browser session; they are not uploaded to a server.
                </p>
              </div>

              <div className={styles.uploadFields}>
                <label className={styles.field}>
                  <span>DATA DOMAIN</span>
                  <select value={domain} onChange={(event) => setDomain(event.target.value as DataDomain)}>
                    {domains.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </label>

                <label className={styles.field}>
                  <span>VISIBILITY CLASSIFICATION</span>
                  <select value={visibility} onChange={(event) => setVisibility(event.target.value as DatasetVisibility)}>
                    <option value="private">Private</option>
                    <option value="restricted">Restricted</option>
                  </select>
                </label>
              </div>

              <label className={styles.filePicker}>
                <input
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  disabled={busy}
                  onChange={(event) => {
                    void handleFile(event.target.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />
                <span>{busy ? "PROCESSING FILE..." : "CHOOSE CSV / JSON FILE"}</span>
              </label>

              <p className={styles.securityNote}>
                Private/restricted classification is metadata only. This
                workspace does not provide account-backed storage, access
                control or external system authentication.
              </p>
            </div>

            <div className={styles.datasetPanel}>
              <p className={styles.panelKicker}>ACTIVE DATASET</p>
              <h3>{dataset.metadata.name}</h3>
              <div className={styles.datasetMeta}>
                <span>{dataset.metadata.origin.toUpperCase()}</span>
                <span>{dataset.metadata.domain.toUpperCase()}</span>
                <span>{dataset.metadata.visibility.toUpperCase()}</span>
              </div>
              <p className={styles.workspaceMessage} role="status">{message}</p>
              {issues.length > 0 && (
                <div className={styles.issueList} aria-live="polite">
                  {issues.slice(0, 6).map((issue, index) => (
                    <p key={`${issue.code}-${index}`}>
                      <strong>{issue.severity.toUpperCase()}</strong> {issue.message}
                    </p>
                  ))}
                  {issues.length > 6 && <p>And {issues.length - 6} more validation messages.</p>}
                </div>
              )}
            </div>
          </div>

          <div className={styles.metricGrid}>
            <article className={styles.metricCard}>
              <span>ROWS</span>
              <strong>{dataset.rows.length.toLocaleString("en")}</strong>
            </article>
            <article className={styles.metricCard}>
              <span>COLUMNS</span>
              <strong>{dataset.columns.length}</strong>
            </article>
            <article className={styles.metricCard}>
              <span>NUMERIC FIELDS</span>
              <strong>{numericProfiles.length}</strong>
            </article>
            <article className={styles.metricCard}>
              <span>MISSING CELLS</span>
              <strong>{missingCells.toLocaleString("en")}</strong>
            </article>
          </div>

          <div className={styles.analysisGrid}>
            <section className={styles.analysisPanel}>
              <p className={styles.panelKicker}>02 / NUMERIC PROFILE</p>
              <h3>Statistical summary</h3>
              {activeNumeric ? (
                <>
                  <label className={styles.field}>
                    <span>NUMERIC FIELD</span>
                    <select
                      value={activeNumeric.key}
                      onChange={(event) => setSelectedNumericKey(event.target.value)}
                    >
                      {numericProfiles.map((profile) => (
                        <option key={profile.key} value={profile.key}>{profile.label}</option>
                      ))}
                    </select>
                  </label>
                  <div className={styles.summaryGrid}>
                    <div><span>MEAN</span><strong>{formatNumber(activeNumeric.mean)}</strong></div>
                    <div><span>MINIMUM</span><strong>{formatNumber(activeNumeric.minimum)}</strong></div>
                    <div><span>MAXIMUM</span><strong>{formatNumber(activeNumeric.maximum)}</strong></div>
                    <div><span>VALID VALUES</span><strong>{activeNumeric.numericCount.toLocaleString("en")}</strong></div>
                  </div>
                </>
              ) : (
                <p className={styles.emptyState}>
                  No numeric fields are available. JSON numeric values retain
                  their types; CSV values are intentionally preserved as text.
                </p>
              )}
            </section>

            <section className={styles.analysisPanel}>
              <p className={styles.panelKicker}>03 / CATEGORY DISTRIBUTION</p>
              <h3>Field composition</h3>
              {activeCategory && distribution ? (
                <>
                  <label className={styles.field}>
                    <span>CATEGORY FIELD</span>
                    <select
                      value={activeCategory.key}
                      onChange={(event) => setSelectedCategoryKey(event.target.value)}
                    >
                      {categoricalProfiles.map((profile) => (
                        <option key={profile.key} value={profile.key}>{profile.label}</option>
                      ))}
                    </select>
                  </label>
                  <div className={styles.categoryList}>
                    {distribution.categories.map((category, index) => (
                      <div className={styles.categoryRow} key={`${category.valueType}-${String(category.value)}-${index}`}>
                        <div>
                          <span>{displayCell(category.value)}</span>
                          <strong>{category.count}</strong>
                        </div>
                        <div className={styles.categoryTrack}>
                          <span style={{ width: `${Math.max(0, Math.min(100, category.percentage))}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                  {distribution.truncated && <p className={styles.mutedNote}>Showing the leading 8 categories.</p>}
                </>
              ) : (
                <p className={styles.emptyState}>No populated categorical fields are available.</p>
              )}
            </section>
          </div>

          <section className={styles.analysisPanel}>
            <p className={styles.panelKicker}>04 / NUMERIC SERIES</p>
            <h3>{activeNumeric ? activeNumeric.label : "Numeric observations"}</h3>
            {series && series.points.length > 0 ? (
              <div className={styles.chartBars} role="img" aria-label={`Numeric values for ${series.label}, by row order`}>
                {series.points.slice(0, 48).map((point) => {
                  const maximum = Math.max(
                    1,
                    ...series.points.slice(0, 48).map((item) => Math.abs(item.value ?? 0)),
                  );
                  const height = point.value === null ? 0 : Math.max(3, Math.abs(point.value) / maximum * 100);
                  return (
                    <div className={styles.chartColumn} key={point.index} title={`Row ${point.index + 1}: ${displayCell(point.value)}`}>
                      <span style={{ height: `${height}%` }} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className={styles.emptyState}>Select a numeric field to render its row-order profile.</p>
            )}
            {series && series.points.length > 48 && (
              <p className={styles.mutedNote}>Chart shows the first 48 observations. The dataset itself remains unchanged.</p>
            )}
          </section>

          <section className={styles.tableSection}>
            <div className={styles.sectionHeading}>
              <div>
                <p className={styles.sectionLabel}>05 — DATASET PREVIEW</p>
                <h2>Inspect the records.</h2>
              </div>
              <p>
                Showing {preview.previewRows} of {preview.totalRows} records.
                Preview is bounded to protect browser responsiveness.
              </p>
            </div>

            <div className={styles.tableCard}>
              <div className={styles.dataTableScroll}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      {preview.columns.map((column) => (
                        <th key={column.key}>
                          <span>{column.label}</span>
                          <small>{column.type}</small>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row, index) => (
                      <tr key={index}>
                        {preview.columns.map((column) => (
                          <td key={column.key}>{displayCell(row[column.key])}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {preview.truncated && (
                <p className={styles.mutedNote}>
                  Preview limit reached. {preview.totalRows - preview.previewRows} additional rows remain in the active session.
                </p>
              )}
            </div>
          </section>

          <section className={styles.toolsPanel}>
            <div>
              <p className={styles.panelKicker}>06 / DATA PREPARATION</p>
              <h3>Clean the active dataset</h3>
              <p className={styles.panelDescription}>
                Transformations run against a copy, validate the result and
                replace the active session only after success.
              </p>
            </div>
            <div className={styles.toolActions}>
              <button
                type="button"
                onClick={() => applyTransformation({ type: "trim-text" })}
                disabled={dataset.rows.length === 0}
              >
                TRIM TEXT FIELDS
              </button>
              <button
                type="button"
                onClick={() => applyTransformation({ type: "remove-duplicates" })}
                disabled={dataset.rows.length === 0}
              >
                REMOVE DUPLICATE ROWS
              </button>
              <button
                type="button"
                className={styles.secondaryAction}
                onClick={() => {
                  setDataset(demoDataset);
                  setIssues([]);
                  setMessage("Illustrative sample dataset restored.");
                  setSelectedNumericKey("");
                  setSelectedCategoryKey("");
                }}
              >
                RESTORE SAMPLE
              </button>
            </div>
          </section>
        </div>
      </section>

      <section className={styles.future}>
        <div className={styles.container}>
          <p className={styles.sectionLabel}>07 — INTELLIGENCE ROADMAP</p>
          <div className={styles.roadmap}>
            <article className={styles.roadmapCard}>
              <span>01</span>
              <h3>Data Cleaning</h3>
              <p>Missing values, duplicates, inconsistent formats and preparation.</p>
            </article>
            <article className={styles.roadmapCard}>
              <span>02</span>
              <h3>Exploratory Analysis</h3>
              <p>Distributions, correlations, trends, outliers and relationships.</p>
            </article>
            <article className={styles.roadmapCard}>
              <span>03</span>
              <h3>Machine Learning</h3>
              <p>Classification, regression, clustering and validated modelling.</p>
            </article>
            <article className={styles.roadmapCard}>
              <span>04</span>
              <h3>Prediction</h3>
              <p>Forecasts only after suitable data, training and evaluation exist.</p>
            </article>
          </div>
        </div>
      </section>

      <div className={styles.portfolioReturn}>
        <div className={styles.container}>
          <Link href="/portfolio">← BACK TO PORTFOLIO</Link>
        </div>
      </div>

      <footer className={styles.footer}>
        <div className={styles.container}>
          <span>© 2026 KIMGENIUS • XYZ DATA INTELLIGENCE</span>
          <Link href="/">XYZ</Link>
        </div>
      </footer>
    </main>
  );
}