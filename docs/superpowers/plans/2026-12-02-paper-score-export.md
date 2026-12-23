# 试卷成绩导出实施计划

**Goal:** 在管理端试卷列表每行增加“导出成绩”，下载该试卷所有考生的 Excel 成绩。

**Architecture:** 保留 Vue 2 / Element UI，在 `examPaper` API 模块加入独立的二进制下载请求，复用现有 token 工具与 file-saver。列表按试卷 ID 管理加载状态，在同一处显示成功或失败消息。

**Tech Stack:** Vue 2.7、Element UI 2、axios 0.19、file-saver、Node 内置测试工具。

**Spec:** 用户提供的 `D:/Documents/xwechat_files/wxid_b8slp71j5u6s22_edca/msg/file/2026-12/试卷成绩导出-接口文档.md`；作为接口规格使用。

## Constraints

- GET `/api/admin/studentScore/export`，Query 为 `{ paperId: row.id }`。
- 使用 `getToken()` 获取 `adminToken`，携带 Bearer token；`responseType: 'blob'`。
- 保留项目 API baseURL 与凭据配置；不调整其他请求的 JSON 处理方式。
- JSON 错误可能使用 HTTP 200；不得把 JSON、HTML 或空响应当成 Excel 下载。
- 优先解析 UTF-8 `filename*`，其次 `filename`，缺失时使用 `成绩_{paperId}.xlsx`。
- 单行加载、防重复点击、失败后恢复；不同试卷可独立导出。

## Tasks

- [x] 先新增并运行行为测试，覆盖带 token 的 GET、原始二进制和中文文件名、JSON 错误、网络失败、按钮并发与恢复。
- [x] 在 `src/api/examPaper.js` 实现 `exportPaperScores(paperId): Promise<void>`，复用已有 file-saver 处理浏览器文件下载与资源释放。
- [x] 在 `src/views/exam/paper/list.vue` 增加“导出成绩”按钮、逐行加载状态和事件处理，适当加宽操作列。
- [x] 运行完整 Node 测试、修改文件的 ESLint 和生产构建，检查最终 diff。

## Review focus

- HTTP 200 JSON 不触发文件下载，后端 message 能展示。
- HTTP 错误中的 JSON blob 能展示后端 message。
- 文件名解码异常不会使有效文件下载失败。
- 导出失败后能重试，双击同一试卷不会发出第二个请求。
- 登录失效沿用跳转登录的交互，权限不足显示后端提示。

## Execution notes

- 管理端已成功 fetch，`HEAD` 与 `origin/admin` 均为 `1bdce4ec323507ee3a2235889e4535ccee242d43`，无本地改动。
- 直接修改用户指定的本地管理端，不创建额外工作树，不提交或推送。
- 基线 `node --test tests/*.test.js` 通过（已有登录测试）。
- 新增功能测试先运行失败（尚无 API 方法与页面事件），实现后完整测试 10/10 通过；定向 ESLint 退出 0。
- `npm run build` 退出 0，产物位于 `admin/`；已有 Sass 弃用、静态资源体积、原有三处 `console.error` 产生警告。
- Chrome 无界面浏览器加载真实生产页面，通过本地模拟 API 验证布局、loading、防重复、Bearer token、中文 Excel 下载及内容、JSON 错误、权限错误和无运行时异常。
- 浏览器截图：`D:/yasi-deploy/.score-export-smoke/paper-score-export.png`。验证不涉及真实管理员账号或生产数据。
- 学生端按用户要求成功快进更新 2 个提交，到 `88cc812c9d9d76be2a926c560bd7bb4b2509967d`，与 `origin/student` 一致。
