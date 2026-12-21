import { resumeFontStyle } from "@/lib/fonts";
import { resumeLabels } from "@/lib/language";
import { hasVisibleSection, isSectionVisible } from "@/lib/layout";
import { accentStyle } from "@/lib/theme";
import { type Resume } from "@/lib/types";
import { FLOW_KEYS, ASIDE_KEYS, SANS_STACK, OrderedSections, range, ResumeLink, SkillChips, EducationDetails, visibleCustomSections, customSectionTitle, CustomItems, ResumePhoto, Bullets, PageBreakMarker, ContactList, SalaryRange, AccentSectionTitle } from "./shared";

/* ------------------------------------------------------------------ */

export function ModernTemplate({ resume }: { resume: Resume }) {
  const customSections = visibleCustomSections(resume);
  const L = resumeLabels(resume.language);
  const hasAside = hasVisibleSection(resume, ASIDE_KEYS);

  return (
    <article
      className="resume-paper bg-white text-zinc-800"
      style={{
        padding: "14mm",
        fontFamily: SANS_STACK,
        ...resumeFontStyle(resume.font),
        ...accentStyle(resume.theme.accent),
      }}
    >
      <header className="flex items-start justify-between gap-6 border-b-2 border-zinc-900 pb-5">
        <div className="min-w-0">
          <h1 className="text-[30px] font-semibold leading-none tracking-tight text-zinc-900">
            {resume.basic.name || "你的姓名"}
          </h1>
          <p className="resume-ink mt-2 text-[13px] font-medium">
            {resume.basic.headline || "求职头衔"}
          </p>
        </div>
        <div className="flex shrink-0 items-start gap-4">
          <ContactList
            resume={resume}
            className="space-y-0.5 text-right text-[10.5px] leading-[1.6] text-zinc-500"
          />
          <ResumePhoto
            src={resume.basic.photo}
            className="h-[24mm] w-[24mm] rounded-xl ring-1 ring-zinc-200"
          />
        </div>
      </header>

      <div
        className={`resume-columns mt-6 grid gap-8 ${
          hasAside ? "resume-aside-grid grid-cols-[1fr_56mm]" : "grid-cols-1"
        }`}
      >
        {hasAside ? (
          <aside className="col-start-2 row-start-1 space-y-5 border-l border-zinc-200 pl-6">
            {isSectionVisible(resume, "intent") ? (
              <section>
                <AccentSectionTitle>{L.intent}</AccentSectionTitle>
                <div className="space-y-1 text-[10.5px] leading-[1.6] text-zinc-600">
                  {resume.intent.targetRole ? (
                    <p className="text-[11.5px] font-medium text-zinc-800">
                      {resume.intent.targetRole}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-x-2 text-zinc-500">
                    {resume.intent.targetCity ? (
                      <span>{resume.intent.targetCity}</span>
                    ) : null}
                    {resume.intent.jobType ? <span>{resume.intent.jobType}</span> : null}
                    {resume.intent.experience ? (
                      <span>{resume.intent.experience}</span>
                    ) : null}
                    <SalaryRange resume={resume} />
                  </div>
                </div>
              </section>
            ) : null}

            {isSectionVisible(resume, "skills") ? (
              <section>
                <AccentSectionTitle>{L.skills}</AccentSectionTitle>
                <SkillChips
                  resume={resume}
                  chipClassName="resume-soft rounded px-1.5 py-0.5 text-[9.5px] leading-[1.5] text-zinc-600"
                  titleClassName="mb-0.5 text-[9px] font-medium text-zinc-500"
                />
              </section>
            ) : null}

            {isSectionVisible(resume, "education") ? (
              <section>
                <AccentSectionTitle>{L.education}</AccentSectionTitle>
                <div className="space-y-2.5">
                  {resume.educations.map((item) => (
                    <div key={item.id} className="break-inside-avoid">
                      <p className="text-[11px] font-medium leading-snug text-zinc-800">
                        {item.school || "学校名称"}
                      </p>
                      <p className="text-[10px] leading-[1.6] text-zinc-500">
                        {[item.major, item.degree].filter(Boolean).join(" · ")}
                      </p>
                      <p className="text-[9.5px] tabular-nums text-zinc-500">
                        {range(item.start, item.end)}
                      </p>
                      <EducationDetails
                        item={item}
                        labels={L}
                        className="pt-0.5 text-[9px] leading-[1.55] text-zinc-500"
                      />
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </aside>
        ) : null}

        <div className="resume-main col-start-1 row-start-1 min-w-0">
          <OrderedSections resume={resume} keys={FLOW_KEYS}>
          {resume.basic.summary ? (
            <section data-section="summary" className="mb-5">
              <AccentSectionTitle>{L.summary}</AccentSectionTitle>
              <p className="text-[11.5px] leading-[1.75] text-zinc-600">
                {resume.basic.summary}
              </p>
            </section>
          ) : null}

          {resume.experiences.length > 0 ? (
            <section data-section="experience" className="mb-5">
              <AccentSectionTitle>{L.experience}</AccentSectionTitle>
              <div className="space-y-3.5">
                {resume.experiences.map((item, index) => (
                  <div
                    key={item.id}
                    className={`break-inside-avoid ${
                      index > 0 && item.pageBreakBefore ? "print:break-before-page" : ""
                    }`}
                  >
                    <PageBreakMarker before={index > 0 && item.pageBreakBefore} label={L.pageBreak} />
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-[12.5px] leading-snug">
                        <span className="font-semibold text-zinc-900">
                          {item.role || "职位"}
                        </span>
                        {item.company ? (
                          <span className="text-zinc-600"> · {item.company}</span>
                        ) : null}
                      </p>
                      <span className="shrink-0 text-[10px] tabular-nums text-zinc-500">
                        {range(item.start, item.end)}
                      </span>
                    </div>
                    <Bullets
                      text={item.description}
                      className="mt-1.5 text-[11.5px] leading-[1.7] text-zinc-600"
                    />
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {resume.projects.length > 0 ? (
            <section data-section="projects" className="mb-5">
              <AccentSectionTitle>{L.projects}</AccentSectionTitle>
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
                      <p className="text-[12.5px] leading-snug">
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
                            <span className="text-[9.5px] tabular-nums text-zinc-500">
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
                    <p className="mt-1 text-[11.5px] leading-[1.7] text-zinc-600">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {customSections.map((section) => (
            <section
              key={section.id}
              data-section="custom"
              className="mb-5"
            >
              <AccentSectionTitle>
                {customSectionTitle(section)}
              </AccentSectionTitle>
              <CustomItems
                section={section}
                titleClassName="text-[12px] leading-snug"
                subtitleClassName="text-zinc-500"
                dateClassName="text-[9.5px] text-zinc-500"
                bodyClassName="mt-1 text-[11px] leading-[1.7] text-zinc-600"
                linkClassName="mt-0.5 text-[9px] text-zinc-500"
              />
            </section>
          ))}
          </OrderedSections>

          {!hasVisibleSection(resume, FLOW_KEYS) ? (
            <p className="py-10 text-center text-[12px] text-zinc-300">
              {L.emptyPreview}
            </p>
          ) : null}
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* 经典模板：居中页眉 + 单栏                                             */
