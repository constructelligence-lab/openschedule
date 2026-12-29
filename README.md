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
| **Opens and saves** | Primavera P6 `.xer` and `.xml`, Microsoft Project `.xml`, Excel (`.xlsx` and the older `.xls`), CSV, and milestones to a calendar (`.ics`). Saves PDF from A4 to Arch D. On import it says how many of the file's own dates it reproduced |
| **Keeps what is in a P6 file** | Activity codes, custom fields, resources, rates, costs and notebooks are read, shown and written back. Parts the app does not show, such as steps, documents and risks, are kept and returned with their original record numbers. Filter, color and group by any code, field or crew, and add your own |
| **Plans crews** | How many you have of each crew, machine and material, a workload chart for each, and a warning for every stretch when one is overbooked. Leveling delays work until its crew is free, using spare time only or letting the finish move, and shows the result before you keep it |
| **Follows the money** | Fixed costs, crew rates and actual costs. Cash flow by month or week on early and late dates, and earned value against the baseline: SPI, CPI and the likely total |
| **Hears from the field** | Send a foreman a link to their work. On a phone they mark what started, finished or is stuck, and add photos, with no account. They send back a file or a link, you see each change beside the schedule, and nothing changes until you approve it. Progress can come from another schedule file the same way |
| **Works with other tools** | An IFC4 work schedule for BIM tools, a CSV for Navisworks TimeLiner, and plain tables for Power BI |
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
| **Shows locations** | Each crew moving through floors or areas, and where two trades share a place. Repeats a typical floor with its logic |
| **Tests delays** | Puts a delay into the logic and recalculates. Reads changes that ask for time from [OpenChangeOrder](https://github.com/constructelligence-lab/openchangeorder) |
| **Weighs the finish** | Up to 1,000 simulated runs: the date 80% of runs met, the chance of the contract date, and the work that decides it |
| **Checks quality** | The DCMA 14 points, and construction checks such as board before the building is dry or walls closed before inspection |

## Connect an AI assistant

The MCP server lets Claude and other assistants create, update and check schedules with the same calculations as the app. It needs
Node 18 or later, has no dependencies and makes no network calls. It can only reach the folder you name.

```
claude mcp add openschedule -e SCHEDULE_DIR=/path/to/schedules -- node /path/to/openschedule/mcp/server.js
```

For Claude Desktop, Cursor and others:

```json
{
  "mcpServers": {
    "openschedule": {
      "command": "node",
      "args": ["/path/to/openschedule/mcp/server.js"],
      "env": { "SCHEDULE_DIR": "/path/to/schedules" }
    }
  }
}
```

Then ask, for example, *"Build a schedule for a two-storey clinic starting 2 March"* or *"Import june.xer and tell me what moved since
may.xer"*, or *"Who is overbooked in June, and what would leveling do?"* There are 42 tools and three ready-made prompts: build a schedule, review an update, prepare the weekly meeting.
It can also read a contract, export a branded PDF and write an email draft. It never sends the email.

**Watch it work:** in Chrome or Edge, **More > Connect AI** links the page to a file in that folder. The assistant's changes appear in
the app, and yours are saved for it. With any other AI chat, copy the schedule as text or paste a list back.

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
- `.mpp` files cannot be read. In Project, use *Save As > XML*.
- Excel and PDF schedules come in many layouts. The reader looks for the headings, groups, dates and links, and lists what it worked out or left out. Check that list.
- A PDF needs real text. Scanned pages need OCR first. Most PDFs do not print the links between activities, so add those yourself.
- **Leveling is a rule of thumb.** It gives a workable order, least room first, not a proven shortest one, and P6 will often choose differently. Resources never move dates until you ask for it.
- **Costs are spread evenly** over each activity's working days. Deposits, retainage and payment terms are not included, so cash flow shows when cost is incurred, not when money leaves the bank.
- **Field updates are not signed.** Anyone who has the link can see the work listed in it and could write a reply, so check who it came from. The links need a copy of the app on a website, such as the public one, and very long links can be cut by some message apps.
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
`build.js` the first schedule, `contract.js` reads contracts, `share.js` makes links and email drafts, `pdf.js` the PDF, and `app.js` draws.

MIT license. PDF reading uses [PDF.js](https://mozilla.github.io/pdf.js/), Apache 2.0, in `vendor/pdfjs`.
