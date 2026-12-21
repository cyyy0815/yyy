import { resumeFontStyle } from "@/lib/fonts";
import { resumeLabels } from "@/lib/language";
import { hasVisibleSection, isSectionVisible } from "@/lib/layout";
import { accentStyle } from "@/lib/theme";
import { type Resume } from "@/lib/types";
import { FLOW_KEYS, SANS_STACK, OrderedSections, range, contactItems, ResumeLink, SkillChips, ContactLink, EducationDetails, visibleCustomSections, customSectionTitle, CustomItems, ResumePhoto, Bullets, PageBreakMarker, AccentSectionTitle } from "./shared";

/* ------------------------------------------------------------------ */

function SidebarHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-2 break-after-avoid border-b border-white/15 pb-1 text-[9px] font-semibold tracking-[0.2em] text-white/80">
      {children}
    </h2>
  );
}

export function SidebarTemplate({ resume }: { resume: Resume }) {
  const customSections = visibleCustomSections(resume);
  const L = resumeLabels(resume.language);
  const contact = contactItems(resume);

  return (
    <article
      className="resume-paper resume-paper-sidebar flex min-h-[289mm] bg-white text-zinc-800"
      style={{
        fontFamily: SANS_STACK,
        ...resumeFontStyle(resume.font),
        ...accentStyle(resume.theme.accent),
      }}
    >
      <aside className="resume-side w-[62mm] shrink-0 px-[8mm] py-[12mm]">
        <header>
          <ResumePhoto
            src={resume.basic.photo}
            className="mb-4 h-[30mm] w-[30mm] rounded-full ring-4 ring-white/10"
          />
          <h1 className="text-[26px] font-semibold leading-[1.15] tracking-tight text-white">
            {resume.basic.name || "你的姓名"}
          </h1>
          <p className="mt-1.5 text-[11.5px] font-medium text-white/70">
            {resume.basic.headline || "求职头衔"}
          </p>
        </header>

        {contact.length > 0 ? (
          <section className="mt-6">
            <SidebarHeading>{L.contact}</SidebarHeading>
            <div className="space-y-1 text-[9.5px] leading-[1.6] text-white/75">
              {contact.map((item) => (
                <p key={item.key} className="break-all">
                  <ContactLink item={item} />
                </p>
              ))}
            </div>
          </section>
        ) : null}

        {isSectionVisible(resume, "intent") ? (
          <section className="mt-5">
            <SidebarHeading>{L.intent}</SidebarHeading>
            <div className="space-y-1 text-[9.5px] leading-[1.6] text-white/75">
              {resume.intent.targetRole ? (
                <p className="text-[11px] font-medium text-white">
                  {resume.intent.targetRole}
                </p>
              ) : null}
              <p>
                {[
                  resume.intent.targetCity,
                  resume.intent.jobType,
                  resume.intent.experience,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {resume.intent.salaryMin || resume.intent.salaryMax ? (
                <p>
                  {resume.intent.salaryMin || "?"}
                  {resume.intent.salaryMax ? `–${resume.intent.salaryMax}` : ""}K /{" "}
                  {L.month}
                </p>
              ) : null}
            </div>
          </section>
        ) : null}

        {isSectionVisible(resume, "skills") ? (
          <section className="mt-5">
            <SidebarHeading>{L.skills}</SidebarHeading>
            <SkillChips
              resume={resume}
              chipClassName="rounded bg-white/10 px-1.5 py-0.5 text-[9px] leading-[1.5] text-white/80"
              titleClassName="mb-1 text-[8.5px] font-medium tracking-wide text-white/80"
            />
          </section>
        ) : null}

        {isSectionVisible(resume, "education") ? (
          <section className="mt-5">
            <SidebarHeading>{L.education}</SidebarHeading>
            <div className="space-y-2.5">
              {resume.educations.map((item) => (
                <div key={item.id} className="break-inside-avoid">
                  <p className="text-[10px] font-medium leading-snug text-white">
                    {item.school || "学校名称"}
                  </p>
                  <p className="text-[9px] leading-[1.6] text-white/75">
                    {[item.major, item.degree].filter(Boolean).join(" · ")}
                  </p>
                  <p className="text-[8.5px] tabular-nums text-white/80">
                    {range(item.start, item.end)}
                  </p>
                  <EducationDetails
                    item={item}
                    labels={L}
                    className="text-[8.5px] leading-[1.6] text-white/80"
                  />
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </aside>

      <div className="min-w-0 flex-1 px-[10mm] py-[12mm]">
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
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* 时间轴模板：单栏 + 经历时间线                                          */
