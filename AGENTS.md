# Working on this repository

OpenSchedule is a construction scheduler that runs in the browser, with an MCP server that uses the same code. Plain JavaScript, no build step, no dependencies.

To use OpenSchedule rather than change it, read [llms.txt](llms.txt) or [skills/openschedule/SKILL.md](skills/openschedule/SKILL.md).

## Layout

- `src/engine.js` calculates dates. `src/core.js` reads, checks and changes a schedule. Everything else builds on these two.
- `src/ai.js` holds the text formats for AI assistants, shared by the app and the server. `src/ask.js` is its screens.
- `src/app.js`, `dialogs.js`, `work.js`, `ask.js` and `field-page.js` are the screens. The other files in `src` also run in Node.
- `mcp/server.js` has the tools, the MCP protocol, the local HTTP mode and the command line. `mcp/view.js` is the chart it can show in a conversation.
- `src/report.js` writes the update report. `src/jobs.js` has the one-page summary and the view across jobs, `src/pages.js` their screens.
- `mcp/sync.js` sends to and fetches from Procore and Autodesk.

## Commands

    npm start            # the app on http://localhost:5176
    npm test             # calculations, files and the MCP server
    npm run test:e2e     # the app in Chrome; needs: npm i --no-save playwright-core
    npm run mcpb         # the Claude Desktop extension

## Rules

- Do not add dependencies or accounts. The page never connects to anything: its security policy blocks that, and it is a promise to users. Only `mcp/sync.js` calls out, to Procore or Autodesk, and only with a sign-in in the settings.
- Sending to an outside service always shows what would be replaced first.
- Text from files is only ever set as text, never as HTML.
- A change is made on a copy and kept only if the schedule can still be calculated.
- Errors a person can act on are `ScheduleError`, in plain words. Say what was assumed or left out.
- Labels go in `src/i18n.js` in all 13 languages.
- A new source file goes in `index.html`, `sw.js` and, if the server uses it, `files` in `package.json`. The tests check this.
- The formats in `llms.txt` and `SKILL.md` are copied from `src/ai.js`. The tests check that they match.
