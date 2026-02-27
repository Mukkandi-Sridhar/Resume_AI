"use client";

import { motion } from "framer-motion";
import { TypingText } from "@/components/TypingText";
import { useResumeStore } from "@/stores/useResumeStore";

type SectionProps = {
  title: string;
  id: string;
  highlight: boolean;
  children: React.ReactNode;
};

function SectionBlock({ title, id, highlight, children }: SectionProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
      className={`mb-7 rounded-xl p-4 transition-colors duration-500 ${highlight ? "bg-brand/5 ring-1 ring-brand/20 shadow-sm" : ""}`}
      id={id}
    >
      <h3 className="mb-2 border-b border-slate-200 pb-1.5 font-display text-sm font-semibold uppercase tracking-wide text-slate-700">
        {title}
      </h3>
      {children}
    </motion.section>
  );
}

export function LiveResumeDocument() {
  const { resume, updatedSection } = useResumeStore();

  return (
    <div className="h-full overflow-y-auto bg-[#F8FAFC] p-6 md:p-10">
      <div className="paper-page mx-auto min-h-full w-full max-w-[860px] bg-white p-10 md:p-14 font-sans text-[#0f172a]">
        {(resume.contact.full_name || resume.contact.email || resume.contact.linkedin || resume.contact.github || resume.contact.location) ? (
          <header className={`mb-8 border-b border-slate-300 pb-3 ${updatedSection === "contact" ? "animate-sectionFlash" : ""}`}>
            {resume.contact.full_name ? (
              <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
                <TypingText text={resume.contact.full_name} speed={10} />
              </h1>
            ) : null}
            <p className="mt-2 text-xs text-slate-700">
              <TypingText
                text={[
                  resume.contact.email,
                  resume.contact.linkedin,
                  resume.contact.github,
                  resume.contact.location
                ]
                  .filter(Boolean)
                  .join("  |  ")}
                speed={5}
              />
            </p>
          </header>
        ) : null}

        {resume.summary.trim() ? (
          <SectionBlock title="Professional Summary" id="summary" highlight={updatedSection === "summary"}>
            <p className="text-[13.5px] leading-relaxed text-ink">
              <TypingText text={resume.summary} speed={4} />
            </p>
          </SectionBlock>
        ) : null}

        {resume.experience.length ? (
          <SectionBlock title="Experience" id="experience" highlight={updatedSection === "experience"}>
            <div className="space-y-4">
              {resume.experience.map((item) => (
                <article key={item.id} className="text-sm">
                  <h4 className="font-semibold text-ink text-[14px]">
                    <TypingText
                      text={[item.title, item.company].filter(Boolean).join(" - ") || "Experience"}
                      speed={5}
                    />
                  </h4>
                  {(item.start_date || item.end_date || item.location) ? (
                    <p className="mt-1 text-xs text-slate-600">
                      <TypingText text={[item.start_date, item.end_date].filter(Boolean).join(" - ") + (item.location ? ` | ${item.location}` : "")} speed={5} />
                    </p>
                  ) : null}
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] text-slate-700 leading-relaxed">
                    {item.bullets.map((bullet, index) => (
                      <li key={`${item.id}-${index}`}>
                        <TypingText text={bullet} speed={3} />
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </SectionBlock>
        ) : null}

        {resume.projects.length ? (
          <SectionBlock title="Projects" id="projects" highlight={updatedSection === "projects"}>
            <div className="space-y-4">
              {resume.projects.map((project) => (
                <article key={project.id} className="text-sm">
                  <h4 className="font-semibold text-ink text-[14px]">
                    <TypingText text={project.name} speed={5} />
                  </h4>
                  {project.bullets.length ? (
                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] text-slate-700 leading-relaxed">
                      {project.bullets.map((bullet, index) => (
                        <li key={`${project.id}-${index}`}>
                          <TypingText text={bullet} speed={3} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-[13.5px] text-slate-700 leading-relaxed">
                      <TypingText text={project.solution} speed={3} />
                    </p>
                  )}
                </article>
              ))}
            </div>
          </SectionBlock>
        ) : null}

        {resume.education.length ? (
          <SectionBlock title="Education" id="education" highlight={updatedSection === "education"}>
            <div className="space-y-4">
              {resume.education.map((item) => (
                <article key={item.id} className="text-sm">
                  <h4 className="font-semibold text-ink text-[14px]">
                    <TypingText
                      text={[item.degree, item.field].filter(Boolean).join(", ") || item.degree || "Education"}
                      speed={5}
                    />
                  </h4>
                  <p className="text-slate-700 text-[13.5px]">
                    <TypingText text={item.institution} speed={5} />
                  </p>
                  {item.details.length ? (
                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] text-slate-700 leading-relaxed">
                      {item.details.map((detail, index) => (
                        <li key={`${item.id}-${index}`}>
                          <TypingText text={detail} speed={3} />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </article>
              ))}
            </div>
          </SectionBlock>
        ) : null}

        {resume.certifications.length ? (
          <SectionBlock title="Certifications" id="certifications" highlight={updatedSection === "certifications"}>
            <div className="space-y-3 text-sm">
              {resume.certifications.map((item) => (
                <article key={item.id}>
                  <h4 className="font-semibold text-ink text-[14px]">
                    <TypingText text={item.name} speed={5} />
                  </h4>
                  {(item.issuer || item.year) ? <p className="text-[13.5px] text-slate-600 mt-0.5">{[item.issuer, item.year].filter(Boolean).join(" | ")}</p> : null}
                </article>
              ))}
            </div>
          </SectionBlock>
        ) : null}

        {resume.involvement.length ? (
          <SectionBlock title="Involvement" id="involvement" highlight={updatedSection === "involvement"}>
            <div className="space-y-4 text-sm">
              {resume.involvement.map((item) => (
                <article key={item.id}>
                  <h4 className="font-semibold text-ink text-[14px]">
                    <TypingText text={[item.role, item.organization].filter(Boolean).join(" - ")} speed={5} />
                  </h4>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] text-slate-700 leading-relaxed">
                    {item.bullets.map((bullet, index) => (
                      <li key={`${item.id}-${index}`}>
                        <TypingText text={bullet} speed={3} />
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </SectionBlock>
        ) : null}

        {resume.skills.length ? (
          <SectionBlock title="Skills" id="skills" highlight={updatedSection === "skills"}>
            <p className="text-[13.5px] text-slate-800 leading-relaxed">
              <TypingText text={resume.skills.join(", ")} speed={4} />
            </p>
          </SectionBlock>
        ) : null}
      </div>
    </div>
  );
}

