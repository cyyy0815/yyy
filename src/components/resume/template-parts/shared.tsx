/**
 * 八套简历模板共用的渲染组件与小工具。
 * 每个模板拆在 template-parts/<id>.tsx 里按需加载，这里只放跨模板复用的部分。
 */
import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { resumeLabels, type ResumeLabels } from "@/lib/language";
import { customItemHasContent, isResumeSectionKey, resolveSectionLayout } from "@/lib/layout";
import { displayUrl, toSafeHref } from "@/lib/links";
import { formatSkill, groupSkills, hasSkillDetails, skillGroupKey } from "@/lib/skills";
import { type CustomSection, type Education, type Resume, type ResumeSectionKey } from "@/lib/types";

export const FLOW_KEYS = ["summary", "experience", "projects", "custom"] as const;
export const CLASSIC_KEYS = [
  "summary",
  "experience",
  "projects",
  "custom",
  "education",
  "skills",
] as const;
export const ASIDE_KEYS = ["intent", "skills", "education"] as const;
export const FOOTER_KEYS = ["education", "skills"] as const;
export const FULL_KEYS = [
  "summary",
  "experience",
  "projects",
  "custom",
  "education",
  "skills",
  "intent",
] as const;
export const SERIF_STACK =
  'var(--resume-font-body, Georgia, "Songti SC", "SimSun", "Noto Serif SC", serif)';
export const SANS_STACK = "var(--resume-font-body, var(--font-sans))";

export type SectionEntry = {
  node: React.ReactElement<{ "data-section"?: unknown }>;
  key: ResumeSectionKey;
  index: number;
  rank: number;
};

/**
 * 保留各模板原有的 JSX 分块，只按布局重排与隐藏。
 * 返回 Fragment 而不是新容器，避免破坏 aside 的 space-y 与打印分页。
 */
export function OrderedSections({
  resume,
  keys,
  children,
}: {
  resume: Resume;
  keys: readonly ResumeSectionKey[];
  children: ReactNode;
}) {
  const layout = resolveSectionLayout(resume);
  const entries: SectionEntry[] = [];
  Children.toArray(children).forEach((node, index) => {
    if (!isValidElement<{ "data-section"?: unknown }>(node)) return;
    const key = node.props["data-section"];
    if (!isResumeSectionKey(key) || !keys.includes(key)) return;
    if (layout.hidden.includes(key)) return;
    const found = layout.order.indexOf(key);
    entries.push({
      node,
      key,
      index,
      rank: found < 0 ? layout.order.length : found,
    });
  });
  entries.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return (
    <>
      {entries.map((entry) => (
        <Fragment key={`${entry.key}-${entry.index}`}>
          {entry.node}
        </Fragment>
      ))}
    </>
  );
}

export function range(start: string, end: string): string {
  return [start, end].filter(Boolean).join(" – ");
}

export type ContactItem = { key: string; label: string; href: string | null };

export function contactItems(resume: Resume): ContactItem[] {
  return [
    { key: "phone", label: resume.basic.phone.trim(), href: null },
    { key: "email", label: resume.basic.email.trim(), href: null },
    { key: "city", label: resume.basic.city.trim(), href: null },
    {
      key: "website",
      label: displayUrl(resume.basic.website),
      href: toSafeHref(resume.basic.website),
    },
    {
      key: "github",
      label: displayUrl(resume.basic.github),
      href: toSafeHref(resume.basic.github),
    },
  ].filter((item) => item.label.length > 0);
}

/** 网站 / GitHub / 项目 / 自定义板块链接：安全地址渲染 <a>，非法地址只显示文本。 */
export function ResumeLink({
  value,
  className = "",
}: {
  value: string;
  className?: string;
}) {
  const href = toSafeHref(value);
  const label = displayUrl(value);
  if (!href) return <span className={className}>{label}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className={`${className} underline decoration-current/40 underline-offset-2 hover:opacity-75`}
    >
      {label}
    </a>
  );
}

/** 纯文本模板：没有分组/熟练度时保持旧的单行展示；有则按组分行。 */
export function SkillText({
  resume,
  separator,
  className,
  titleClassName = "",
}: {
  resume: Resume;
  separator: string;
  className: string;
  titleClassName?: string;
}) {
  const labels = resumeLabels(resume.language);
  if (!hasSkillDetails(resume)) {
    return <p className={className}>{resume.skills.join(separator)}</p>;
  }
  return (
    <div className={className}>
      {groupSkills(resume).map((group) => (
        <p key={skillGroupKey(group)}>
          {group.title ? (
            <span className={titleClassName}>
              {group.title}
              {labels.colon}
            </span>
          ) : null}
          {group.skills
            .map((entry) => formatSkill(entry, resume.language))
            .join(separator)}
        </p>
      ))}
    </div>
  );
}

/** 标签模板：有分组时按组显示，没有时沿用原来的扁平标签。 */
export function SkillChips({
  resume,
  chipClassName,
  titleClassName = "",
}: {
  resume: Resume;
  chipClassName: string;
  titleClassName?: string;
}) {
  if (!hasSkillDetails(resume)) {
    return (
      <div className="flex flex-wrap gap-1">
        {resume.skills.map((skill) => (
          <span key={skill} className={chipClassName}>
            {skill}
          </span>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      {groupSkills(resume).map((group) => (
        <div key={skillGroupKey(group)}>
          {group.title ? <p className={titleClassName}>{group.title}</p> : null}
          <div className="flex flex-wrap gap-1">
            {group.skills.map((entry) => (
              <span key={entry.name} className={chipClassName}>
                {formatSkill(entry, resume.language)}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ContactLink({ item }: { item: ContactItem }) {
  if (!item.href) return <>{item.label}</>;
  return (
    <a
      href={item.href}
      target="_blank"
      rel="noreferrer noopener"
      className="underline decoration-current/40 underline-offset-2 hover:opacity-75"
    >
      {item.label}
    </a>
  );
}

/** GPA / 排名 / 主修课程 / 荣誉，只有填写时才输出。 */
export function EducationDetails({
  item,
  labels,
  className = "",
}: {
  item: Education;
  labels: ResumeLabels;
  className?: string;
}) {
  const meta = [
    item.gpa ? `GPA ${item.gpa}` : "",
    item.ranking ? `${labels.rank} ${item.ranking}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  if (!meta && !item.courses && !item.honors) return null;
  return (
    <div className={`space-y-0.5 ${className}`}>
      {meta ? <p>{meta}</p> : null}
      {item.courses ? (
        <p>
          {labels.courses}
          {labels.colon}
          {item.courses}
        </p>
      ) : null}
      {item.honors ? (
        <p>
          {labels.honors}
          {labels.colon}
          {item.honors}
        </p>
      ) : null}
    </div>
  );
}

/** 只渲染显示中且有内容的板块，空条目留给表单继续编辑。 */
export function visibleCustomSections(resume: Resume): CustomSection[] {
  return resume.customSections.filter(
    (section) => section.visible && section.items.some(customItemHasContent),
  );
}

export function customSectionTitle(section: CustomSection): string {
  return section.title.trim() || "其他信息";
}

export function CustomItems({
  section,
  titleClassName,
  subtitleClassName,
  dateClassName,
  bodyClassName,
  linkClassName,
  gapClassName = "space-y-3",
}: {
  section: CustomSection;
  titleClassName: string;
  subtitleClassName: string;
  dateClassName: string;
  bodyClassName: string;
  linkClassName: string;
  gapClassName?: string;
}) {
  const items = section.items.filter(customItemHasContent);
  if (items.length === 0) return null;

  return (
    <div className={gapClassName}>
      {items.map((item) => {
        const description = item.description.trim();
        const multiline = /\r?\n/.test(description);
        return (
          <div key={item.id} className="break-inside-avoid">
            {item.title || item.subtitle || item.date ? (
              <div className="flex items-baseline justify-between gap-3">
                <p className={titleClassName}>
                  {item.title ? (
                    <span className="font-semibold text-zinc-900">
                      {item.title}
                    </span>
                  ) : null}
                  {item.subtitle ? (
                    <span className={subtitleClassName}>
                      {item.title ? " · " : ""}
                      {item.subtitle}
                    </span>
                  ) : null}
                </p>
                {item.date ? (
                  <span className={`shrink-0 tabular-nums ${dateClassName}`}>
                    {item.date}
                  </span>
                ) : null}
              </div>
            ) : null}
            {description ? (
              multiline ? (
                <Bullets text={description} className={bodyClassName} />
              ) : (
                <p className={bodyClassName}>{description}</p>
              )
            ) : null}
            {item.link ? (
              <p className={linkClassName}>
                <ResumeLink value={item.link} />
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** 证件照统一走 object-cover，避免不同尺寸的原图撑破版式。 */
export function ResumePhoto({
  src,
  className = "",
}: {
  src: string;
  className?: string;
}) {
  if (!src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      draggable={false}
      data-resume-photo="true"
      className={`shrink-0 object-cover ${className}`}
    />
  );
}

export function Bullets({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•·]\s*/, "").trim())
    .filter(Boolean);

  if (lines.length === 0) return null;

  return (
    <ul className={`space-y-[2px] ${className}`}>
      {lines.map((line, index) => (
        <li key={index} className="flex gap-1.5">
          <span className="resume-dot mt-[0.62em] h-[3px] w-[3px] shrink-0 rounded-full opacity-60" />
          <span>{line}</span>
        </li>
      ))}
    </ul>
  );
}

/** 手动分页符：屏幕预览显示虚线，打印时隐藏并让条目从新页开始。 */
export function PageBreakMarker({
  before,
  label = "分页",
}: {
  before?: boolean;
  label?: string;
}) {
  if (!before) return null;
  return (
    <div className="print-hide mb-1.5 flex items-center gap-2 text-[8px] tracking-[0.18em] text-zinc-300">
      <span className="h-px flex-1 border-t border-dashed border-zinc-200" />
      {label}
      <span className="h-px flex-1 border-t border-dashed border-zinc-200" />
    </div>
  );
}

export function ContactList({
  resume,
  className = "",
}: {
  resume: Resume;
  className?: string;
}) {
  return (
    <div className={className}>
      {contactItems(resume).map((item) => (
        <div key={item.key}>
          <ContactLink item={item} />
        </div>
      ))}
    </div>
  );
}

export function SalaryRange({ resume }: { resume: Resume }) {
  const { salaryMin, salaryMax } = resume.intent;
  if (!salaryMin && !salaryMax) return null;
  return (
    <span>
      {salaryMin || "?"}
      {salaryMax ? `–${salaryMax}` : ""}K
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* 现代模板：主栏 + 右侧信息栏                                           */

export function AccentSectionTitle({
  children,
  className = "mb-2",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h2
      className={`flex items-center gap-2 break-after-avoid text-[10px] font-semibold tracking-[0.18em] resume-ink ${className}`}
    >
      {children}
      <span className="h-px flex-1 resume-rule" />
    </h2>
  );
}
