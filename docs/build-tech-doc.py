"""生成传智杯技术文档（DOCX），再由 LibreOffice Kit 导出 PDF。"""

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

BODY_FONT = "宋体"
HEAD_FONT = "微软雅黑"
MONO_FONT = "Consolas"
ACCENT = RGBColor(0x1D, 0x4E, 0xD8)
GRAY = RGBColor(0x60, 0x64, 0x6B)

document = Document()

# ---------- 页面与基础样式 ----------
section = document.sections[0]
section.page_width = Cm(21)
section.page_height = Cm(29.7)
section.top_margin = Cm(2.2)
section.bottom_margin = Cm(2.2)
section.left_margin = Cm(2.4)
section.right_margin = Cm(2.4)


def set_font(style, name, size, bold=False, color=None):
    style.font.name = name
    style.font.size = Pt(size)
    style.font.bold = bold
    if color is not None:
        style.font.color.rgb = color
    rpr = style.element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.append(rfonts)
    rfonts.set(qn("w:ascii"), name)
    rfonts.set(qn("w:hAnsi"), name)
    rfonts.set(qn("w:eastAsia"), name)


styles = document.styles
set_font(styles["Normal"], BODY_FONT, 10.5)
styles["Normal"].paragraph_format.line_spacing = 1.45
styles["Normal"].paragraph_format.space_after = Pt(4)

for name, size in (("Heading 1", 16), ("Heading 2", 13), ("Heading 3", 11.5)):
    set_font(styles[name], HEAD_FONT, size, bold=True, color=RGBColor(0x18, 0x18, 0x1B))
    styles[name].paragraph_format.space_before = Pt(14 if name == "Heading 1" else 10)
    styles[name].paragraph_format.space_after = Pt(6)


_number_state = {"n": 0}


def reset_numbering():
    _number_state["n"] = 0


def heading(text, level):
    reset_numbering()
    return document.add_heading(text, level)


def body(text, bold=False, color=None, size=10.5, indent=True):
    reset_numbering()
    paragraph = document.add_paragraph()
    paragraph.paragraph_format.first_line_indent = Cm(0.74) if indent else Cm(0)
    run = paragraph.add_run(text)
    run.font.size = Pt(size)
    run.font.bold = bold
    if color is not None:
        run.font.color.rgb = color
    return paragraph


def bullet(text, level=0):
    reset_numbering()
    paragraph = document.add_paragraph(style="List Bullet")
    paragraph.paragraph_format.left_indent = Cm(0.74 + level * 0.6)
    paragraph.paragraph_format.space_after = Pt(2)
    paragraph.add_run(text).font.size = Pt(10.5)
    return paragraph


def numbered(text):
    _number_state["n"] += 1
    paragraph = document.add_paragraph()
    paragraph.paragraph_format.left_indent = Cm(1.05)
    paragraph.paragraph_format.first_line_indent = Cm(-0.42)
    paragraph.paragraph_format.space_after = Pt(2)
    run = paragraph.add_run(f"{_number_state['n']}. {text}")
    run.font.size = Pt(10.5)
    return paragraph


def code_block(text):
    """单格表格 + 每行一个段落：比软换行更能保住缩进。"""
    reset_numbering()
    lines = text.strip("\n").split("\n")
    frame = document.add_table(rows=1, cols=1)
    frame.autofit = False
    cell = frame.rows[0].cells[0]
    cell.width = Cm(16.2)
    shading = OxmlElement("w:shd")
    shading.set(qn("w:val"), "clear")
    shading.set(qn("w:fill"), "F7F7F8")
    cell._tc.get_or_add_tcPr().append(shading)
    for index, line in enumerate(lines):
        paragraph = cell.paragraphs[0] if index == 0 else cell.add_paragraph()
        paragraph.paragraph_format.space_before = Pt(0)
        paragraph.paragraph_format.space_after = Pt(0)
        paragraph.paragraph_format.line_spacing = 1.05
        run = paragraph.add_run(line if line.strip() else " ")
        run.font.name = MONO_FONT
        run.font.size = Pt(8.2)
        run._element.rPr.rFonts.set(qn("w:eastAsia"), MONO_FONT)
    document.add_paragraph().paragraph_format.space_after = Pt(2)
    return frame


def set_table_widths(frame, widths):
    """python-docx 的 width 只在固定布局下生效，否则会被 LibreOffice 重算。"""
    frame.autofit = False
    tbl_pr = frame._tbl.tblPr
    layout = OxmlElement("w:tblLayout")
    layout.set(qn("w:type"), "fixed")
    tbl_pr.append(layout)
    for index, width in enumerate(widths):
        frame.columns[index].width = Cm(width)
        for row in frame.rows:
            row.cells[index].width = Cm(width)


def figure(path, caption, width=15.2):
    reset_numbering()
    paragraph = document.add_paragraph()
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.space_before = Pt(6)
    paragraph.paragraph_format.space_after = Pt(2)
    paragraph.add_run().add_picture(path, width=Cm(width))
    text_paragraph = document.add_paragraph()
    text_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    text_paragraph.paragraph_format.space_after = Pt(10)
    run = text_paragraph.add_run(caption)
    run.font.size = Pt(9)
    run.font.color.rgb = GRAY


def table(headers, rows, widths=None):
    reset_numbering()
    result = document.add_table(rows=1, cols=len(headers))
    result.style = "Table Grid"
    result.alignment = WD_TABLE_ALIGNMENT.CENTER
    header_cells = result.rows[0].cells
    for index, header in enumerate(headers):
        cell = header_cells[index]
        cell.text = ""
        paragraph = cell.paragraphs[0]
        run = paragraph.add_run(header)
        run.font.bold = True
        run.font.size = Pt(9.5)
        run.font.name = HEAD_FONT
        shading = OxmlElement("w:shd")
        shading.set(qn("w:val"), "clear")
        shading.set(qn("w:fill"), "F4F4F5")
        cell._tc.get_or_add_tcPr().append(shading)
    for row in rows:
        cells = result.add_row().cells
        for index, value in enumerate(row):
            cells[index].text = ""
            paragraph = cells[index].paragraphs[0]
            paragraph.paragraph_format.space_after = Pt(2)
            run = paragraph.add_run(str(value))
            run.font.size = Pt(9.5)
    if widths:
        set_table_widths(result, widths)
    document.add_paragraph().paragraph_format.space_after = Pt(2)
    return result


def add_page_number_footer():
    footer = section.footer
    paragraph = footer.paragraphs[0]
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = paragraph.add_run()
    for field in ("PAGE",):
        begin = OxmlElement("w:fldChar")
        begin.set(qn("w:fldCharType"), "begin")
        instr = OxmlElement("w:instrText")
        instr.text = f" {field} "
        separate = OxmlElement("w:fldChar")
        separate.set(qn("w:fldCharType"), "separate")
        end = OxmlElement("w:fldChar")
        end.set(qn("w:fldCharType"), "end")
        run._r.append(begin)
        run._r.append(instr)
        run._r.append(separate)
        run._r.append(end)
    run.font.size = Pt(9)
    run.font.color.rgb = GRAY


# ---------- 封面 ----------
title = document.add_paragraph()
title.alignment = WD_ALIGN_PARAGRAPH.CENTER
title.paragraph_format.space_before = Pt(120)
run = title.add_run("简历工坊")
run.font.name = HEAD_FONT
run.font.size = Pt(36)
run.font.bold = True
run._element.rPr.rFonts.set(qn("w:eastAsia"), HEAD_FONT)

subtitle = document.add_paragraph()
subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = subtitle.add_run("从「投什么」到「怎么投」的求职 Agent")
run.font.size = Pt(15)
run.font.color.rgb = ACCENT

document.add_paragraph()

meta = document.add_paragraph()
meta.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = meta.add_run("传智杯 · AI WEB 网页开发挑战赛 · 技术文档")
run.font.size = Pt(11.5)
run.font.color.rgb = GRAY

document.add_paragraph()
info = document.add_table(rows=9, cols=2)
info.alignment = WD_TABLE_ALIGNMENT.CENTER
info_rows = [
    ("竞赛名称", "2026第九届传智杯全国大学生数智创新与 AI 应用大赛"),
    ("参赛赛道", "AI WEB 网页开发挑战赛"),
    ("作品名称", "简历工坊 Resume Workshop"),
    ("团队", "offer加速器 · 团队编号 40292"),
    ("成员", "陈云（队长）、张雅轩、李子怡"),
    ("院校 / 组别", "商洛学院 · B组"),
    ("指导教师", "殷静蔚"),
    ("技术栈", "Next.js 16 / React 19 / TypeScript"),
    ("文档版本", "v1.1 · 2026-11-17"),
]
for index, (key, value) in enumerate(info_rows):
    info.rows[index].cells[0].text = ""
    info.rows[index].cells[1].text = ""
    kp = info.rows[index].cells[0].paragraphs[0]
    kr = kp.add_run(key)
    kr.font.size = Pt(10)
    kr.font.bold = True
    vp = info.rows[index].cells[1].paragraphs[0]
    vr = vp.add_run(value)
    vr.font.size = Pt(10)

set_table_widths(info, [3.4, 10.2])
document.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
add_page_number_footer()

# ---------- 目录 ----------
heading("目录", level=1)
for item in (
    "1  项目概述",
    "2  需求分析",
    "3  系统架构设计",
    "4  AI 技术方案",
    "5  核心功能实现",
    "6  测试与部署",
    "7  总结与展望",
    "附录 A  关键代码索引",
    "附录 B  环境变量与命令",
):
    paragraph = document.add_paragraph()
    paragraph.paragraph_format.space_after = Pt(5)
    paragraph.add_run(item).font.size = Pt(10.5)

document.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

# ---------- 1 项目概述 ----------
heading("1  项目概述", level=1)
heading("1.1  背景", level=2)
body(
    "求职是一个高度重复、又高度个体化的过程：同一份简历要投几十个岗位，每个岗位的要求都不一样；"
    "求职者既要判断「这个岗位值不值得投」，又要在投之前把简历调整到位，还要记录投了哪些、什么时候跟进。"
    "市面上的产品通常只解决其中一段——简历工具只做排版，招聘平台只做岗位分发，AI 写作工具只做润色，"
    "没有工具把「看懂岗位要求 → 判断匹配 → 定向修改 → 生成材料 → 记录投递」串成一条可解释的链路。"
)
body(
    "更现实的问题是：求职者往往不知道自己差在哪。「投了 50 份没有回音」的背后，"
    "可能是方向不对，也可能是简历里根本没有 JD 要的那几个词。这类判断需要把 JD 和简历放在一起看，"
    "而这正是大模型擅长、传统工具做不了的事。"
)

heading("1.2  问题定义", level=2)
body("我们把求职者在投递前的动作拆成三个断点，产品对应解决三点：", indent=True)
numbered("看不懂岗位：JD 写得很虚，「熟悉工程化」「有性能优化经验」到底指什么，求职者无法自行判断。")
numbered("改不动简历：知道要突出某段经历，但不知道怎么写才贴合这个岗位，于是选择不改。")
numbered("记不住投递：投过谁、投的哪版简历、什么时候该跟进，全靠脑子和备忘录。")

heading("1.3  产品定位与目标用户", level=2)
body(
    "简历工坊是一个「本地优先」的求职工作台：简历与投递记录全部保存在浏览器本地，"
    "服务端只承担 AI 代理的角色，不落库、不收集联系方式。目标用户是应届生与 1–5 年经验的转岗者——"
    "他们有明确的岗位方向，但没有成熟的求职方法论，也缺少简历优化的经验。"
)
body(
    "产品形态是一个 Web 应用，另附带「采集书签」：书签在招聘网站搜索结果页读取当前页已渲染的岗位卡片，"
    "把岗位名 / 公司 / 城市 / 薪资 / 标签 / 链接复制到剪贴板，用户回到应用粘贴预览后加入待投清单。"
    "书签不自动翻页、不后台抓取、不新开网页、不绕过验证码；旧版 Chrome 扩展保留在 extension/ 作为兼容路径。"
)

heading("1.4  与同类产品的差异", level=2)
table(
    ["维度", "常见简历工具", "招聘平台", "AI 写作工具", "简历工坊"],
    [
        ["岗位数据", "无", "平台自有", "无", "采集书签读当前页岗位"],
        ["匹配判断", "无", "平台黑盒推荐", "无", "可解释打分 + 缺口"],
        ["材料生成", "模板排版", "无", "单点润色", "Agent 五步生成（含自动投递）"],
        ["投递记录", "无", "平台内", "无", "本地清单 + 跟进"],
        ["数据归属", "云端账号", "平台", "云端", "浏览器本地"],
    ],
    widths=[2.0, 3.4, 3.0, 2.8, 4.4],
)

# ---------- 2 需求分析 ----------
heading("2  需求分析", level=1)
heading("2.1  用户画像与典型场景", level=2)
table(
    ["用户", "特征", "核心诉求", "对应能力"],
    [
        ["应届生", "项目少、无实习或只有一段", "不知道简历够不够格", "匹配评分 + 缺口提示 + 起草"],
        ["转岗者", "有经验但方向不对口", "如何把旧经历讲成新岗位要的样子", "按 JD 定向改写 + 事实核对"],
        ["海投者", "一次投几十个岗位", "批量管理、不漏跟进", "待投清单 + 批量导入 + 跟进日期"],
        ["谨慎型", "不愿上传简历到云端", "数据不出本机", "本地存储 + AI 只发必要字段"],
    ],
    widths=[2.2, 4.6, 5.4, 4.4],
)

heading("2.2  功能需求", level=2)
table(
    ["模块", "能力", "说明"],
    [
        ["简历编辑", "8 套模板、字体搭配、中英双语", "即时预览、撤销重做、多份简历隔离"],
        ["匹配引擎", "26 个岗位画像、核心要求分组", "给出分值构成与可点击的缺口"],
        ["待投清单", "批量导入 JD、按匹配度排序", "准备弹窗内完成材料与状态记录"],
        ["求职 Agent", "计划 → 执行 → 轨迹 → 自动投递", "两步本地、两步 AI 人工确认；自动投递默认只填表"],
        ["采集书签", "读取当前搜索页岗位、复制到剪贴板", "不自动翻页、不后台抓取、不新开网页"],
        ["导出交付", "PDF 打印、ATS 纯文本", "分页控制、关键词覆盖检查"],
    ],
    widths=[2.6, 6.4, 7.4],
)

heading("2.3  非功能需求", level=2)
bullet("隐私：简历默认不出本机；调用 AI 时只发送当前板块文本、岗位关键词与参考 JD，不发送姓名、电话、邮箱与整份简历。")
bullet("可用性：核心编辑与匹配功能不依赖网络与 API Key；未配置 Key 时给出配置指引而不是报错。")
bullet("性能：AI 输出采用流式渲染，首字延迟可控；页面为静态渲染 + 局部水合，离线可打开。")
bullet("可维护性：匹配规则、岗位画像、提示词与 UI 解耦，改规则不需要改组件；关键逻辑有单元测试与浏览器端回归。")

heading("2.4  边界与非目标", level=2)
body(
    "自动投递由浏览器扩展在本机发起、只处理用户确认过的单个岗位：默认只填写表单、不自动提交，"
    "需在确认面板勾选「自动点击提交」才会提交；遇到登录、验证码或未知必填项会暂停交给人工处理，"
    "且已投递的记录会被拦截以避免重复投递。采集书签只处理「用户当前打开的搜索结果页」，"
    "不自动翻页、不后台批量抓取，复制到剪贴板后由用户手动粘贴、预览、确认。"
    "此外不做账号体系、云同步与机器翻译——英文内容由用户填写，缺失时回退中文。"
)

# ---------- 3 系统架构 ----------
heading("3  系统架构设计", level=1)
heading("3.1  总体架构", level=2)
body(
    "系统分为四层，边界清晰：浏览器端应用层负责编辑、匹配与状态管理；服务端 AI 代理层只做"
    "「鉴权 → 限额 → 校验 → 转发 → 流式回传」；本地数据层用 localStorage 承担持久化；"
    "采集书签在招聘网站页面内执行，读取当前页岗位后复制到剪贴板，用户回到应用粘贴预览，"
    "不经过任何中间服务器。"
)
figure(
    "D:/web/docs/img/architecture.png",
    "图 1  Offer 加速器总体架构：浏览器端应用、服务端 AI 代理与采集书签",
    16.0,
)

heading("3.2  关键数据流", level=2)
body("匹配与投递（全程本地）：", bold=True, indent=False)
code_block(
    "JD 文本 → analyzeJd（词库覆盖率、年限/学历）→ 与岗位画像交叉 → 分值构成 + 缺口\n"
    "       → 待投清单按分排序 → 准备弹窗（补技能 / ATS / Agent / 求职信）→ 标记已投"
)
body("AI 生成（流式）：", bold=True, indent=False)
code_block(
    "用户点「执行」→ 组装请求（板块 / 关键词 / 参考 JD / 语言）\n"
    "  → POST /api/ai/generate → 同源校验 → 64KB 限额读取 → 参数校验 → 限流\n"
    "  → DeepSeek（stream=true）→ SSE 逐块回传 → 前端渲染\n"
    "  → 完成后本地事实核对 → 人工「采用」→ 写入简历（进撤销栈）"
)

heading("3.3  数据模型与本地存储", level=2)
table(
    ["键", "内容", "约束"],
    [
        ["resume-workshop:v1", "当前简历（含翻译覆盖层）", "schemaVersion 校验，非法值回退"],
        ["resume-workshop:library:v1", "多份简历与当前选中项", "单份 1.5MB 预算"],
        ["resume-workshop:applications:v1", "投递记录", "上限 300 条，写入前先读最新"],
        ["resume-workshop:jd", "当前 JD（供 AI 参考）", "截断 4000 字"],
        ["sessionStorage:history", "撤销 / 重做栈", "20 步 / 1.5MB，关闭标签页清空"],
    ],
    widths=[6.2, 5.2, 5.0],
)

heading("3.4  技术选型与理由", level=2)
table(
    ["技术", "用途", "选择理由"],
    [
        ["Next.js 16（App Router）", "页面与服务端路由", "静态渲染 + 局部水合，AI 接口与页面同域，省去跨域与鉴权"],
        ["React 19 + TypeScript", "交互与类型安全", "strict 模式，组件与规则共享类型；编译期拦截数据形状错误"],
        ["Tailwind CSS 4", "样式", "与打印样式分离清晰，主题色以 CSS 变量注入"],
        ["localStorage + SW", "持久化与离线", "无账号、无服务端存储，符合隐私目标；外壳可离线"],
        ["Vitest + Testing Library", "单元与组件测试", "与 Vite 生态一致，jsdom 下可测弹窗与表单"],
        ["Puppeteer", "端到端回归", "可驱动真实 Chrome，验证打印、PDF 页数与采集书签"],
        ["采集书签（javascript: + Clipboard）", "岗位采集", "无需安装插件，用户主动点击才读取当前页；不依赖 opener / COOP"],
    ],
    widths=[4.6, 3.8, 8.0],
)

heading("3.5  工程结构", level=2)
code_block(
    """
src/
  app/            页面与 /api/ai/* 路由
  components/
    resume/       编辑器、预览、模板、导出对话框
    jobs/         匹配面板、待投清单、求职 Agent、求职信
    ui/           Dialog / Button / Field 等基础组件
  hooks/          useResume / useResumeDocuments / useApplications
  lib/
    matching.ts   匹配引擎（要求分组、分值、缺口）
    jobProfiles.ts 26 个岗位画像与核心要求分组
    agent/        求职 Agent：计划、工具、轨迹
    ai/           提示词、SSE 客户端、事实核对、服务端工具
    eval/         离线评测与报告渲染
    capturedJobs.ts 采集结果校验与去重
    captureHash.ts  兼容 #jobs?capture= 直达
    bookmarklet.ts  生成采集书签
scripts/          qa.mjs（端到端）、eval.mjs、preflight.mjs
extension/        旧版 Chrome MV3 扩展（兼容保留）
"""
)

# ---------- 4 AI 技术方案 ----------
heading("4  AI 技术方案", level=1)
body(
    "本章回答三个问题：为什么选这个模型、怎么把它接进产品、怎么保证输出可用。"
    "这也是本项目与「调一次接口就叫 AI 应用」的根本区别。"
)

heading("4.1  模型选型理由", level=2)
table(
    ["候选", "结论", "理由"],
    [
        ["DeepSeek Chat", "选用", "中文表达自然、支持流式与 JSON 输出、价格低，适合高频短文本改写；国内访问稳定"],
        ["GPT-4 级通用模型", "未选", "成本高出一个量级，用于「改一段简历」性价比低；跨境访问不稳定"],
        ["本地小模型", "未选", "中文长文本改写质量不足，且要求用户装环境，与 Web 形态冲突"],
        ["模板 + 规则生成", "作为兜底", "无 Key 时仍可用，但无法针对 JD 调整措辞，只能保证流程不中断"],
    ],
    widths=[3.6, 2.4, 10.4],
)
body(
    "选型的核心判断是「任务形态」：本产品的 AI 调用是大量短文本、强约束、需要中文语感的任务，"
    "而不是长文档推理。这类任务对模型规模不敏感，对提示词结构与输出约束更敏感，"
    "因此把预算放在「约束设计」而不是「更大的模型」上。"
)

heading("4.2  集成方式", level=2)
body("三类调用共用一个流式通道，按板块区分：", indent=True)
table(
    ["接口", "用途", "输出约束"],
    [
        ["/api/ai/generate", "单段写作（简介 / 经历 / 项目 / 求职信）", "纯文本，按板块限制长度；双语用 ===EN=== 分隔"],
        ["/api/ai/full", "整份简历生成", "JSON（response_format=json_object），缺字段留空"],
        ["/api/ai/plan", "生成求职准备计划", "JSON（工具白名单、≤5 步），校验失败返回错误由前端回退"],
        ["/api/ai/status", "是否已配置 Key", "只返回布尔与模型名，不泄露 Key"],
    ],
    widths=[4.4, 6.0, 6.0],
)
body("服务端处理链路（所有 AI 接口一致）：", indent=True)
numbered("同源校验：检查 Sec-Fetch-Site / Origin 与 Host，跨站调用直接 403。")
numbered("限额读取：边读边计数，超过 64KB 立即中断，避免大包拖垮进程。")
numbered("参数校验：板块、语气、语言、字段长度逐项校验，非法值返回 400。")
numbered("限流：按可信客户端 IP 与接口分桶计数（取 X-Forwarded-For 最右一跳），内存实现桶数量上限一万并回收；配置 Upstash Redis REST 后改为共享计数，失败回退内存。")
numbered("转发与回传：以 SSE 逐块回传，错误统一映射为可读文案，前端按 code 展示。")

heading("4.3  提示词与上下文设计", level=2)
bullet("角色约束：明确「你是资深 HR / 简历顾问」，限定只改写给定板块，不新增经历。")
bullet("素材边界：提示词声明「只能用用户提供的事实」，数字、公司、技能不得编造；参考 JD 只用于调整重点，不作为事实来源。")
bullet("结构化输出：整份生成要求 JSON 且字段固定，解析失败时回退到原文并提示，不写入半成品。")
bullet("语言策略：中文 / 英文 / 双语三种输出；双语用独占一行的 ===EN=== 分隔，前端据此拆回两个字段。")
bullet("长度控制：按板块设定字数上限并在提示词中重申，服务端再截断一次，双保险。")

heading("4.4  质量保障：事实核对", level=2)
body(
    "模型最危险的行为不是写得差，而是「写得很像但事实不对」——把 45% 写成 65%，"
    "或者凭空加一个没做过的技术。为此每次生成后都做一次本地核对："
)
numbered("数字核对：抽取生成文本中的数字与单位，逐个在素材中查找，找不到即提示。")
numbered("技能核对：用技能词库 + 同义词匹配生成文本，命中素材之外的技能即提示。")
numbered("名称核对（整份生成）：学校、公司、项目名必须出现在用户自述中。")
body(
    "核对结果以面板形式列出，不阻断采用——同义改写与跨语言表达可能误报，"
    "由用户判断；但「采用」按钮旁会显示待核对数量，避免一键跳过。"
)

heading("4.5  隐私与安全边界", level=2)
bullet("不发送姓名、电话、邮箱与整份简历；只发送当前板块文本、岗位 / 年限 / 关键词与参考 JD。")
bullet("API Key 只存在于服务端环境变量，前端无法读取；`.env*` 被 .gitignore 排除，仅提交模板。")
bullet("输出以纯文本渲染，不使用 innerHTML；采集到的岗位内容同样按文本处理。")
bullet("限流与限额同时限制单请求体积与请求频率，降低被刷的风险。")

heading("4.6  求职 Agent：计划、工具与轨迹", level=2)
body(
    "Agent 是本项目把 AI 从「写作助手」提升为「流程主导者」的关键设计。它不是一个聊天框，"
    "而是一条可观察、可中断、可回滚的执行链路。"
)
body("五步计划（最后一步为需用户确认的自动投递）：", bold=True, indent=False)
table(
    ["步骤", "类型", "做什么", "输出"],
    [
        ["解析岗位要求", "本地", "词库识别 JD 关键词、年限与学历", "匹配分 + 已覆盖 / 缺失"],
        ["诊断能力差距", "本地", "对照岗位画像的核心要求分组", "缺口 + 分值构成"],
        ["按 JD 改写简介", "AI 流式", "只用已有事实，面向该岗位重写", "预览 + 事实核对 + 采用"],
        ["生成求职信", "AI 流式", "同一份材料写给该岗位", "预览 + 复制"],
        ["自动投递", "扩展执行", "点击投递入口、填表并上传可选附件", "默认只填表；勾选才提交，轨迹留档"],
    ],
    widths=[3.4, 2.2, 6.8, 4.6],
)
body("五个设计取舍：", bold=True, indent=False)
numbered("计划由模型生成，但输入输出都被约束：输入只发简历摘要、JD、已完成观察与追加要求；输出必须是工具白名单内的 JSON（≤5 步、去重），不合法就重试一次，再失败回退本地计划。")
numbered("观察回灌：本地步骤执行完，把「做了什么、得到什么」作为观察发回模型，由它决定后续步骤；用户也可以随时补充要求再规划一次。")
numbered("工具边界清晰：本地工具不出网，AI 步骤走既有流式接口；每步都是纯函数或单向请求，便于测试与替换。")
numbered("人工在环：AI 结果必须经过事实核对、点击「采用」才写入简历，且写入进入撤销栈；不采用则丢弃。")
numbered("副作用工具单独确认：自动投递不随本地步骤自动执行，确认面板默认只填表、不自动提交；执行结果与轨迹写入投递记录，已投记录禁止重复投递。")
body(
    "执行过程记录每一步的状态、耗时与工具名，形成「工具调用轨迹」。"
    "轨迹既是调试信息，也是向用户解释「AI 刚才做了什么」的依据。"
)

heading("4.7  性能与成本优化", level=2)
bullet("流式渲染：先出首字再补全，长文本感知延迟显著下降；服务端关闭代理缓冲。")
bullet("请求裁剪：只发必要字段，关键词取匹配结果的前 10 个，避免无意义的长上下文。")
bullet("减少无效生成：匹配分组把「同族技能」合并，改写时不会去补用户根本不需要的 Vue。")
bullet("降级路径：未配置 Key 时禁用 AI 步骤并给出配置指引；模型输出不合规时重试一次，仍失败则回退本地计划；AI 失败不阻塞本地匹配与投递记录。")
bullet("缓存与静态化：页面静态渲染，AI 接口不进入离线缓存，避免把敏感响应写进缓存。")

figure("D:/web/docs/img/agent.png", "图 2  求职 Agent：五步计划（含自动投递）、事实核对与工具调用轨迹", 12.6)

# ---------- 5 核心功能实现 ----------
heading("5  核心功能实现", level=1)

heading("5.1  简历编辑与多文档", level=2)
body(
    "编辑器采用「受控状态 + 本地持久化」：所有修改先落到内存，再由保存副作用写入 localStorage。"
    "为避免多标签页互相覆盖，未编辑过的标签页会跟随最新版本，编辑过的才暂停保存并提示冲突；"
    "撤销栈按操作合并，刷新后从 sessionStorage 恢复，关闭标签页清空。"
)

figure("D:/web/docs/img/editor.png", "图 3  编辑页：左侧表单、右侧实时预览，可直接打印为 PDF")

heading("5.2  匹配引擎", level=2)
body(
    "匹配分由三部分构成，相加即总分：核心要求（55）+ 加分技能（20）+ 简历完整度（25）。"
    "核心要求不是「一个技能一项」，而是按「同族技能任选其一」分组——前端只会 React 或 Vue 之一，"
    "不应被判为缺失一半。分组同时让缺口提示变得可操作：缺失项是「浏览器与性能优化」这种要求，"
    "而不是硬塞给用户一个「Vue」标签。"
)
code_block(
    "核心要求分组示例（frontend）：\n"
    "  [JavaScript, TypeScript]  [React, Vue]  [HTML, CSS]\n"
    "  [工程化, Webpack, Vite, Rollup, 组件库, CI/CD]\n"
    "  [浏览器, 兼容, 渲染, 首屏, 性能优化]\n"
    "→ 组内任一命中即满足该项要求；缺失时报告组内真实技能，抽象要求只展示不可点击"
)

figure("D:/web/docs/img/match.png", "图 4  职位推荐：匹配分、核心要求命中、可点击的缺口与优化建议")

heading("5.3  待投清单", level=2)
body(
    "支持一次粘贴多条 JD（以 --- 分隔，首行可写「公司 | 岗位」），解析时做上限与截断保护。"
    "清单按当前简历的匹配度排序，点「准备」可在同一弹窗内完成：补缺口、下载 ATS 文本、"
    "按 JD 打开 AI 写作、启动求职 Agent、生成求职信、标记已投并设置跟进日期。"
)

figure("D:/web/docs/img/queue.png", "图 5  待投清单：批量导入的岗位按匹配度排序，可直接进入准备流程", 15.0)

heading("5.4  采集书签（无需插件）", level=2)
body(
    "采集书签解决「职位数据从哪来」。用户在职位推荐页把书签拖到书签栏，"
    "在招聘网站搜索结果页点一下，书签读取当前页已渲染的岗位卡片，"
    "把岗位名、公司、城市、薪资、标签与链接以 JSON 复制到剪贴板；"
    "回到应用点「粘贴采集结果」，先预览再决定是否加入待投清单。"
)
body(
    "字段处理上，BOSS 的薪资数字被映射到 U+E031～U+E03A 的私有区字符，"
    "按 charCode - 0xE001 还原为 0～9；其余无法映射的私有区字形直接移除，避免显示方框。"
    "公司名按「公司链接 → 站点选择器 → data-* 属性 → logo alt」兜底，"
    "城市 / 薪资清洗后没有有效字符时留空，不以乱码填充。"
)
body(
    "书签不自动翻页、不后台抓取、不新开网页、不绕过验证码；"
    "剪贴板被拒时弹出可复制文本，应用内也提供「手动粘贴采集结果」作为兜底。"
    "旧版 Chrome 扩展保留在 extension/，其 JSON-LD → 选择器 → 标题 → 正文四层抓取仍可用于详情页。"
)

heading("5.5  导出与打印", level=2)
body(
    "打印使用 CSS @page 控制纸张与页边距，页码由浏览器生成。双栏模板在打印时改为"
    "「浮动侧栏 + 固定栏宽正文」，解决 CSS Grid 无法跨页导致整块内容被推到第二页的问题；"
    "侧栏超过一页时，其底色随浮动盒延续。"
)
body(
    "导出统一收在一个菜单里，分「数据备份」与「交付格式」两类：JSON 用于整库 / 单份备份与迁移；"
    "Word（.docx）由 docx 在浏览器端生成，单列无表格、只含中文主字段，便于 ATS 解析；"
    "PDF 图片版用 html-to-image 截取预览纸张、jsPDF 按 A4 拼接（JPEG 压缩，单页约 250 KB），"
    "一键下载但文字不可选中；需要矢量文本时走浏览器的「打印 / PDF」。ATS 导出为线性纯文本 / Markdown，"
    "并按 JD 给出关键词覆盖提示。两个生成库都用动态 import()，不进入首屏包。"
)

# ---------- 6 测试与部署 ----------
heading("6  测试与部署", level=1)
heading("6.1  测试分层", level=2)
table(
    ["层次", "规模", "覆盖内容"],
    [
        ["单元测试（Vitest）", "391 个用例 / 48 个文件", "存储归一化、匹配与分组、JD 解析、提示词、SSE 截断与流式路由、模板按需加载、自动投递确认与轨迹、事实核对、同义词与英文核对、Agent 计划与工具、采集书签、评测"],
        ["组件测试（jsdom）", "并入上项", "弹窗焦点与可访问性、板块布局、表单交互"],
        ["端到端（Puppeteer）", "完整 QA", "打印与 PDF 页数、多标签页、待投清单、Agent、采集书签、离线缓存"],
        ["真实站点验证", "3 个平台", "智联 / BOSS / 猎聘验证详情页抓取；BOSS 列表页验证薪资解码"],
    ],
    widths=[4.6, 4.4, 8.0],
)

heading("6.2  离线评测结果", level=2)
body(
    "为避免「AI 效果无法验证」，项目内置了可复现的离线评测（npm run eval），"
    "结果写入 docs/eval-report.md，同时作为回归基线。"
)
table(
    ["指标", "口径", "结果"],
    [
        ["岗位画像识别", "26 个画像各自的技能构造简历，能否认回同一画像", "26 / 26"],
        ["JD 覆盖率（上界）", "同画像 JD 与技能齐全的简历比对", "85 / 100"],
        ["核心要求分组收益", "同族只留一项时，逐项口径 vs 分组口径", "82% → 100%"],
        ["手写 JD 画像识别", "5 段真实招聘文案", "5 / 5"],
        ["手写 JD 缺口提示", "是否给出具体技能缺口", "5 / 5"],
        ["事实核对检出", "20 条注入的素材外数字 / 技能", "20 / 20"],
        ["事实核对误报", "5 条干净文本", "0 / 5"],
    ],
    widths=[4.2, 8.4, 4.0],
)
body(
    "其中「分组收益」最能说明问题：同一位只会 React 的求职者，逐项口径给出 82%，"
    "分组口径给出 100%——这 18 个百分点正是许多简历工具「显得不匹配」的原因。"
)

heading("6.3  CI", level=2)
body(
    "GitHub Actions 上执行：lint → 类型检查 → 单元 / 组件测试 → 生产构建 → 启动 next start → 完整浏览器 QA，"
    "失败上传截图。端到端检查全部针对生产构建，避免开发模式下的行为差异。"
)

heading("6.4  部署", level=2)
body(
    "推荐 Vercel：仅需配置 DEEPSEEK_API_KEY，其余零配置。自有服务器用 Node + nginx，"
    "注意三点：保留 Host（同源校验依赖它）、关闭代理缓冲（SSE 流式）、"
    "多层代理时用 TRUSTED_PROXY_HOPS 指定可信跳数。限流默认单进程内存实现；配置 UPSTASH_REDIS_REST_URL / TOKEN 后使用 Upstash Redis REST 共享计数，多实例部署一致，共享存储失败时回退内存。"
)

heading("6.5  性能与加载体验", level=2)
body(
    "首屏曾经是「水合前只显示一行正在载入」，整个界面要等 JS 下载执行完才出现。"
    "现在改为服务端直接输出真实内容：顶栏、标题、能力点与纸面预览在首屏 HTML 中即可读取，"
    "水合完成后用 240ms 覆盖层淡出把编辑器接住，兼顾 LCP、SEO 与视觉连续性。"
)
body(
    "代码层面做了多处拆分：职位推荐页、AI 工作台、ATS / 一页适配弹窗与八套简历模板都改为按需加载，"
    "首屏只下载「编辑简历」需要的 chunk 与当前模板（浏览器空闲时再预取其余模板）；导出用的 docx / jsPDF 同样动态引入。"
    "无障碍方面修复了按钮 aria-label 与可见文字不一致的问题，并把提示文字从 zinc-400 提到 zinc-500（对比度 2.3:1 → 4.6:1），打印样式同步覆盖。"
)
table(
    ["指标", "结果"],
    [
        ["Lighthouse 性能 / 无障碍 / 最佳实践 / SEO", "93 / 100 / 96 / 100"],
        ["本地生产构建首屏内容绘制（4× CPU 降速）", "0.76 秒"],
        ["首屏 JS（gzip 后）", "约 227 KB"],
        ["线上 TTFB（中国 → Vercel 东京边缘）", "0.7–2.1 秒，随网络波动"],
    ],
    [9.4, 6.8],
)
body(
    "线上耗时主要来自网络往返而不是应用本身：应用在本地 0.76 秒就画出首屏，"
    "而要彻底消除跨境 TTFB，需要国内服务器加备案域名，这一项在文档里如实标注为已知限制。"
)

# ---------- 7 总结与展望 ----------
heading("7  总结与展望", level=1)

heading("7.1  技术创新点", level=2)
numbered("核心要求分组 + 可解释打分：把「岗位要求」建模为同族技能组，并给出可核对的分值构成与缺口，而不是黑盒百分比。")
numbered("AI 结果的事实核对与人工在环：生成后本地比对数字 / 技能 / 名称，必须人工采用才写入，且写入可撤销。")
numbered("不依赖模型的 Agent 计划：计划由简历与 JD 现场计算，保证无 Key 也能演示与使用，AI 只承担它擅长的两步。")
numbered("真实站点的四层抓取兜底 + 诊断模式：JSON-LD → 选择器 → 标题 → 正文兜底；采集书签进一步做到无需插件、只读当前页，并解码 BOSS 薪资私有区字形。")

heading("7.2  应用创新点", level=2)
numbered("把「投什么、怎么投、投了没」串成一条链路，而不是单点工具；投递记录与材料在同一上下文中完成。")
numbered("本地优先的数据策略：简历与投递记录不出浏览器，AI 只接触必要字段，在隐私与能力之间取得平衡。")
numbered("合规的自动化边界：采集书签只读当前搜索结果页、复制后由用户手动确认，不自动翻页、不后台抓取、不新开网页。")

heading("7.3  局限", level=2)
bullet("评测样本规模小且部分由画像生成，存在循环性，结论用于回归而非绝对性能宣称。")
bullet("事实核对只做字面比对，同义改写、跨语言表达可能漏报，也不判断内容是否真实。")
bullet("采集书签依赖招聘网站页面结构与字体映射；平台改版后需要按真实 DOM 修正选择器或解码规则，未登录场景下部分站点无法验证。")
bullet("限流默认单进程内存实现；多实例部署需配置 Upstash Redis REST 共享计数（已提供可选适配，未配置时回退内存）。")
bullet("自动投递依赖招聘网站 DOM 与按钮文案，平台改版时可能暂停在需要人工处理的步骤；不会绕过登录与验证码。")

heading("7.4  展望", level=2)
body(
    "下一步计划包括：把岗位画像扩到更多细分方向（AI 应用、直播电商、游戏）；"
    "让 JD 匹配也采用要求组口径；为 Agent 增加「多轮追问」——当简历信息不足时主动询问用户，"
    "而不是直接生成；以及在合规前提下支持更多招聘平台的表单填充。"
)

# ---------- 附录 ----------
heading("附录 A  关键代码索引", level=1)
table(
    ["文件", "职责"],
    [
        ["src/lib/matching.ts", "匹配引擎：分组计分、分值构成、缺口与建议"],
        ["src/lib/jobProfiles.ts", "26 个岗位画像与核心要求分组"],
        ["src/lib/agent/plan.ts", "Agent 五步计划（含自动投递，随简历与 JD 变化）"],
        ["src/lib/agent/tools.ts", "本地工具：解析 JD、诊断差距"],
        ["src/lib/ai/prompt.ts", "单段 / 整份提示词与语言分隔"],
        ["src/lib/ai/factCheck.ts", "生成结果的事实核对"],
        ["src/lib/ai/http.ts", "同源校验、限额读取、限流、SSE 编码"],
        ["src/lib/eval/report.ts", "离线评测与报告渲染"],
        ["src/app/api/ai/plan/route.ts", "规划接口：同源 / 限额 / 限流 + 白名单校验 + 超时"],
        ["src/lib/ai/planPrompt.ts", "规划提示词与输入裁剪（工具菜单、观察、追加要求）"],
        ["src/lib/ai/streamRoute.ts", "流式 AI 路由公共处理：校验、限流、SSE 转发与截断提示"],
        ["src/lib/agent/planSchema.ts", "计划校验：工具白名单、去重、步数与长度上限"],
        ["src/lib/agent/client.ts", "前端请求规划，失败重试一次后回退本地计划"],
        ["src/lib/bookmarklet.ts", "生成采集书签：只读当前页、清洗 / 解码 BOSS 字段、复制 JSON"],
        ["src/lib/capturedJobs.ts", "采集结果校验、去重与预览合并"],
        ["src/lib/captureHash.ts", "兼容 #jobs?capture= 直达解析"],
        ["scripts/qa.mjs", "端到端回归（打印 / 多标签页 / Agent / 采集书签 / 离线）"],
    ],
    widths=[6.4, 10.0],
)

heading("附录 B  环境变量与命令", level=1)
table(
    ["项", "说明"],
    [
        ["DEEPSEEK_API_KEY", "服务端密钥，必填；不得出现在前端或仓库中"],
        ["DEEPSEEK_MODEL", "模型名，默认 deepseek-flash"],
        ["DEEPSEEK_BASE_URL", "接口地址，默认官方地址"],
        ["TRUSTED_PROXY_HOPS", "可信代理跳数，默认 1"],
        ["UPSTASH_REDIS_REST_URL / TOKEN", "可选，多实例共享限流计数；未配置回退内存"],
        ["npm run dev / build / start", "开发、构建、生产启动"],
        ["npm test / qa / eval", "单测、端到端回归、离线评测"],
        ["npm run pack:extension", "打包旧版 Chrome 扩展（兼容保留）"],
    ],
    widths=[6.4, 10.0],
)

document.save("D:/web/docs/技术文档.docx")
print("docx saved")
