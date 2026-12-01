# Job Helper – Introduction, Installation & User Guide

## What Job Helper is

Job Helper is a free Chrome extension that uses AI to handle the repetitive parts of job hunting. It fills in application forms, finds jobs across many sites, applies for you, and tracks every application on one board. It works on any job site, not only the built-in ones.

- **Fill any form**: fills in application forms and profile pages using your saved profile.
- **AI applies for you**: opens a job, clicks Apply, completes multi-step forms and uploads your resume. By default it stops at the final step and waits for you to approve.
- **Search many sites at once**: LinkedIn, Indeed, JobStreet, MyCareersFuture, InternSG, InternHunt, NTU CareerAxis, eFinancialCareers, SGX Careers, foundit, and the major mainland China sites. You can add any other site yourself.
- **Batch apply**: queue up jobs and let it work through them. Any job that gets stuck moves to a *Needs attention* list instead of stopping the queue.
- **Smart profile**: import your resume (PDF, Word or a scan) and keep profiles in several languages, such as English and Chinese. Add any contacts you use (WhatsApp, WeChat, Telegram and more).
- **Remembers your answers**: extra questions like GPA, degree class or visa sponsorship are saved the first time you answer them and reused later.
- **Application board**: drag cards from Applied to Interview to Offer, add interview times and notes, and export to a spreadsheet.

Your data stays in your own browser. Nothing goes to a Job Helper server, and there isn't one. The only thing that leaves your computer is the page text and profile details sent to the AI provider you choose, using your own API key.

## Install in 2 minutes

You need Google Chrome or Microsoft Edge on a computer. It doesn't work on phones.

1. Open the [download page](https://github.com/Hector-zhiyu/job-helper/releases/latest) and click **job-helper-v2.3.0.zip** under *Assets* to download it.
2. Unzip it. Move the unzipped folder somewhere permanent, such as Documents, because Chrome loads the extension from that folder.
3. In Chrome, go to `chrome://extensions` (in Edge, `edge://extensions`).
4. Turn on **Developer mode** (top-right toggle).
5. Click **Load unpacked** and select the unzipped folder, the one that contains `manifest.json`.
6. Click the puzzle-piece icon in the toolbar and pin **Job Helper**. Clicking the icon opens the side panel.

Chrome may show a notice about developer-mode extensions. That's expected for extensions installed from a folder; click **Keep** or just close it. The source code is open on [GitHub](https://github.com/Hector-zhiyu/job-helper) if you want to check what it does.

## First-time setup

Setup takes about 10 minutes: connect an AI, import your resume, then sign in to the job sites you use.

1. **Switch to English (optional).** Click the gear icon at the top right and go to **Interface language**, then **English**.
2. **Connect an AI.** Under the gear icon, open **Connect AI**. Pick a provider, paste your API key, then click **Save and test**.
    - **Claude** is recommended; it can read PDF resumes directly. Get a key at [console.anthropic.com](https://console.anthropic.com).
    - **DeepSeek**, **Qwen** or any **OpenAI-compatible** API also work.
    - Usage is billed to your own account. Your key is stored only in your browser.
    - Without AI, Job Helper can still fill common form fields using rules, but it can't apply to jobs on its own.
3. **Import your resume.** In the **Profile** tab, drop your resume into *Import from resume*. You'll see what was found and can tick the items to keep, then click **Save to profile**. An English resume goes into your English profile and a Chinese one into your Chinese profile.
4. **Check your profile.** Fill in anything missing, such as phone with country code (+65…) and target role. Under **Other contacts**, add WhatsApp, Telegram, WeChat or an alternate email. Click **Save**.
5. **Pre-fill common questions (recommended).** Open **Application Q&A** at the bottom of Profile. Add answers for GPA, visa sponsorship, earliest start date, internship length and expected salary. Job Helper uses them whenever a form asks.
6. **Sign in to job sites.** In the **Sites** tab, tick the sites you use and click **Open sign-in pages**. Sign in to each one once in Chrome. Job Helper never sees or stores your passwords.

To keep a profile in a second language, click **+** next to the language tabs in Profile. Then choose **Translate from English** (needs AI) or start a blank one. Sites in mainland China use your Chinese profile and other sites use your English one. You can change this per site in **Sites**.

## How to use it

The side panel has five tabs. The same quick actions also appear as a **Job Helper** button in the bottom-right corner of job sites.

| Tab | What you do there |
| --- | --- |
| This page | Act on the page you're viewing: Fill this page, Apply to this job, Save job, Collect list |
| Jobs | Search several sites at once; review Search results; Save jobs or add them to the queue; AI match score |
| Apply | Start or pause the apply queue, pick the apply mode, handle the Needs attention list |
| Sites | Turn sites on or off, open sign-in pages, sync your profile to every site, add your own sites |
| Profile | Your profiles per language, contacts, resume file, and Application Q&A |

**Apply to a single job**

1. Open the job posting on any site.
2. Click **Apply to this job**. The AI clicks Apply, fills each step and uploads your resume.
3. When it pauses at the final step, check the form and click **Approve and submit**, or **Don't submit** to finish it yourself.
4. If it asks a question it can't answer (for example, *Do you need sponsorship?*), answer it in the panel. It continues, and the answer is saved for next time.

**Find jobs and apply in a batch**

1. In **Jobs**, enter keywords (for example *AI Product Intern*) and a location, pick sites, and click **Search and collect**.
2. Results land in **Search results**. Nothing is saved until you choose to. Use **AI score** to rank them against your profile.
3. Tick the jobs you want, then click **Save** to keep them for later, or **Add to queue** to apply.
4. In **Apply**, choose a mode and click **Start**.
    - **Ask before submit** (default): the AI prepares each application and waits for your approval.
    - **Fully automatic**: the AI submits by itself. If a job needs your input, it is skipped and listed under **Needs attention** so the rest of the queue keeps going.
5. Open **Needs attention** to answer the open questions, or to sign in when a site needs it. The job goes back into the queue automatically.

**Fill a form or a profile page**: open the page and click **Fill this page**. Filled fields are outlined in green; nothing is submitted. To update your profile on every site at once, use **Sites → Sync profile**.

**Track progress**: click the board icon at the top of the panel. Drag cards between Applied, Viewed, In talks, Interview, Offer and Rejected, add interview times and notes, and use **Export CSV** to open it in Excel.

## Good to know

- **Go slow on purpose.** Most job sites don't allow automated applying, and fast, high-volume applying can get an account restricted. Keep **Ask before submit**, leave at least 40 seconds between jobs, and stay under about 40 a day. You can change these under **Settings → Pace**. A few well-matched applications usually beat a hundred generic ones.
- **Check before you approve.** The AI only uses what's in your profile and Q&A, but read each form before you click **Approve and submit**.
- **Back up before updating.** Go to **Settings → Backup → Export all data** first. Then remove the old version in `chrome://extensions`, load the new folder, and import your backup. Exports don't include your API key.
- **New versions** are posted on the [download page](https://github.com/Hector-zhiyu/job-helper/releases/latest).

**FAQ**

- **A site's search or apply button isn't detected.** Sites change their layouts. With AI connected, Job Helper reads the page itself. Without AI, use **Fill this page** and copy fields manually from **This page → Copy manually**.
- **The AI stopped and says it needs me.** It stops for sign-ins, CAPTCHAs and questions it can't answer. Handle it on the page, then click **Done, continue**.
- **Which profile does a site use?** By default, sites in mainland China use your Chinese profile and other sites use your English one. You can change this in **Sites** by opening a site and setting *Profile to use on this site*.
- **Is my data shared?** Your data stays in your browser. Page content and profile details go only to the AI provider you connected.

Questions or bugs: open an issue on [GitHub](https://github.com/Hector-zhiyu/job-helper/issues).
