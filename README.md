# <img src="assets/icon.svg" width="34" height="34" alt=""> OpenSchedule

By [Constructelligence](https://constructelligence.co).

**Open a construction schedule and see what is driving the finish.** A free, open-source scheduler for construction. It opens
Primavera P6 and Microsoft Project files, works out the dates with the critical path method, and shows where the days went. No
account, no upload: files are read in your browser.

**[Open the live demo](https://constructelligence-lab.github.io/openschedule/)** and choose *See an example*, or open your own file.

![An example job is opened, an activity is lengthened and the finish moves, then crews are leveled, cash flow, the look-ahead, a foreman's update page, health, progress and delay pages, and a PDF with a company logo and watermark](assets/demo.gif)

The jobs and companies in these pictures are made up.

## Screenshots

| | |
| --- | --- |
| **Color by trade**, and pick one out <br> ![Bars colored by trade, with electrical work picked out, the rest dimmed and the filter open](docs/filter.png) | **What drives it**: the path to one activity <br> ![The chain of work that decides when final paint can happen, with everything else dimmed](docs/path.png) |
| **Look-ahead**, with roadblocks <br> ![Three-week look-ahead with each activity's trade, float and roadblocks](docs/lookahead.png) | **Health**: the DCMA checks and building sequence <br> ![Health page listing schedule checks that pass or need a look](docs/health.png) |
| **Progress**: where the days went <br> ![Progress page showing the work that lost days and the finish date at each update](docs/progress.png) | **Delays**: test one before adding it <br> ![A ten-day delay is tested and moves the finish 14 calendar days](docs/delay.png) |
| **Crews**: who is booked beyond what you have <br> ![Crews page listing four overbooked crews above a workload chart for each, with days over the limit in red](docs/crews.png) | **Leveling**, tried before it is kept <br> ![Leveling dialog showing three activities move, the finish five days later, and nothing left overbooked](docs/level.png) |
| **Cost**: cash flow and earned value <br> ![Cost page with budget, spending by month and a running total on early and late dates](docs/cost.png) | **A foreman's update page**, opened from a link <br> <img src="docs/phone.png" width="260" alt="Phone page where a foreman marks framing 70 percent done and says two door frames are missing"> |
| **Your company's logo, color and details** <br> ![Company details with a preview of the printed header and footer](docs/company.png) | **The PDF**, with a watermark <br> ![A bar chart PDF with a company logo and a For review watermark](docs/pdf.png) |
| **A first schedule from size and type** <br> ![Form asking for building type, country, floor area, floors and structure](docs/build.png) | **The schedule**, critical work in red <br> ![Bar chart of a clinic fit-out running five days late](docs/schedule.png) |

## Run it

Use the [live demo](https://constructelligence-lab.github.io/openschedule/), or download this repository and open `index.html`, or run
`npm start` and go to http://localhost:5176/. There are no dependencies to install.

To keep it as an app, open the live demo and choose *More > Install app*. It then has its own window and works without a connection.
In Chrome and Edge the installed app can also open schedule files straight from your file browser.

## What it does

| | |
| --- | --- |
| **Opens and saves** | Primavera P6 `.xer` and `.xml`, Microsoft Project `.mpp` (2007 and later) and `.xml`, Excel (`.xlsx` and the older `.xls`), CSV, and milestones to a calendar (`.ics`). Saves PDF from A4 to Arch D. On import it says how many of the file's own dates it reproduced |
| **Keeps what is in a P6 file** | Activity codes, custom fields, resources, rates, costs and notebooks are read, shown and written back. Parts the app does not show, such as steps, documents and risks, are kept and returned with their original record numbers. Filter, color and group by any code, field or crew, and add your own |
| **Plans crews** | How many you have of each crew, machine and material, a workload chart for each, and a warning for every stretch when one is overbooked. Leveling delays work until its crew is free, using spare time only or letting the finish move, and shows the result before you keep it |
| **Follows the money** | Fixed costs, crew rates and actual costs. Cash flow by month or week on early and late dates, and earned value against the baseline: SPI, CPI and the likely total |
| **Hears from the field** | Send a foreman a link to their work. On a phone they mark what started, finished or is stuck, and add photos, with no account. They send back a file or a link, you see each change beside the schedule, and nothing changes until you approve it. Progress can come from another schedule file the same way |
| **Works with other tools** | Sends to and fetches from [Procore and Autodesk](#procore-and-autodesk) through the MCP server or command line. An IFC4 work schedule for BIM tools, a CSV for Navisworks TimeLiner, and plain tables for Power BI |
| **Shows what you ask for** | Filter by status, trade, location, group, crew, code, dates, float, missing links and more, and hide or dim the rest. Follow what drives an activity, or everything that waits for it. Color bars and group rows by trade, location, float or slip. Mark activities with a highlighter. Save views, and print them to PDF |
| **Carries your brand** | Your logo, color and contact line on PDF and Excel files, and a watermark on PDFs: Draft, For review, Not for construction, your logo or your own words. These details stay in your browser |
| **Makes schedules** | From the size and type of building, with the working week and national holidays of 31 countries, from a contract, from four templates, from a list you paste, one line at a time (`Hang drywall, 5d, after A1060`), or with an AI assistant |
| **Reads contracts** | A PDF, Word or text contract: start date, contract time, completion dates, milestones, damages and working hours, each with the sentence it came from. You tick what is right before a schedule is made. Printed schedules in PDF open too |
| **Edits quickly** | Type in the table, drag bars, draw a link from one bar to the next, change many activities at once, copy and paste rows to and from Excel, group and reorder, undo and redo |
| **Shares** | A link that holds a copy of the schedule, a file, or an email draft with the PDF, Excel or schedule file attached. The app sends and uploads nothing itself |
| **Calculates** | Several work calendars, holidays and weather days; FS, SS, FF and SF links with lead and lag; constraints; retained logic or progress override; total and free float; the longest path |
| **Explains slippage** | Which work lost or won back days, before starting or while working, adding up to the whole slip. On-time starts and finishes, days lost by trade, and the finish if the work left goes at the pace of the work done |
| **Compares versions** | Two versions side by side: what moved, lost float, critical path changes and edits worth asking about. Every update is split into movement from the work and movement from edits. Copes with renumbered activities. Exports to Excel |
| **Plans the week** | Look-ahead, weekly promises, percent plan complete, reasons for misses, and a roadblock log |
| **Writes the update report** | A Word file with the finish, what moved it, work done, the critical path, every edit, roadblocks and the weeks ahead. The reasons are left as marked gaps for you to fill in |
| **Sums up for an owner** | The whole job on one page: a bar for each phase, place or trade, the milestones, and how the finish compares with the contract and baseline. On screen or as a PDF with your logo |
| **Shows every job** | Several schedules side by side: finish against contract, slip, next milestone, checks passed, and dates when the same trade is needed on two jobs. Downloads to Excel |
| **Goes back** | Earlier versions are kept as you work, in your browser, and at every data date, in the file. Going back can be undone |
| **Shows locations** | Each crew moving through floors or areas, and where two trades share a place. Repeats a typical floor with its logic |
| **Tests delays** | Puts a delay into the logic and recalculates. Reads changes that ask for time from [OpenChangeOrder](https://github.com/constructelligence-lab/openchangeorder) |
| **Weighs the finish** | Up to 1,000 simulated runs: the date 80% of runs met, the chance of the contract date, and the work that decides it |
| **Checks quality** | The DCMA 14 points, with your contract's own limits if it sets them, and construction checks such as board before the building is dry or walls closed before inspection |

## Use it with an AI assistant

Dates always come from the calculation here, not from the AI. There are four ways to connect one; **More > Connect AI** in the app writes the
exact command for you.

**1. As tools (MCP).** The server lets Claude, Codex, VS Code, Cursor and other MCP clients create, update and check schedules in one folder you name.
It needs Node 18 or later, has no dependencies and makes no network calls unless you [connect Procore or Autodesk](#procore-and-autodesk).

```
claude mcp add openschedule -e SCHEDULE_DIR=/path/to/schedules -- npx -y github:constructelligence-lab/openschedule
```

On Windows, put `cmd /c` before `npx`. For other clients:

```json
{
  "mcpServers": {
    "openschedule": {
      "command": "npx",
      "args": ["-y", "github:constructelligence-lab/openschedule"],
      "env": { "SCHEDULE_DIR": "/path/to/schedules" }
    }
  }
}
```

For Claude Desktop there is an extension to double-click: [openschedule.mcpb](https://constructelligence-lab.github.io/openschedule/openschedule.mcpb). For
clients that want an address, add `--http` to the command to serve `http://127.0.0.1:5177/mcp`, on this computer only.

Then ask, for example, *"Build a schedule for a two-storey clinic starting 2 March"*, *"Import june.xer and tell me what moved since may.xer"*,
*"Who is overbooked in June, and what would leveling do?"* or *"Write this month's update report"*. There are 49 tools, three more once Procore or Autodesk is connected, and three ready-made prompts.
An assistant can try a list of changes and show the effect before saving, and in clients that support MCP Apps it can show the bar chart in the
conversation. It can write an email draft, but never sends it.

**2. In any AI chat, with no setup.** **More > Ask an AI** copies your schedule as text with a question. Paste the answer back and the app shows
each change and its effect on the finish. Tick the ones you want; nothing changes before that. What you paste into an AI chat goes to that service.

**3. With a link.** An assistant can write a link that opens a schedule in the app for you to look over. [llms.txt](llms.txt) explains how, and
[the file format](schema/openschedule.schema.json) is published as JSON Schema.

**4. From a command line or your own code.** `npx -y github:constructelligence-lab/openschedule help` lists the commands. `tools --for openai`,
`anthropic` or `gemini` prints the tools in the form each API takes. [SKILL.md](skills/openschedule/SKILL.md) is a ready-made skill for coding agents.

**Watch it work:** in Chrome or Edge, **More > Connect AI** also links the page to a file in the folder. The assistant's changes appear in the app,
and yours are saved for it. In browsers with the experimental WebMCP feature, an assistant can read the open schedule and suggest changes, which you approve.

## Procore and Autodesk

By hand, export a Primavera `.xer` file and import it in either one. To do it directly, use the MCP server or the command line with your own sign-in.
The web page never connects to anything.

| | Procore | Autodesk Build |
|---|---|---|
| Send the schedule | Yes, to Scheduling or the older Schedule tool | Yes, as a new version of the file in *Schedule tool files* |
| Bring back progress | Yes: started, finished and percent complete, for you to approve | No. Autodesk publishes no way to read it |
| Fetch the file there | Older Schedule tool only | Yes |

**1. Get a sign-in.** It belongs to your company, so an administrator usually has to do this.

- *Procore:* in the [developer portal](https://developers.procore.com), create an app with a service account (client credentials). Install it in your company, then give it access to the project and to its schedule tool.
- *Autodesk:* in [Platform Services](https://aps.autodesk.com), create an app with the Data Management API. An account administrator then adds its client ID under *Custom Integrations*. In the project, create or import a schedule once by hand, so that the folder exists.
  Autodesk's guides disagree on whether an app sign-in may upload files here. If it is refused, use a person's token in `APS_ACCESS_TOKEN`.

**2. Put it in the settings** beside `SCHEDULE_DIR`. For Claude Desktop, the extension has boxes for these.

| Setting | |
|---|---|
| `PROCORE_CLIENT_ID`, `PROCORE_CLIENT_SECRET`, `PROCORE_COMPANY_ID` | Procore |
| `PROCORE_ENVIRONMENT` | `sandbox` to practice; `production` unless set |
| `APS_CLIENT_ID`, `APS_CLIENT_SECRET` | Autodesk |
| `PROCORE_ACCESS_TOKEN`, `APS_ACCESS_TOKEN` | A token you already have, instead of an ID and secret |

**3. Ask, or use the commands.**

```
npx -y github:constructelligence-lab/openschedule call find_project '{"service":"procore","search":"clinic"}'
npx -y github:constructelligence-lab/openschedule call send_to_project '{"service":"procore","project":"123","file":"clinic.schedule.json"}'
```

`send_to_project` only says what would be replaced. Add `"send": true` to send. **Sending replaces the schedule everyone on that project sees.**
`fetch_from_project` writes a file into your folder and changes no schedule; `review_update` shows what came back so you can approve it.

It runs when you ask, not by itself. The sign-in stays in your settings and goes only to Procore or Autodesk.

## Languages

English, Spanish, French, German, Portuguese, Italian, Polish, Turkish, Arabic, Hindi, Chinese, Japanese and Korean. The app follows
your browser; change it under **More > Language**. Spreadsheets with column headings in most of these languages open too.

The translations were machine-written and have not been checked by native speakers in the trade. Some longer explanations are still in
English. A schedule built from size and type is written in your language. The building sequence check reads those names, but not other
wording that isn't English. Corrections are welcome in
[src/i18n.js](src/i18n.js), one row per phrase.

## How far to trust it

- **Tested against Primavera P6 on one real file** (83 activities): as opened, 76 of 83 dates match but only 3 of 83
  floats. Four activities start later in the file than their logic requires, which usually means leveling, and that shifts the float
  of everything around them. With those four gaps allowed for, 83 of 83 dates and 81 of 83 floats match.
  That file has one working calendar and no lag. Mixed calendars and lag are tested against a separate hour-by-hour calculation, not
  against P6.
- **Exports have not been opened in Primavera P6, Microsoft Project, Navisworks or Power BI**, only read back here. The IFC file passes the IfcOpenShell validator. Check the first one you send. If you have
  P6, `npm run check:p6 -- file.xer` compares its dates with ours.
- **Schedules built from size and type are a starting point.** The durations come from rough outputs, not records from real jobs. Replace
  them before anyone relies on the dates. State and local holidays are not included, and holidays set by the moon can be a day out.
- **Contract reading is a first pass, not legal advice.** It looks for common wording in English, Spanish, French and German, and has only been tried
  on sample text we wrote. It can miss a term or misread one, so compare every finding with the contract. Scanned pages have no text to
  read and are refused.
- **A share link is not private.** Anyone with the link can open the copy, and very large schedules need a file instead.
- Email drafts have been checked as files, not opened in Outlook or Apple Mail.
- **`.mpp` files open here but save as Project XML.** Only Project can write an `.mpp`: open the XML in Project and use *Save As*. Task IDs, priorities, typed dates, custom columns, crews and calendars are kept.
  Files from Project 2003 and earlier, and files that need a password to open, are refused.
- **What an `.mpp` loses:** splits in a task, baselines 1 to 10, links into other project files, people's own calendars, views and formatting. Keep the original.
- **How `.mpp` reading was checked:** against 164 files that Project had also saved as XML, the names, dates, durations, links, costs, crews and calendars of all 3,548 tasks matched. Microsoft does not publish the format, so an unusual file may still be misread. Where things sit in the file was learned from [MPXJ](https://www.mpxj.org); none of its code is used. Check the dates on yours.
- Excel and PDF schedules come in many layouts. The reader looks for the headings, groups, dates and links, and lists what it worked out or left out. Check that list.
- A PDF needs real text. Scanned pages need OCR first. Most PDFs do not print the links between activities, so add those yourself.
- **Leveling is a rule of thumb.** It gives a workable order, least room first, not a proven shortest one, and P6 will often choose differently. Resources never move dates until you ask for it.
- **Costs are spread evenly** over each activity's working days. Deposits, retainage and payment terms are not included, so cash flow shows when cost is incurred, not when money leaves the bank.
- **Field updates are not signed.** Anyone who has the link can see the work listed in it and could write a reply, so check who it came from. The links need a copy of the app on a website, such as the public one, and very long links can be cut by some message apps.
- **One person at a time.** There are no accounts and no shared live editing. Send files, links or field updates instead.
- **The Procore and Autodesk connection has not been tried on a real account.** It follows their published guides and is tested against stand-ins. Try it on a test project first.
- **All jobs compares trade names, not companies.** It does not link activities across jobs or level crews between them. The schedules stay in one browser.
- **AI connections were tested with the official MCP library, not in each assistant.** ChatGPT and Claude on the web need a server on the internet, which this is not: use *Ask an AI* there.
- **The Word report has been checked as a file and opened on a Mac, not in Word.** Read it before you send it.
- Photos and the kept parts of P6 files stay in your browser's storage. Save the schedule as a file to keep them for good.
- Finish risk covers how long the planned work takes, not events missing from the schedule.
- Delay and slippage results come from the logic in the file. Whether time is owed depends on the contract, concurrent delay and cause.

## Develop

```
npm test                                   # calculations, files, analysis, MCP
npm i --no-save playwright-core
npm run test:e2e                           # the app, in Chrome
npm run demo                               # the GIF, screenshots and icons above (macOS)
```

`src/engine.js` calculates, `core.js` edits, `formats.js` reads and writes files, `analyze.js` holds the analysis, `views.js` filters, paths and colors, `tables.js` finds a schedule in a spreadsheet or PDF,
`places.js` the working weeks and holidays,
`resources.js` crews and leveling, `cost.js` cash flow and earned value, `p6.js` and `p6xml.js` what P6 files carry, `exchange.js` files for other tools, `field.js` updates from site,
`build.js` the first schedule, `contract.js` reads contracts, `report.js` the update report, `jobs.js` the one-page summary and the view across jobs, `pages.js` their screens, `mcp/sync.js` Procore and Autodesk, `ai.js` the text formats for AI, `share.js` makes links and email drafts, `pdf.js` the PDF, and `app.js` draws.

MIT license. PDF reading uses [PDF.js](https://mozilla.github.io/pdf.js/), Apache 2.0, in `vendor/pdfjs`.
