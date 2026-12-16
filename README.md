# Tixora Shield

## Recommended Windows startup

From the project root run **.\Start-Shield.cmd local** in PowerShell. The launcher uses the existing MySQL 8.4 binaries installed with Local on this PC. On another Windows PC set SHIELD_MYSQL_BIN to the MySQL 8.4 bin directory. The local option creates a separate MySQL instance on 127.0.0.1 port 33317 and applies migrations. Keep the terminal open. The first run asks you to choose an administrator email and a 12–128 character password. Typing the password shows no characters.

Open http://127.0.0.1:3000, choose Settings and sign in. Administrators can create assessors in Settings. Sign out before leaving a shared workstation. Browser refresh returns to browser mode. Use the same launcher and browser address for subsequent sessions.

Choose Try demo to explore synthetic data without signing in. Exit demo or reload to discard demo edits. Never put actual case records in the demo.

## Other start options

For a private browser workspace, open frontend/dist/Tixora-Shield.html in Chrome. If missing, run npm.cmd --prefix frontend ci and npm.cmd --prefix frontend run build. Keep the file in the same location. Browser storage can be cleared and file storage behavior depends on the browser. Treat a change of browser, address, port or file location as a separate workspace.

For the local server, use Start-Shield.cmd at the project root with Node.js and the environment files described in docs/database-setup.md. The standard URL is http://127.0.0.1:3000. Use Start-Shield.cmd shared with Docker Desktop running to start MySQL and apply pending migrations. The shared launcher prompts for a first administrator. Sign in before recording shared work. The standalone copy cannot sync across origins.

## First assessment

1. Open Targets, choose Add target and save the website URL. Before creating an assessment, choose Edit to record the owner, environment and written authorization and select In scope.
2. Under Assessments, create a record against that target. Review the proposed categories and enter dates, assessor and limitations.
3. Add observations or import an existing Nmap XML report under Reconnaissance. Under Vulnerabilities add findings or import an existing ZAP JSON report. Choose only files for this assessment. Importing the same result file again creates additional records.
4. Open Review finding. Replace any placeholder with redacted evidence, classify risk, and record the human decision. Record retest results here too.
5. Under AI Analysis, save final remediation manually. Signed-in users can request advisory drafts after [local AI setup](docs/local-ai.md). Check all suggestions independently.
6. Under Reports, select an assessment and review any summary draft and download PDF, JSON or printable HTML. The direct PDF contains rendered pages. Use HTML for selectable text. Open HTML and use Print then Save as PDF. Exports contain confirmed findings only. They are not full backups.

## Remediation and reports

Under Vulnerabilities, open Review finding. Set an owner, due date, remediation status, likelihood and impact. The secondary risk score multiplies the two ratings (Low 1, Medium 2, High 3). It does not set the human severity. Verified fixed requires a confirmed finding and a retest note. Findings in AI Analysis are ordered by severity then score.

See [evaluation and demonstration](docs/evaluation.md) for acceptance checks and [database setup](docs/database-setup.md) for storage details.

## Verification

Run npm.cmd --prefix backend test and npm.cmd --prefix frontend run lint. With Playwright available to Node and Chrome installed, run node tests/browser.cjs from the root against the local server. Set OFFLINE_TEST=1 to serve compiled assets inside the isolated test browser instead. Set TEST_URL to the standalone file URL to check that build directly. Tests use synthetic data.
