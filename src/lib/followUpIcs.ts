import {
  applicationStatusLabel,
  normalizeApplicationDate,
  type JobApplication,
} from "./applications";

/**
 * 把投递看板里的「下一步日期」导出为 iCalendar（.ics）文件，
 * 方便导入系统日历做跟进提醒。已录用 / 未通过与没有合法日期的记录不会导出。
 */

export type FollowUpIcs = {
  content: string;
  count: number;
};

const encoder = new TextEncoder();

/** RFC 5545 文本转义：反斜杠、换行、逗号与分号。 */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

/** 按 UTF-8 字节折行，每行不超过 75 字节，续行以空格开头。 */
function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const chunks: string[] = [];
  let current = "";
  let bytes = 0;

  for (const char of line) {
    const size = encoder.encode(char).length;
    // 续行会多一个前导空格，因此后续块的最大长度略小
    const limit = chunks.length === 0 ? 75 : 74;
    if (bytes + size > limit && current) {
      chunks.push(current);
      current = char;
      bytes = size;
    } else {
      current += char;
      bytes += size;
    }
  }
  if (current) chunks.push(current);
  return chunks.map((chunk, index) => (index === 0 ? chunk : ` ${chunk}`)).join(
    "\r\n",
  );
}

function compactDate(date: string): string {
  return date.replace(/-/g, "");
}

function nextDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(year, month - 1, day + 1);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${next.getFullYear()}${pad(next.getMonth() + 1)}${pad(next.getDate())}`;
}

function utcStamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(
    date.getUTCDate(),
  )}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(
    date.getUTCSeconds(),
  )}Z`;
}

export function localDateStamp(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function eventSummary(application: JobApplication): string {
  const target = [application.company, application.role]
    .map((item) => item.trim())
    .filter(Boolean)
    .join(" · ");
  return `跟进投递：${target || "未命名投递"}`;
}

function eventDescription(application: JobApplication): string {
  const lines = [
    `状态：${applicationStatusLabel(application.status)}`,
    `投递日期：${application.appliedAt || "未填写"}`,
    application.applyUrl ? `岗位链接：${application.applyUrl}` : "",
    application.note ? `备注：${application.note}` : "",
  ].filter(Boolean);
  return lines.join("\n");
}

export function buildFollowUpIcs(
  applications: JobApplication[],
  now: Date = new Date(),
): FollowUpIcs | null {
  const events = applications
    .filter(
      (application) =>
        application.status !== "offer" && application.status !== "rejected",
    )
    .map((application) => ({
      application,
      date: normalizeApplicationDate(application.nextActionAt),
    }))
    .filter((item): item is { application: JobApplication; date: string } =>
      Boolean(item.date),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.application.updatedAt - b.application.updatedAt,
    );

  if (events.length === 0) return null;

  const stamp = utcStamp(now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Resume Workshop//Follow Up//ZH",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:简历工坊 · 投递跟进",
  ];

  for (const { application, date } of events) {
    const uid = `${application.id}`.replace(/[\r\n]/g, "").slice(0, 120);
    lines.push(
      "BEGIN:VEVENT",
      `UID:resume-workshop-${uid}@local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compactDate(date)}`,
      `DTEND;VALUE=DATE:${nextDate(date)}`,
      `SUMMARY:${escapeIcsText(eventSummary(application))}`,
      `DESCRIPTION:${escapeIcsText(eventDescription(application))}`,
      "BEGIN:VALARM",
      // 全天事件的 DTSTART 是当天 0 点：PT9H 即在当天上午 9 点提醒。
      "TRIGGER:PT9H",
      "ACTION:DISPLAY",
      "DESCRIPTION:跟进投递提醒",
      "END:VALARM",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return {
    content: `${lines.map(foldLine).join("\r\n")}\r\n`,
    count: events.length,
  };
}
