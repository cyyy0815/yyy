import { resumeFontStyle } from "@/lib/fonts";
import { resumeLabels } from "@/lib/language";
import { accentStyle } from "@/lib/theme";
import { type Resume } from "@/lib/types";
import { CLASSIC_KEYS, SERIF_STACK, OrderedSections, range, contactItems, ResumeLink, SkillText, ContactLink, EducationDetails, visibleCustomSections, customSectionTitle, CustomItems, ResumePhoto, Bullets, PageBreakMarker } from "./shared";

/* ------------------------------------------------------------------ */

function ClassicSectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-2.5 flex items-center gap-3 break-after-avoid">
      <span className="resume-ink text-[11.5px] font-semibold tracking-[0.22em]">
        {children}
      </span>
      <span className="h-px flex-1 bg-zinc-300" />
    </h2>
  );
}

export function ClassicTemplate({ resume }: { resume: Resume }) {
  const customSections = visibleCustomSections(resume);
  const L = resumeLabels(resume.language);
  const contact = contactItems(resume);

  return (
    <article
      className="resume-paper bg-white text-zinc-800"
      style={{
        padding: "16mm",
        fontFamily: SERIF_STACK,
        ...resumeFontStyle(resume.font),
        ...accentStyle(resume.theme.accent),
      }}
    >
      <header className="border-b border-zinc-300 pb-4">
        <div className="flex items-center gap-5">
          {resume.basic.photo ? (
            <span aria-hidden="true" className="w-[24mm] shrink-0" />
          ) : null}
          <div className="min-w-0 flex-1 text-center">
            <h1 className="text-[28px] font-semibold tracking-[0.12em] text-zinc-900">
              {resume.basic.name || "你的姓名"}
            </h1>
            <p className="mt-1 text-[12px] tracking-[0.16em] text-zinc-600">
              {resume.basic.headline || "求职头衔"}
            </p>
            {contact.length > 0 ? (
              <p className="mt-2.5 text-[9.5px] leading-relaxed tracking-wide text-zinc-500">
                {contact.map((item, index) => (
                  <span key={item.key}>
                    {index > 0 ? "   ｜   " : ""}
                    <ContactLink item={item} />
                  </span>
                ))}
              </p>
            ) : null}
          </div>
          <ResumePhoto
            src={resume.basic.photo}
            className="h-[24mm] w-[24mm] rounded-sm ring-1 ring-zinc-200"
          />
        </div>
      </header>

      <OrderedSections resume={resume} keys={CLASSIC_KEYS}>
      {resume.basic.summary ? (
        <section data-section="summary" className="mt-5">
          <ClassicSectionTitle>{L.summary}</ClassicSectionTitle>
          <p className="text-[11px] leading-[1.8] text-zinc-600">
            {resume.basic.summary}
          </p>
        </section>
      ) : null}

      {resume.experiences.length > 0 ? (
        <section data-section="experience" className="mt-5">
          <ClassicSectionTitle>{L.experience}</ClassicSectionTitle>
          <div className="space-y-4">
            {resume.experiences.map((item, index) => (
              <div
                key={item.id}
                className={`break-inside-avoid ${
                  index > 0 && item.pageBreakBefore ? "print:break-before-page" : ""
                }`}
              >
                <PageBreakMarker before={index > 0 && item.pageBreakBefore} label={L.pageBreak} />
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-[11.5px]">
                    <span className="font-semibold text-zinc-900">
                      {item.company || "公司名称"}
                    </span>
                    {item.role ? (
                      <span className="text-zinc-600"> / {item.role}</span>
                    ) : null}
                  </p>
                  <span className="shrink-0 text-[9.5px] tabular-nums text-zinc-500">
                    {range(item.start, item.end)}
                  </span>
                </div>
                <Bullets
                  text={item.description}
                  className="mt-1.5 text-[10.5px] leading-[1.8] text-zinc-600"
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {resume.projects.length > 0 ? (
        <section data-section="projects" className="mt-5">
          <ClassicSectionTitle>{L.projects}</ClassicSectionTitle>
          <div className="space-y-3.5">
            {resume.projects.map((item, index) => (
              <div
                key={item.id}
                className={`break-inside-avoid ${
                  index > 0 && item.pageBreakBefore ? "print:break-before-page" : ""
                }`}
              >
                <PageBreakMarker before={index > 0 && item.pageBreakBefore} label={L.pageBreak} />
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-[11.5px]">
                    <span className="font-semibold text-zinc-900">
                      {item.name || "项目名称"}
                    </span>
                    {item.role ? (
                      <span className="text-zinc-600"> / {item.role}</span>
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
                <p className="mt-1 text-[10.5px] leading-[1.8] text-zinc-600">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {customSections.map((section) => (
        <section key={section.id} data-section="custom" className="mt-5">
          <ClassicSectionTitle>
            {customSectionTitle(section)}
          </ClassicSectionTitle>
          <CustomItems
            section={section}
            titleClassName="text-[11.5px] leading-snug"
            subtitleClassName="text-zinc-600"
            dateClassName="text-[9.5px] text-zinc-500"
            bodyClassName="mt-1 text-[10.5px] leading-[1.8] text-zinc-600"
            linkClassName="mt-0.5 text-[9px] text-zinc-500"
            gapClassName="space-y-3"
          />
        </section>
      ))}

      {resume.educations.length > 0 ? (
        <section data-section="education" className="mt-5">
          <ClassicSectionTitle>{L.education}</ClassicSectionTitle>
          <div className="space-y-2">
            {resume.educations.map((item) => (
              <div key={item.id} className="break-inside-avoid">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-[11px] text-zinc-700">
                    <span className="font-semibold text-zinc-900">
                      {item.school || "学校名称"}
                    </span>
                    <span className="text-zinc-500">
                      {[item.major, item.degree].filter(Boolean).length > 0
                        ? ` ｜ ${[item.major, item.degree].filter(Boolean).join(" · ")}`
                        : ""}
                    </span>
                  </p>
                  <span className="shrink-0 text-[9.5px] tabular-nums text-zinc-500">
                    {range(item.start, item.end)}
                  </span>
                </div>
                <EducationDetails
                  item={item}
                  labels={L}
                  className="mt-0.5 text-[9.5px] leading-[1.65] text-zinc-500"
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {resume.skills.length > 0 ? (
        <section data-section="skills" className="mt-5">
          <ClassicSectionTitle>{L.skillsProfessional}</ClassicSectionTitle>
          <SkillText
            resume={resume}
            separator="、"
            className="text-[10.5px] leading-[1.8] text-zinc-600"
            titleClassName="font-semibold text-zinc-700"
          />
        </section>
      ) : null}
      </OrderedSections>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* 紧凑模板：信息密度优先                                               */
