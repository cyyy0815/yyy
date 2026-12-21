import { resumeFontStyle } from "@/lib/fonts";
import { resumeLabels } from "@/lib/language";
import { isSectionVisible } from "@/lib/layout";
import { accentStyle } from "@/lib/theme";
import { type Resume } from "@/lib/types";
import { FLOW_KEYS, FOOTER_KEYS, SANS_STACK, OrderedSections, range, contactItems, ResumeLink, SkillChips, ContactLink, EducationDetails, visibleCustomSections, customSectionTitle, CustomItems, ResumePhoto, Bullets, PageBreakMarker, AccentSectionTitle } from "./shared";

/* ------------------------------------------------------------------ */

export function TimelineTemplate({ resume }: { resume: Resume }) {
  const customSections = visibleCustomSections(resume);
  const L = resumeLabels(resume.language);
  const contact = contactItems(resume);

  return (
    <article
      className="resume-paper bg-white px-[15mm] py-[13mm] text-zinc-800"
      style={{
        fontFamily: SANS_STACK,
        ...resumeFontStyle(resume.font),
        ...accentStyle(resume.theme.accent),
      }}
    >
      <header className="flex items-end justify-between gap-6 border-b-2 border-zinc-900 pb-4">
        <div className="min-w-0">
          <h1 className="text-[29px] font-semibold leading-none tracking-tight text-zinc-900">
            {resume.basic.name || "你的姓名"}
          </h1>
          <p className="resume-ink mt-2 text-[12px] font-medium">
            {resume.basic.headline || "求职头衔"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-5">
          <div className="space-y-0.5 text-right text-[9.5px] leading-[1.6] text-zinc-500">
            {contact.map((item) => (
              <div key={item.key} className="break-all">
                <ContactLink item={item} />
              </div>
            ))}
          </div>
          <ResumePhoto
            src={resume.basic.photo}
            className="h-[22mm] w-[22mm] rounded-full ring-2 ring-zinc-100"
          />
        </div>
      </header>

      <OrderedSections resume={resume} keys={FLOW_KEYS}>
      {resume.basic.summary ? (
        <section data-section="summary" className="mt-5">
          <AccentSectionTitle>{L.summary}</AccentSectionTitle>
          <p className="text-[11.5px] leading-[1.75] text-zinc-600">
            {resume.basic.summary}
          </p>
        </section>
      ) : null}

      {resume.experiences.length > 0 ? (
        <section data-section="experience" className="mt-5">
          <AccentSectionTitle className="mb-2.5">{L.experience}</AccentSectionTitle>
          <div className="space-y-3.5">
            {resume.experiences.map((item, index) => (
              <div
                key={item.id}
                className={`relative break-inside-avoid pl-5 ${
                  index > 0 && item.pageBreakBefore ? "print:break-before-page" : ""
                }`}
              >
                <PageBreakMarker before={index > 0 && item.pageBreakBefore} label={L.pageBreak} />
                <span className="resume-dot absolute left-0 top-[5px] h-[7px] w-[7px] rounded-full ring-2 ring-white" />
                {index < resume.experiences.length - 1 ? (
                  <span className="resume-timeline-line absolute left-[3px] top-[16px] h-[calc(100%_+_14px)] w-px" />
                ) : null}
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[12px] leading-snug">
                    <span className="font-semibold text-zinc-900">
                      {item.role || "职位"}
                    </span>
                    {item.company ? (
                      <span className="text-zinc-600"> · {item.company}</span>
                    ) : null}
                  </p>
                  <span className="shrink-0 text-[9.5px] tabular-nums text-zinc-500">
                    {range(item.start, item.end)}
                  </span>
                </div>
                <Bullets
                  text={item.description}
                  className="mt-1.5 text-[11px] leading-[1.7] text-zinc-600"
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {resume.projects.length > 0 ? (
        <section data-section="projects" className="mt-5">
          <AccentSectionTitle className="mb-2.5">{L.projects}</AccentSectionTitle>
          <div className="space-y-3">
            {resume.projects.map((item, index) => (
              <div
                key={item.id}
                className={`relative break-inside-avoid pl-5 ${
                  index > 0 && item.pageBreakBefore ? "print:break-before-page" : ""
                }`}
              >
                <PageBreakMarker before={index > 0 && item.pageBreakBefore} label={L.pageBreak} />
                <span className="resume-dot absolute left-0 top-[5px] h-[7px] w-[7px] rounded-full ring-2 ring-white" />
                {index < resume.projects.length - 1 ? (
                  <span className="resume-timeline-line absolute left-[3px] top-[16px] h-[calc(100%_+_12px)] w-px" />
                ) : null}
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[12px] leading-snug">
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
                <p className="mt-1 text-[11px] leading-[1.7] text-zinc-600">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {customSections.map((section) => (
        <section key={section.id} data-section="custom" className="mt-5">
          <AccentSectionTitle className="mb-2.5">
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

      {isSectionVisible(resume, "education") ||
      isSectionVisible(resume, "skills") ? (
        <div className="mt-5 grid grid-cols-[1.35fr_1fr] gap-x-8">
          <OrderedSections resume={resume} keys={FOOTER_KEYS}>
          {resume.educations.length > 0 ? (
            <section data-section="education">
              <AccentSectionTitle>{L.education}</AccentSectionTitle>
              <div className="space-y-2">
                {resume.educations.map((item) => (
                  <div key={item.id} className="break-inside-avoid">
                    <p className="text-[10.5px] text-zinc-700">
                      <span className="font-semibold text-zinc-900">
                        {item.school || "学校名称"}
                      </span>
                      {[item.major, item.degree].filter(Boolean).length > 0 ? (
                        <span className="text-zinc-500">
                          {" ｜ "}
                          {[item.major, item.degree].filter(Boolean).join(" · ")}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-[9px] tabular-nums text-zinc-500">
                      {range(item.start, item.end)}
                    </p>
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
            <section data-section="skills">
              <AccentSectionTitle>{L.skillsProfessional}</AccentSectionTitle>
              <SkillChips
                resume={resume}
                chipClassName="resume-soft rounded px-1.5 py-0.5 text-[9.5px] leading-[1.5] text-zinc-600"
                titleClassName="mb-0.5 text-[9px] font-medium text-zinc-500"
              />
            </section>
          ) : null}
          </OrderedSections>
        </div>
      ) : null}
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* 极简模板：单栏留白，弱化装饰                                           */
