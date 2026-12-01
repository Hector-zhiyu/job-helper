# 求职助手 Job Helper

AI 求职 Chrome 插件：在任何招聘网站上自动填写资料、搜索岗位、投递简历，并管理求职进度。所有数据只保存在你自己的浏览器里。

[English](#english) · 中文

📖 **[User Guide (English)](docs/USER_GUIDE.md)**：完整的安装、设置和使用说明

## 安装
1. 到 [Releases](../../releases) 页面下载最新的 `job-helper-vX.Y.Z.zip`，解压。
2. 在 Chrome 打开 `chrome://extensions`，打开右上角的“开发者模式”。
3. 点“加载已解压的扩展程序”，选择解压出来的文件夹。
4. 点工具栏上的“求职助手”图标打开侧边栏：
   - 点右上角齿轮进入“设置”，连接 AI。支持 Claude、DeepSeek、通义千问，以及任何兼容 OpenAI 的接口。
   - 在“档案”里导入简历。

升级前先在“设置 → 备份与迁移”导出数据，换新版后再导入。

## 功能
- **此页**：在任何网页上都能用，可以填写这一页、投递这个岗位、收藏岗位、采集岗位列表。招聘网站右下角也有同样的浮动按钮。
- **AI 代理**：读懂页面后，自己点击按钮、填写多步申请表、上传简历。遇到登录或验证码时会停下来等你，默认在最终提交前问你。
- **岗位**：可以同时在多个网站搜索。搜索结果和收藏分开存放，还可以用 AI 给岗位打匹配分。
- **投递**：批量投递队列，可以设置投递间隔和每日上限。全自动模式下，卡住的岗位会先跳过，集中列在“待处理”里，你在清单里回答问题后会自动重新排队。
- **网站**：内置中国大陆、新加坡和国际的招聘网站，也可以添加任何网站。在各网站登录一次后，可以一键把档案同步到它们的在线简历。
- **档案**：
  - 可以同时维护中文、英文等多份档案，投递时按网站自动选用。
  - 联系方式可以添加多种，比如 WhatsApp、微信、Telegram、QQ、备用邮箱等。
  - “申请问答库”会记住 GPA、签证等额外问题的答案，下次直接用。
- **求职进度**：看板形式，拖动卡片改状态，可以记录面试时间，导出表格。
- **界面语言**：中文和英文。

## 简历识别
1. **读取文件**：PDF 用 pdf.js 按版面还原每一行，支持双栏简历和中文 PDF（会加载字符映射表 CMap）；Word 用 mammoth 读取；扫描件和图片交给视觉模型识别。
2. **本地识别**：参考 OpenResume 的思路，按标题把简历分区，再用规则识别联系方式、学校、学位和日期。
3. **AI 识别**：用 Claude 时直接读取 PDF 原文件，用其他模型时读取还原后的文字。
4. **校验**：联系方式必须能在简历原文里找到；日期和学历统一成标准写法。
5. **逐项核对**：识别结果先给你看，确认后才写入档案。

## 开发
```
npm install
npm run typecheck
npm run build      # 输出到 dist/，在 chrome://extensions 加载这个文件夹
npm run zip        # 打包成 job-helper.zip
```
- `src/background`：后台服务，包括投递队列、AI 代理、资料同步
- `src/content`：页面脚本，包括页面快照、执行动作、规则填表、浮动面板
- `src/ui`：侧边栏和进度看板（React）
- `src/shared`：平台规则、存储、AI 接口、简历解析、多语言

## 注意
招聘平台一般不允许自动化操作，投递过快可能导致账号受限。建议使用“提交前问我”模式，并保持较长的投递间隔。

---

## English

**Full guide: [docs/USER_GUIDE.md](docs/USER_GUIDE.md)** (install, setup, everyday use, FAQ)

**Job Helper** is an AI Chrome extension for job hunting. It works on any job site: it fills in your profile, finds jobs, applies to them and tracks your progress. All data stays in your own browser.

- **Install**: download the latest `job-helper-vX.Y.Z.zip` from [Releases](../../releases) and unzip it. Open `chrome://extensions`, turn on Developer mode, click **Load unpacked**, and pick the folder.
- **Set up**: open **Settings** (the gear icon) and connect an AI provider: Claude, DeepSeek, Qwen, or any OpenAI-compatible API. Then import your resume in **Profile**. You can switch the interface to English under **Settings → Interface language**.
- **Features**:
  - Fill any application form.
  - An AI agent that completes multi-step applications and asks before submitting.
  - Multi-site job search, with search results kept separate from saved jobs.
  - A batch apply queue, with a “Needs attention” list for jobs that get stuck.
  - Profiles in several languages, plus multiple contact methods.
  - An application Q&A memory, so you answer each extra question once.
  - Profile sync across sites.
  - A Kanban board for your applications.
- **Develop**: run `npm install`, then `npm run build` to build into `dist/`. `npm run zip` packages it.

Job sites usually don't allow automation, so keep the default “Ask before submit” mode and leave plenty of time between applications.

## License
MIT
