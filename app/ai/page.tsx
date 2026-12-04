import Link from "next/link";
import styles from "./ai.module.css";

const researchAreas = [
  {
    number: "01",
    title: "Interface experiments",
    description:
      "Explore adaptive interfaces, interaction patterns, and more intelligent digital experiences.",
    category: "UX / UI",
  },
  {
    number: "02",
    title: "Prompt systems",
    description:
      "Study prompt structures, instruction design, context, and repeatable interaction methods.",
    category: "PROMPT DESIGN",
  },
  {
    number: "03",
    title: "Intelligence workflows",
    description:
      "Map human-led workflows, decision points, and opportunities for responsible automation.",
    category: "WORKFLOWS",
  },
  {
    number: "04",
    title: "UX / UI research",
    description:
      "Investigate usability, information architecture, accessibility, and human-centered design.",
    category: "RESEARCH",
  },
  {
    number: "05",
    title: "Future AI capabilities",
    description:
      "Define research directions and interface foundations for capabilities that may be developed later.",
    category: "FUTURE RESEARCH",
  },
];

export default function AILaboratoryPage() {
  return (
    <main className={styles.aiPage}>
      <div className={styles.ambient} aria-hidden="true" />

      <div className={styles.container}>
        <header className={styles.topbar}>
          <Link href="/" className={styles.brand} aria-label="KIMGENIUS home">
            <span className={styles.brandMark}>KG</span>
            <span className={styles.brandName}>KIMGENIUS</span>
          </Link>

          <span className={styles.systemCode}>RESEARCH DIVISION / 05</span>
        </header>

        <section className={styles.hero} aria-labelledby="lab-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              XYZ / KIMGENIUS <span>—</span> SYSTEM 05
            </p>

            <h1 id="lab-title" className={styles.title}>
              AI / UX-UI
              <span>LABORATORY</span>
            </h1>

            <p className={styles.intro}>
              An experimental intelligence environment for interface design,
              prompt systems, structured workflows, and future AI research.
            </p>

            <div className={styles.heroMeta}>
              <span className={styles.metaLine} />
              <span>RESEARCH · DESIGN · EXPERIMENTATION</span>
            </div>
          </div>

          <aside className={styles.heroIndex} aria-label="Laboratory identity">
            <div className={styles.indexOrb} aria-hidden="true">
              <span>AI</span>
            </div>
            <p className={styles.indexLabel}>LAB INDEX</p>
            <p className={styles.indexValue}>05<span> / XYZ</span></p>
            <p className={styles.indexNote}>
              An evolving research space for human-centered intelligence.
            </p>
          </aside>
        </section>

        <section className={styles.statusGrid} aria-label="Laboratory overview">
          <article className={styles.statusCard}>
            <div className={styles.cardTopline}>
              <span className={styles.cardLabel}>LAB STATUS</span>
              <span className={styles.statusIndicator}>
                <span aria-hidden="true" />
                IN DEVELOPMENT
              </span>
            </div>
            <h2>RESEARCH FOUNDATION</h2>
            <p>
              The laboratory is being developed as a dedicated space for
              interface intelligence, experimentation, and structured research.
            </p>
          </article>

          <article className={styles.statusCard}>
            <div className={styles.cardTopline}>
              <span className={styles.cardLabel}>CURRENT PHASE</span>
              <span className={styles.phaseCode}>PHASE 01</span>
            </div>
            <h2>INTERFACE INTELLIGENCE</h2>
            <p>
              Current work focuses on intelligent interfaces, prompt design,
              human-centered workflows, and the foundations for future research.
            </p>
          </article>
        </section>

        <section className={styles.research} aria-labelledby="research-title">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>THE RESEARCH FRAMEWORK</p>
              <h2 id="research-title">ACTIVE RESEARCH AREAS</h2>
            </div>
            <p className={styles.sectionAside}>
              FIVE DIRECTIONS
              <span>ONE EXPERIMENTAL ENVIRONMENT</span>
            </p>
          </div>

          <div className={styles.researchGrid}>
            {researchAreas.map((area) => (
              <article className={styles.researchCard} key={area.number}>
                <div className={styles.researchCardTop}>
                  <span className={styles.researchNumber}>{area.number}</span>
                  <span className={styles.researchCategory}>{area.category}</span>
                </div>
                <h3>{area.title}</h3>
                <p>{area.description}</p>
                <span className={styles.cardAccent} aria-hidden="true" />
              </article>
            ))}
          </div>
        </section>

        <section className={styles.direction} aria-label="Research principles">
          <p className={styles.directionLabel}>RESEARCH PRINCIPLE</p>
          <p className={styles.directionStatement}>
            HUMAN INTENT <span>→</span> INTERFACE DESIGN <span>→</span> INTELLIGENT WORKFLOWS
          </p>
          <p className={styles.directionNote}>
            Research-led. Human-centered. Built with deliberate boundaries.
          </p>
        </section>

        <footer className={styles.footer}>
          <Link href="/" className={styles.footerLink}>XYZ CORE</Link>
          <Link href="/portfolio" className={styles.footerLink}>PORTFOLIO</Link>
          <Link href="/weather" className={styles.footerLink}>WEATHER</Link>
          <Link href="/data-intelligence" className={styles.footerLink}>
            DATA INTELLIGENCE
          </Link>
          <span className={styles.footerNote}>XYZ / SYSTEM 05</span>
        </footer>
      </div>

      <Link
        href="/portfolio"
        className={styles.backToPortfolio}
        aria-label="Back to portfolio"
      >
        <span aria-hidden="true">←</span>
        BACK TO PORTFOLIO
      </Link>
    </main>
  );
}