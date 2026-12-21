import { resumeFontStyle } from "@/lib/fonts";
import { resumeLabels } from "@/lib/language";
import { isSectionVisible } from "@/lib/layout";
import { accentStyle } from "@/lib/theme";
import { type Resume } from "@/lib/types";
import { FLOW_KEYS, FOOTER_KEYS, SANS_STACK, OrderedSections, range, contactItems, ResumeLink, SkillText, ContactLink, EducationDetails, visibleCustomSections, customSectionTitle, CustomItems, ResumePhoto, Bullets, PageBreakMarker } from "./shared";

/* ------------------------------------------------------------------ */

function CompactSectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-1.5 flex items-center gap-1.5 break-after-avoid text-[10px] font-bold tracking-[0.14em] text-zinc-900">
      <span className="resume-accent-bg h-2.5 w-[3px] rounded-sm" />
      {children}
    </h2>
  );
}

export function CompactTemplate({ resume }: { resume: Resume }) {
  const customSections = visibleCustomSections(resume);
  const L = resumeLabels(resume.language);
  const contact = contactItems(resume);

  return (
    <article
      className="resume-paper bg-white text-zinc-800"
      style={{
        padding: "12mm",
        fontFamily: SANS_STACK,
        fontSize: "10.5px",
        ...resumeFontStyle(resume.font),
        ...accentStyle(resume.theme.accent),
      }}
    >
      <header className="flex items-start justify-between gap-5 border-b border-zinc-800 pb-3">
        <div>
          <h1 className="text-[23px] font-bold leading-none tracking-tight text-zinc-900">
            {resume.basic.name || "你的姓名"}
          </h1>
          <p className="resume-ink mt-1.5 text-[11px] font-medium">
            {resume.basic.headline || "求职头衔"}
          </p>
        </div>
        <div className="flex shrink-0 items-start gap-3">
          <div className="max-w-[82mm] text-right text-[9px] leading-[1.6] text-zinc-500">
            {contact.map((item, index) => (
              <span key={item.key}>
                {index > 0 ? "  ·  " : ""}
                <ContactLink item={item} />
              </span>
            ))}
          </div>
          <ResumePhoto
            src={resume.basic.photo}
            className="h-[18mm] w-[18mm] rounded-md ring-1 ring-zinc-200"
          />
        </div>
      </header>

      <OrderedSections resume={resume} keys={FLOW_KEYS}>
      {resume.basic.summary ? (
        <section data-section="summary" className="mt-3">
          <CompactSectionTitle>{L.summary}</CompactSectionTitle>
          <p className="text-[10px] leading-[1.65] text-zinc-600">
            {resume.basic.summary}
          </p>
        </section>
      ) : null}

      {resume.experiences.length > 0 ? (
        <section data-section="experience" className="mt-3">
          <CompactSectionTitle>{L.experience}</CompactSectionTitle>
          <div className="space-y-2.5">
            {resume.experiences.map((item, index) => (
              <div
                key={item.id}
                className={`break-inside-avoid ${
                  index > 0 && item.pageBreakBefore ? "print:break-before-page" : ""
                }`}
              >
                <PageBreakMarker before={index > 0 && item.pageBreakBefore} label={L.pageBreak} />
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[10.5px]">
                    <span className="font-semibold text-zinc-900">
                      {item.company || "公司名称"}
                    </span>
                    {item.role ? (
                      <span className="text-zinc-600"> ｜ {item.role}</span>
                    ) : null}
                  </p>
                  <span className="shrink-0 text-[9px] tabular-nums text-zinc-500">
                    {range(item.start, item.end)}
                  </span>
                </div>
                <Bullets
                  text={item.description}
                  className="mt-1 text-[9.5px] leading-[1.65] text-zinc-600"
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {resume.projects.length > 0 ? (
        <section data-section="projects" className="mt-3">
          <CompactSectionTitle>{L.projects}</CompactSectionTitle>
          <div className="space-y-2">
            {resume.projects.map((item, index) => (
              <div
                key={item.id}
                className={`break-inside-avoid ${
                  index > 0 && item.pageBreakBefore ? "print:break-before-page" : ""
                }`}
              >
                <PageBreakMarker before={index > 0 && item.pageBreakBefore} label={L.pageBreak} />
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[10.5px]">
                    <span className="font-semibold text-zinc-900">
                      {item.name || "项目名称"}
                    </span>
                    {item.role ? (
                      <span className="text-zinc-500"> ｜ {item.role}</span>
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
                <p className="mt-0.5 text-[9.5px] leading-[1.65] text-zinc-600">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {customSections.map((section) => (
        <section key={section.id} data-section="custom" className="mt-3">
          <CompactSectionTitle>
            {customSectionTitle(section)}
          </CompactSectionTitle>
          <CustomItems
            section={section}
            titleClassName="text-[10.5px] leading-snug"
            subtitleClassName="text-zinc-500"
            dateClassName="text-[8.5px] text-zinc-500"
            bodyClassName="mt-0.5 text-[9.5px] leading-[1.65] text-zinc-600"
            linkClassName="mt-0.5 text-[8.5px] text-zinc-500"
            gapClassName="space-y-2"
          />
        </section>
      ))}
      </OrderedSections>

      {isSectionVisible(resume, "education") ||
      isSectionVisible(resume, "skills") ? (
      <div className="mt-3 grid grid-cols-[1fr_1fr] gap-x-6">
        <OrderedSections resume={resume} keys={FOOTER_KEYS}>
        {resume.educations.length > 0 ? (
          <section data-section="education">
            <CompactSectionTitle>{L.education}</CompactSectionTitle>
            <div className="space-y-1">
              {resume.educations.map((item) => (
                <div key={item.id} className="break-inside-avoid">
                  <p className="text-[10px] font-medium text-zinc-800">
                    {item.school || "学校名称"}
                    <span className="ml-1 font-normal text-zinc-500">
                      {range(item.start, item.end)}
                    </span>
                  </p>
                  <p className="text-[9px] text-zinc-500">
                    {[item.major, item.degree].filter(Boolean).join(" · ")}
                  </p>
                  <EducationDetails
                    item={item}
                    labels={L}
                    className="text-[8.5px] leading-[1.5] text-zinc-500"
                  />
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {resume.skills.length > 0 ? (
          <section data-section="skills">
            <CompactSectionTitle>{L.skillsProfessional}</CompactSectionTitle>
            <SkillText
              resume={resume}
              separator=" · "
              className="text-[9.5px] leading-[1.7] text-zinc-600"
              titleClassName="font-semibold text-zinc-700"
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
/* 侧栏模板：左侧深色信息栏 + 右侧主栏                                   */
