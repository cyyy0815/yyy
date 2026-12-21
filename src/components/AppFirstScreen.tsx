/**
 * 首屏静态内容：服务端直接输出真实的标题、产品说明与纸面预览，
 * 让 LCP 文本和爬虫内容不再依赖客户端水合。
 *
 * 简历数据只存在本机 localStorage，无法在服务端渲染；编辑器部分仍由
 * AppShell 在水合后接管，这里只负责「第一屏」。
 */
export function AppFirstScreen() {
  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-hidden" aria-busy="true">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_88%_-5%,rgba(21,128,61,0.10),transparent_70%),radial-gradient(45%_40%_at_0%_100%,rgba(15,23,42,0.06),transparent_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-60 [background-image:linear-gradient(to_right,rgba(15,23,42,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.05)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]"
      />

      <header className="print-hide sticky top-0 z-20 border-b border-zinc-200 bg-[#f8fafc]/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-[1500px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4 lg:px-6">
          <div className="flex shrink-0 items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-600 text-[15px] font-semibold text-white shadow-sm">
              简
            </span>
            <span className="hidden leading-tight sm:block">
              <span className="block text-[14px] font-semibold tracking-tight text-zinc-900">
                简历工坊
              </span>
              <span className="block text-[9.5px] tracking-[0.16em] text-zinc-500">
                RESUME WORKSHOP
              </span>
            </span>
          </div>

          <div className="flex items-center rounded-lg bg-zinc-100 p-1">
            <span className="rounded-md bg-white px-2.5 py-1.5 text-[12px] font-medium text-zinc-900 shadow-sm ring-1 ring-zinc-200/70 sm:px-3.5 sm:text-[12.5px]">
              <span className="sm:hidden">编辑</span>
              <span className="hidden sm:inline">编辑简历</span>
            </span>
            <span className="rounded-md px-2.5 py-1.5 text-[12px] font-medium text-zinc-500 sm:px-3.5 sm:text-[12.5px]">
              <span className="sm:hidden">推荐</span>
              <span className="hidden sm:inline">职位推荐</span>
            </span>
            <span className="rounded-md px-2.5 py-1.5 text-[12px] font-medium text-zinc-500 sm:px-3.5 sm:text-[12.5px]">
              <span className="sm:hidden">AI</span>
              <span className="hidden sm:inline">AI 工作台</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 text-[12px] text-zinc-500">
            <span className="hidden rounded-lg px-2 py-1 sm:inline">导入</span>
            <span className="rounded-lg border border-zinc-200 px-2 py-1">导出</span>
            <span className="rounded-md bg-green-700 px-3 py-1 text-white">
              打印 / PDF
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1220px] flex-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)] lg:gap-14 lg:py-16">
        <section>
          <p className="flex items-center gap-3 text-[11px] font-medium tracking-[0.22em] text-zinc-500">
            <span aria-hidden="true" className="h-px w-7 bg-zinc-400" />
            RESUME WORKSHOP
          </p>
          <h1 className="mt-5 max-w-[13em] text-[36px] font-semibold leading-[1.14] tracking-[-0.02em] text-zinc-900 sm:text-[50px]">
            把简历写成
            <br />
            你想去的岗位
          </h1>
          <p className="mt-5 max-w-xl text-[14px] leading-7 text-zinc-600">
            左边写，右边实时排成 A4；粘贴一段 JD 就能看匹配度、补缺口技能。
            需要时再让 AI 改写，改完逐条事实核对。数据只保存在你的浏览器里。
          </p>

          <ul className="mt-7 grid max-w-xl gap-x-6 gap-y-3 text-[13px] leading-6 text-zinc-700 sm:grid-cols-2">
            {[
              { strong: "8 套 A4 模板", rest: "，Word / PDF / ATS 导出" },
              { strong: "JD 匹配度", rest: "、缺失技能与一键补全" },
              { strong: "AI 改写", rest: "带事实核对，8 秒内可撤销" },
              { strong: "本地保存", rest: "、免登录，断网也能编辑" },
            ].map((item) => (
              <li key={item.strong} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-green-600/10 text-green-700"
                >
                  <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="none" aria-hidden="true">
                    <path
                      d="M2.2 6.3 4.9 9 9.8 3.3"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <span>
                  <strong className="font-medium text-zinc-900">{item.strong}</strong>
                  {item.rest}
                </span>
              </li>
            ))}
          </ul>

          <div
            role="status"
            className="mt-8 flex flex-wrap items-center gap-2.5 rounded-xl border border-zinc-200 bg-white/80 px-4 py-3 text-[12px] text-zinc-600 shadow-[0_1px_2px_rgba(2,6,23,0.04)] backdrop-blur"
          >
            <span className="h-2 w-2 motion-safe:animate-pulse rounded-full bg-green-600" />
            正在载入编辑器，你的简历数据仍保存在本机
            <span className="text-zinc-400">·</span>
            <span className="text-zinc-500">首次加载后即可开始编辑</span>
          </div>

          <noscript>
            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12px] leading-6 text-amber-900">
              简历工坊的编辑器需要 JavaScript。请在浏览器设置里允许本页运行
              JavaScript 后刷新；你的简历只保存在本机，不会被上传。
            </p>
          </noscript>
        </section>

        <section aria-hidden="true" className="relative hidden justify-center lg:flex">
          <div className="relative w-full max-w-[452px]">
            <div className="absolute -right-8 top-8 z-10 w-[172px] rounded-xl border border-zinc-200 bg-white/95 p-3.5 shadow-[0_18px_40px_-18px_rgba(24,24,27,0.35)] backdrop-blur">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-medium tracking-[0.14em] text-zinc-500">
                  JD 匹配度
                </span>
                <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-medium text-emerald-700">
                  高度匹配
                </span>
              </div>
              <p className="mt-2 text-[30px] font-semibold leading-none tabular-nums tracking-tight text-zinc-900">
                92<span className="ml-0.5 text-[13px] font-normal text-zinc-500">%</span>
              </p>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                <div className="h-full w-[92%] rounded-full bg-emerald-600" />
              </div>
              <p className="mt-2 text-[10px] leading-4 text-zinc-500">
                核心要求覆盖 5/5 · 还差 1 项加分技能
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-200/60 p-4 shadow-[0_36px_80px_-40px_rgba(24,24,27,0.5)]">
              <div className="aspect-[210/297] w-full overflow-hidden rounded-xl bg-white px-8 py-7 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                <div className="flex items-start justify-between gap-6">
                  <div className="min-w-0">
                    <p className="text-[22px] font-semibold leading-none tracking-tight text-zinc-900">
                      林一
                    </p>
                    <p className="mt-2 text-[11px] font-medium text-blue-700">
                      前端工程师 · 4 年经验
                    </p>
                    <div className="mt-3 space-y-0.5 text-[9px] leading-4 text-zinc-500">
                      <p>上海 · 138-0000-0000</p>
                      <p>linyi@example.com · github.com/linyi</p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 h-px w-full bg-zinc-900" />

                <div className="mt-5">
                  <p className="text-[10px] font-semibold tracking-[0.12em] text-blue-700">
                    个人简介
                  </p>
                  <p className="mt-1.5 text-[10px] leading-[1.75] text-zinc-600">
                    4 年前端开发经验，专注 React 技术栈与性能优化。主导过日活 20 万中后台产品重构，
                    首屏加载时间降低 42%。
                  </p>
                </div>

                <div className="mt-5">
                  <p className="text-[10px] font-semibold tracking-[0.12em] text-blue-700">
                    工作经历
                  </p>
                  <div className="mt-2 flex items-baseline justify-between gap-3">
                    <p className="text-[11px] font-semibold text-zinc-900">
                      高级前端工程师 · 星野科技
                    </p>
                    <p className="shrink-0 text-[9px] tabular-nums text-zinc-500">
                      2023.03 – 至今
                    </p>
                  </div>
                  <ul className="mt-1.5 space-y-1 text-[10px] leading-[1.75] text-zinc-600">
                    <li>· 主导 B 端数据平台前端架构升级，构建时间缩短 55%</li>
                    <li>· 设计组件库与脚手架，重复开发工时下降约 30%</li>
                  </ul>
                  <div className="mt-3 flex items-baseline justify-between gap-3">
                    <p className="text-[11px] font-semibold text-zinc-900">
                      前端工程师 · 云图网络
                    </p>
                    <p className="shrink-0 text-[9px] tabular-nums text-zinc-500">
                      2021.07 – 2023.02
                    </p>
                  </div>
                  <ul className="mt-1.5 space-y-1 text-[10px] leading-[1.75] text-zinc-600">
                    <li>· 负责电商活动页与小程序开发，支撑大促峰值 8 万 QPS</li>
                  </ul>
                </div>

                <div className="mt-5">
                  <p className="text-[10px] font-semibold tracking-[0.12em] text-blue-700">
                    项目经历
                  </p>
                  <div className="mt-2 flex items-baseline justify-between gap-3">
                    <p className="text-[11px] font-semibold text-zinc-900">
                      可视化运营后台 · 技术负责人
                    </p>
                    <p className="shrink-0 text-[9px] tabular-nums text-zinc-500">
                      2023.05 – 2024.06
                    </p>
                  </div>
                  <ul className="mt-1.5 space-y-1 text-[10px] leading-[1.75] text-zinc-600">
                    <li>· 基于 React + ECharts 搭建拖拽式报表平台，服务 200+ 运营人员</li>
                  </ul>
                </div>

                <div className="mt-5 flex flex-wrap gap-1.5">
                  {["React", "TypeScript", "Next.js", "性能优化", "Node.js", "Tailwind CSS"].map(
                    (skill) => (
                      <span
                        key={skill}
                        className="rounded-md bg-zinc-100 px-2 py-1 text-[9px] font-medium text-zinc-600"
                      >
                        {skill}
                      </span>
                    ),
                  )}
                </div>

              </div>
            </div>

            <div className="absolute -bottom-4 -left-6 z-10 flex items-center gap-2.5 rounded-full border border-zinc-200 bg-white px-4 py-2.5 shadow-[0_14px_30px_-16px_rgba(24,24,27,0.35)]">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-900 text-white">
                <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" aria-hidden="true">
                  <rect x="3.2" y="7" width="9.6" height="6.4" rx="1.6" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M5.4 7V5.2a2.6 2.6 0 0 1 5.2 0V7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </span>
              <span className="text-[11.5px] font-medium text-zinc-700">
                数据只保存在这台设备
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="print-hide mx-auto w-full max-w-[1500px] px-4 pb-8 lg:px-6">
        <div className="flex flex-col gap-1.5 border-t border-zinc-200/70 pt-4 text-[11px] text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[12px] font-semibold tracking-tight text-zinc-700">
            简历工坊
            <span className="ml-2 font-sans text-[9.5px] tracking-[0.16em] text-zinc-400">
              RESUME WORKSHOP
            </span>
          </span>
          <span>数据仅保存在本机浏览器 · 导出 JSON 可备份或迁移 · 求职推荐基于本地岗位画像</span>
        </div>
      </footer>
    </div>
  );
}
