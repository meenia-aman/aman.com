import type { Metadata } from "next";
import { ArrowUpRight, Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";

const resume = "/Aman-Meenia-Resume.pdf";

export const metadata: Metadata = {
  title: "Resume",
  description: "View or download Aman Meenia’s resume.",
  alternates: { canonical: "/resume" },
};

export default function ResumePage() {
  return (
    <>
      <header className="page-heading">
        <h1>Resume</h1>
      </header>

      <section className="resume-card" aria-labelledby="resume-document">
        <span className="project-icon"><FileText size={19} aria-hidden /></span>
        <div className="resume-document">
          <h2 id="resume-document">Aman Meenia</h2>
          <p className="muted">PDF document</p>
        </div>
        <div className="resume-actions">
          <Button asChild>
            <a href={resume} download><Download aria-hidden />Download PDF</a>
          </Button>
          <Button asChild variant="outline">
            <a href={resume} target="_blank" rel="noopener noreferrer">
              Open PDF<ArrowUpRight aria-hidden /><span className="sr-only"> (opens in a new tab)</span>
            </a>
          </Button>
        </div>
        <iframe className="resume-preview" src={`${resume}#view=FitH`} title="Aman Meenia’s resume" />
      </section>
    </>
  );
}
