import type { Metadata } from "next";
import Image from "next/image";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  CodeXml,
  Download,
  FileText,
  FolderGit2,
  Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const resume = "/Aman-Meenia-Resume.pdf";
// Regenerate this preview from the PDF whenever the resume changes.
const resumePreview = "/Aman-Meenia-Resume-preview.webp";

export const metadata: Metadata = {
  title: "Resume",
  description: "View or download Aman Meenia’s one-page resume — experience, projects, and technical skills.",
  alternates: { canonical: "/resume" },
};

const facts = [
  { label: "Role", value: "Software Developer" },
  { label: "Based in", value: "Jammu, India" },
  { label: "Focus", value: "Full-stack web applications" },
  { label: "Education", value: "B.Tech CSE, GCET Jammu" },
];

const contents = [
  {
    title: "Experience",
    detail: "Sportzzbook · AviSoft",
    icon: BriefcaseBusiness,
  },
  {
    title: "Projects",
    detail: "LogicLab · Bookify · ChatSphere",
    icon: FolderGit2,
  },
  {
    title: "Technical skills",
    detail: "TypeScript · React · Node.js · AWS",
    icon: CodeXml,
  },
  {
    title: "Achievements",
    detail: "Google Kick Start · LeetCode",
    icon: Trophy,
  },
];

export default function ResumePage() {
  return (
    <>
      <header className="resume-heading">
        <div className="resume-heading-top">
          <p className="eyebrow role-label"><span aria-hidden />Curriculum vitae</p>
          <p className="resume-format">PDF · One page</p>
        </div>
        <h1>Resume</h1>
        <p className="resume-lede">
          The whole story, kept to a single page: where I’ve worked, what I’ve built,
          and the tools I reach for.
        </p>
      </header>

      <div className="resume-layout">
        <figure className="resume-sheet">
          <a
            className="resume-sheet-page"
            href={resume}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open Aman Meenia’s resume PDF in a new tab"
          >
            <Image
              src={resumePreview}
              alt="Preview of Aman Meenia’s one-page resume"
              width={1236}
              height={1600}
              sizes="(max-width: 900px) 100vw, 640px"
              preload
              unoptimized
            />
            <span className="resume-sheet-open" aria-hidden>
              <ArrowUpRight size={16} />
            </span>
          </a>
          <figcaption className="resume-sheet-caption">
            <span className="resume-sheet-file">
              <FileText size={14} aria-hidden />Aman-Meenia-Resume.pdf
            </span>
            <span className="resume-sheet-meta">PDF · 125 KB · 1 page</span>
          </figcaption>
        </figure>

        <aside className="resume-aside" aria-label="Resume details and actions">
          <section className="resume-panel resume-download-panel">
            <h2 className="resume-kicker">Take it with you</h2>
            <p className="resume-download-copy">
              Keep a copy for your records, or open the PDF in a new tab to read it
              in full.
            </p>
            <div className="resume-actions">
              <Button asChild>
                <a href={resume} download>
                  <Download aria-hidden />Download PDF
                </a>
              </Button>
              <Button asChild variant="outline">
                <a href={resume} target="_blank" rel="noopener noreferrer">
                  Open in new tab<ArrowUpRight aria-hidden />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </Button>
            </div>
          </section>

          <section className="resume-panel" aria-labelledby="resume-facts">
            <h2 id="resume-facts" className="resume-kicker">At a glance</h2>
            <dl className="resume-facts">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="resume-panel" aria-labelledby="resume-inside">
            <h2 id="resume-inside" className="resume-kicker">Inside</h2>
            <ul className="resume-contents">
              {contents.map(({ title, detail, icon: Icon }) => (
                <li key={title}>
                  <span className="resume-content-icon"><Icon size={15} aria-hidden /></span>
                  <span>
                    <strong>{title}</strong>
                    <small>{detail}</small>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
