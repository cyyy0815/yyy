import { resumeFontStyle } from "@/lib/fonts";
import { resumeLabels } from "@/lib/language";
import { hasVisibleSection, isSectionVisible } from "@/lib/layout";
import { accentStyle } from "@/lib/theme";
import { type Resume } from "@/lib/types";
import { FULL_KEYS, SANS_STACK, OrderedSections, range, contactItems, ResumeLink, SkillChips, ContactLink, EducationDetails, visibleCustomSections, customSectionTitle, CustomItems, ResumePhoto, Bullets, PageBreakMarker, SalaryRange } from "./shared";

/* ------------------------------------------------------------------ */

function CardSectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-2 flex break-after-avoid items-center gap-2 text-[9.5px] font-semibold tracking-[0.18em] resume-ink">
      <span className="resume-soft rounded px-1.5 py-1">{children}</span>
    </h2>
  );
}

export function CardTemplate({ resume }: { resume: Resume }) {
  const customSections = visibleCustomSections(resume);
  const L = resumeLabels(resume.language);
  const contact = contactItems(resume);

  return (
    <article
      className="resume-paper bg-white text-zinc-800"
      style={{
        padding: "10mm",
        fontFamily: SANS_STACK,
        ...resumeFontStyle(resume.font),
        ...accentStyle(resume.theme.accent),
      }}
    >
      <header className="resume-soft rounded-2xl border border-black/[0.06] p-5">
        <div className="flex items-start justify-between gap-5">
          <div className="min-w-0">
            <h1 className="text-[27px] font-bold leading-none tracking-tight text-zinc-900">
              {resume.basic.name || "你的姓名"}
            </h1>
            <p className="resume-ink mt-2 text-[11.5px] font-medium">
              {resume.basic.headline || "求职头衔"}
            </p>
          </div>
          <div className="flex shrink-0 items-start gap-3">
            <div className="max-w-[62mm] text-right text-[9px] leading-[1.6] text-zinc-500">
              {contact.map((item) => (
                <p key={item.key} className="break-all">
                  <ContactLink item={item} />
                </p>
              ))}
            </div>
            <ResumePhoto
              src={resume.basic.photo}
              className="h-[20mm] w-[20mm] rounded-lg ring-1 ring-black/10"
            />
          </div>
        </div>
      </header>

      <div className="mt-3 space-y-3">
        <OrderedSections resume={resume} keys={FULL_KEYS}>
          {resume.basic.summary ? (
            <section
              data-section="summary"
              className="rounded-xl border border-zinc-200 bg-white p-4"
            >
              <CardSectionTitle>{L.summary}</CardSectionTitle>
              <p className="text-[10.5px] leading-[1.75] text-zinc-600">
                {resume.basic.summary}
              </p>
            </section>
          ) : null}

          {resume.experiences.length > 0 ? (
            <section
              data-section="experience"
              className="rounded-xl border border-zinc-200 bg-white p-4"
            >
              <CardSectionTitle>{L.experience}</CardSectionTitle>
              <div className="space-y-3">
                {resume.experiences.map((item, index) => (
                  <div
                    key={item.id}
                    className={`break-inside-avoid ${
                      index > 0 && item.pageBreakBefore
                        ? "print:break-before-page"
                        : ""
                    }`}
                  >
                    <PageBreakMarker before={index > 0 && item.pageBreakBefore} label={L.pageBreak} />
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-[10.8px] leading-snug">
                        <span className="font-semibold text-zinc-900">
                          {item.role || "职位"}
                        </span>
                        {item.company ? (
                          <span className="text-zinc-500"> · {item.company}</span>
                        ) : null}
                      </p>
                      <span className="shrink-0 text-[9px] tabular-nums text-zinc-500">
                        {range(item.start, item.end)}
                      </span>
                    </div>
                    <Bullets
                      text={item.description}
                      className="mt-1 text-[10px] leading-[1.7] text-zinc-600"
                    />
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {resume.projects.length > 0 ? (
            <section
              data-section="projects"
              className="rounded-xl border border-zinc-200 bg-white p-4"
            >
              <CardSectionTitle>{L.projects}</CardSectionTitle>
              <div className="space-y-2.5">
                {resume.projects.map((item, index) => (
                  <div
                    key={item.id}
                    className={`break-inside-avoid ${
                      index > 0 && item.pageBreakBefore
                        ? "print:break-before-page"
                        : ""
                    }`}
                  >
                    <PageBreakMarker before={index > 0 && item.pageBreakBefore} label={L.pageBreak} />
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-[10.8px] leading-snug">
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
                            <span className="text-[8.5px] tabular-nums text-zinc-500">
                              {range(item.start, item.end)}
                            </span>
                          ) : null}
                          {item.link ? (
                            <span className="max-w-[45mm] break-all text-[8.5px] text-zinc-500">
                              <ResumeLink value={item.link} />
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <Bullets
                      text={item.description}
                      className="mt-0.5 text-[10px] leading-[1.7] text-zinc-600"
                    />
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {customSections.map((section) => (
            <section
              key={section.id}
              data-section="custom"
              className="rounded-xl border border-zinc-200 bg-white p-4"
            >
              <CardSectionTitle>{customSectionTitle(section)}</CardSectionTitle>
              <CustomItems
                section={section}
                titleClassName="text-[10.8px] leading-snug"
                subtitleClassName="text-zinc-500"
                dateClassName="text-[8.5px] text-zinc-500"
                bodyClassName="mt-0.5 text-[10px] leading-[1.7] text-zinc-600"
                linkClassName="mt-0.5 text-[8.5px] text-zinc-500"
                gapClassName="space-y-2"
              />
            </section>
          ))}

          {resume.educations.length > 0 ? (
            <section
              data-section="education"
              className="rounded-xl border border-zinc-200 bg-white p-4"
            >
              <CardSectionTitle>{L.education}</CardSectionTitle>
              <div className="space-y-1.5">
                {resume.educations.map((item) => (
                  <div key={item.id} className="break-inside-avoid">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-[10.5px] text-zinc-700">
                        <span className="font-semibold text-zinc-900">
                          {item.school || "学校名称"}
                        </span>
                        <span className="text-zinc-500">
                          {[item.major, item.degree].filter(Boolean).length > 0
                            ? ` · ${[item.major, item.degree]
                                .filter(Boolean)
                                .join(" · ")}`
                            : ""}
                        </span>
                      </p>
                      <span className="shrink-0 text-[9px] tabular-nums text-zinc-500">
                        {range(item.start, item.end)}
                      </span>
                    </div>
                    <EducationDetails
                      item={item}
                      labels={L}
                      className="mt-0.5 text-[9px] leading-[1.6] text-zinc-500"
                    />
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {resume.skills.length > 0 ? (
            <section
              data-section="skills"
              className="rounded-xl border border-zinc-200 bg-white p-4"
            >
              <CardSectionTitle>{L.skillsProfessional}</CardSectionTitle>
              <SkillChips
                resume={resume}
                chipClassName="resume-soft rounded px-1.5 py-0.5 text-[9.5px] leading-[1.5] text-zinc-700"
                titleClassName="mb-1 text-[8.5px] font-medium tracking-wide text-zinc-500"
              />
            </section>
          ) : null}

          {isSectionVisible(resume, "intent") ? (
            <section
              data-section="intent"
              className="rounded-xl border border-zinc-200 bg-white p-4"
            >
              <CardSectionTitle>{L.intent}</CardSectionTitle>
              <p className="text-[10px] leading-[1.7] text-zinc-600">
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
      </div>

      {!hasVisibleSection(resume, FULL_KEYS) ? (
        <p className="py-10 text-center text-[12px] text-zinc-300">
          {L.emptyPreview}
        </p>
      ) : null}
    </article>
  );
}
