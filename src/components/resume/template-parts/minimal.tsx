import { resumeFontStyle } from "@/lib/fonts";
import { resumeLabels } from "@/lib/language";
import { hasVisibleSection, isSectionVisible } from "@/lib/layout";
import { accentStyle } from "@/lib/theme";
import { type Resume } from "@/lib/types";
import { FULL_KEYS, SANS_STACK, OrderedSections, range, contactItems, ResumeLink, SkillText, ContactLink, EducationDetails, visibleCustomSections, customSectionTitle, CustomItems, ResumePhoto, Bullets, PageBreakMarker, SalaryRange } from "./shared";

/* ------------------------------------------------------------------ */

function MinimalSectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-2 break-after-avoid text-[9.5px] font-semibold tracking-[0.26em] resume-ink">
      {children}
    </h2>
  );
}

export function MinimalTemplate({ resume }: { resume: Resume }) {
  const customSections = visibleCustomSections(resume);
  const L = resumeLabels(resume.language);
  const contact = contactItems(resume);

  return (
    <article
      className="resume-paper bg-white text-zinc-800"
      style={{
        padding: "15mm 16mm",
        fontFamily: SANS_STACK,
        ...resumeFontStyle(resume.font),
        ...accentStyle(resume.theme.accent),
      }}
    >
      <header>
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <h1 className="text-[31px] font-semibold leading-none tracking-tight text-zinc-900">
              {resume.basic.name || "你的姓名"}
            </h1>
            <p className="resume-ink mt-2.5 text-[12.5px] font-medium">
              {resume.basic.headline || "求职头衔"}
            </p>
          </div>
          <ResumePhoto
            src={resume.basic.photo}
            className="h-[22mm] w-[22mm] rounded-full ring-1 ring-zinc-200"
          />
        </div>
        {contact.length > 0 ? (
          <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9.5px] leading-[1.7] text-zinc-500">
            {contact.map((item, index) => (
              <span key={item.key} className="flex items-center gap-2">
                {index > 0 ? (
                  <span aria-hidden="true" className="text-zinc-300">
                    ·
                  </span>
                ) : null}
                <ContactLink item={item} />
              </span>
            ))}
          </p>
        ) : null}
      </header>

      <div className="mt-5 border-t border-zinc-300" />

      <OrderedSections resume={resume} keys={FULL_KEYS}>
        {resume.basic.summary ? (
          <section data-section="summary" className="mt-4">
            <MinimalSectionTitle>{L.summary}</MinimalSectionTitle>
            <p className="text-[11px] leading-[1.8] text-zinc-600">
              {resume.basic.summary}
            </p>
          </section>
        ) : null}

        {resume.experiences.length > 0 ? (
          <section data-section="experience" className="mt-4">
            <MinimalSectionTitle>{L.experience}</MinimalSectionTitle>
            <div className="space-y-3">
              {resume.experiences.map((item, index) => (
                <div
                  key={item.id}
                  className={`break-inside-avoid ${
                    index > 0 && item.pageBreakBefore ? "print:break-before-page" : ""
                  }`}
                >
                  <PageBreakMarker before={index > 0 && item.pageBreakBefore} label={L.pageBreak} />
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-[11.5px] leading-snug">
                      <span className="font-semibold text-zinc-900">
                        {item.role || "职位"}
                      </span>
                      {item.company ? (
                        <span className="text-zinc-500"> · {item.company}</span>
                      ) : null}
                    </p>
                    <span className="shrink-0 text-[9.5px] tabular-nums text-zinc-500">
                      {range(item.start, item.end)}
                    </span>
                  </div>
                  <Bullets
                    text={item.description}
                    className="mt-1 text-[10.5px] leading-[1.8] text-zinc-600"
                  />
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {resume.projects.length > 0 ? (
          <section data-section="projects" className="mt-4">
            <MinimalSectionTitle>{L.projects}</MinimalSectionTitle>
            <div className="space-y-3">
              {resume.projects.map((item, index) => (
                <div
                  key={item.id}
                  className={`break-inside-avoid ${
                    index > 0 && item.pageBreakBefore ? "print:break-before-page" : ""
                  }`}
                >
                  <PageBreakMarker before={index > 0 && item.pageBreakBefore} label={L.pageBreak} />
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-[11.5px] leading-snug">
                      <span className="font-semibold text-zinc-900">
                        {item.name || "项目名称"}
                      </span>
                      {item.role ? (
                        <span className="text-zinc-500"> · {item.role}</span>
                      ) : null}
                    </p>
                    {item.link || item.start || item.end ? (
                      <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                        {range(item.start, item.end) ? (
                          <span className="text-[9px] tabular-nums text-zinc-500">
                            {range(item.start, item.end)}
                          </span>
                        ) : null}
                        {item.link ? (
                          <span className="max-w-[50mm] break-all text-[9px] text-zinc-500">
                            <ResumeLink value={item.link} />
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <Bullets
                    text={item.description}
                    className="mt-1 text-[10.5px] leading-[1.8] text-zinc-600"
                  />
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {customSections.map((section) => (
          <section key={section.id} data-section="custom" className="mt-4">
            <MinimalSectionTitle>
              {customSectionTitle(section)}
            </MinimalSectionTitle>
            <CustomItems
              section={section}
              titleClassName="text-[11px] leading-snug"
              subtitleClassName="text-zinc-500"
              dateClassName="text-[9px] text-zinc-500"
              bodyClassName="mt-0.5 text-[10.5px] leading-[1.8] text-zinc-600"
              linkClassName="mt-0.5 text-[9px] text-zinc-500"
            />
          </section>
        ))}

        {resume.educations.length > 0 ? (
          <section data-section="education" className="mt-4">
            <MinimalSectionTitle>{L.education}</MinimalSectionTitle>
            <div className="space-y-2">
              {resume.educations.map((item) => (
                <div key={item.id} className="break-inside-avoid">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-[11px] text-zinc-700">
                      <span className="font-semibold text-zinc-900">
                        {item.school || "学校名称"}
                      </span>
                      {[item.major, item.degree].filter(Boolean).length > 0 ? (
                        <span className="text-zinc-500">
                          {" · "}
                          {[item.major, item.degree].filter(Boolean).join(" · ")}
                        </span>
                      ) : null}
                    </p>
                    <span className="shrink-0 text-[9.5px] tabular-nums text-zinc-500">
                      {range(item.start, item.end)}
                    </span>
                  </div>
                  <EducationDetails
                    item={item}
                    labels={L}
                    className="mt-0.5 text-[9.5px] leading-[1.7] text-zinc-500"
                  />
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {resume.skills.length > 0 ? (
          <section data-section="skills" className="mt-4">
            <MinimalSectionTitle>{L.skillsProfessional}</MinimalSectionTitle>
            <SkillText
              resume={resume}
              separator=" · "
              className="text-[10.5px] leading-[1.8] text-zinc-600"
              titleClassName="font-semibold text-zinc-700"
            />
          </section>
        ) : null}

        {isSectionVisible(resume, "intent") ? (
          <section data-section="intent" className="mt-4">
            <MinimalSectionTitle>{L.intent}</MinimalSectionTitle>
            <p className="text-[10.5px] leading-[1.8] text-zinc-600">
              {[
                resume.intent.targetRole,
                resume.intent.targetCity,
                resume.intent.jobType,
                resume.intent.experience,
              ]
                .filter(Boolean)
                .join(" · ")}
              {resume.intent.salaryMin || resume.intent.salaryMax ? (
                <>
                  {" · "}
                  <SalaryRange resume={resume} /> / {L.month}
                </>
              ) : null}
            </p>
          </section>
        ) : null}
      </OrderedSections>

      {!hasVisibleSection(resume, FULL_KEYS) ? (
        <p className="py-10 text-center text-[12px] text-zinc-300">
          {L.emptyPreview}
        </p>
      ) : null}
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* 学术模板：居中抬头、双线分隔，适合科研 / 教育背景                     */
