# Tixora Shield

## Recommended Windows startup

From the project root run **.\Start-Shield.cmd local** in PowerShell. The launcher uses the existing MySQL 8.4 binaries installed with Local on this PC. On another Windows PC set SHIELD_MYSQL_BIN to the MySQL 8.4 bin directory. The local option creates a separate MySQL instance on 127.0.0.1 port 33317 and applies migrations. Keep the terminal open. The first run asks you to choose an administrator email and a 12–128 character password. Typing the password shows no characters.

Open http://127.0.0.1:3000, choose Settings and sign in. Administrators can create assessors in Settings. Sign out before leaving a shared workstation. Browser refresh returns to browser mode. Use the same launcher and browser address for subsequent sessions.

Choose Try demo to explore synthetic data without signing in. Exit demo or reload to discard demo edits. Never put actual case records in the demo.

## Other start options

For a private browser workspace, open frontend/dist/Tixora-Shield.html in Chrome. If missing, run npm.cmd --prefix frontend ci and npm.cmd --prefix frontend run build. Keep the file in the same location. Browser storage can be cleared and file storage behavior depends on the browser. Treat a change of browser, address, port or file location as a separate workspace.

For the local server, use Start-Shield.cmd at the project root with Node.js and the environment files described in docs/database-setup.md. The standard URL is http://127.0.0.1:3000. Use Start-Shield.cmd shared with Docker Desktop running to start MySQL and apply pending migrations. The shared launcher prompts for a first administrator. Sign in before recording shared work. The standalone copy cannot sync across origins.

## Class assessment workflow

1. Under Assessments, open Targets. Record the approved application, included and excluded assets, approval reference and expiry. Use test accounts and synthetic records only. The dashboard can register a URL with written approval for a single-URL scope.
2. Import redacted, authorized Nmap XML and ZAP JSON from the dashboard. Review the saved inventory under Assessments > Reconnaissance. The project processes saved output and does not run public website checks.
3. Under Findings, inspect each alert and its evidence. Open AI Analysis to request interpretation, defensive unit-test suggestions and remediation. The model receives a CWE code and severity or aggregate counts. Compare its drafts to actual evidence and record corrections.
4. Open Verification. Confirm only after checking evidence and severity, reject unsupported alerts or defer the decision. A quick decision records the assessor's attestation. Explain any change of severity. Record retest notes before marking a confirmed finding verified fixed.
5. Open Reports and select the assessment. The preview, summary and score are prepared automatically. Review the wording, then download PDF, HTML or JSON. AI summaries require explicit approval. Settings > Audit Logs shows recorded activity.

The custom score starts at 100 and deducts 25, 12, 5, 1 or 0 per open confirmed Critical, High, Medium, Low or Informational finding, floored at zero. One High, one Medium and three Low deduct 20. Pending reviews make a score provisional. No decisions or pending reviews with no deductions give no rating. A score is neither a safety probability nor proof of test coverage. Same-URL comparisons use current assessment records, not immutable history.

## Quick review from the dashboard

Enter a website address and choose **View results** to look up saved assessments. This lookup does not scan the site. Missing records mean the security status is unknown. Choose **View sample results** for a fictional review with a pending SQL injection alert. Expand an alert to read its evidence, potential impact and suggested fixes.

Select **Import or create assessment**. Choose a saved assessment or start a new one from an approved target. You can attach a saved ZAP JSON report and a saved Nmap XML report together, up to 2 MB each. For a new website, a single-site ZAP export with a site name can prefill the URL. Check it against your written approval. Record the reference and confirm scope once. Use the full target editor for custom boundaries and expiry. Check all files belong to the target, especially XML files with IP addresses.

Select **Import & analyze** to see prioritized results. Imported alerts remain pending until an assessor reviews supporting evidence. Without files, you can create the assessment and enter findings manually. Choose **View results** to reopen saved results. An AI summary generated in results follows you to **Export report** for review.

## Manual assessment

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

## AI review in shared results

Sign in, open an assessment with findings and select **Generate AI review**. The configured model receives the calculated score, pending and fixed counts, open severity totals and up to 30 grouped CWE and severity counts. Free-text evidence, titles, hostnames, URLs and assessor notes are excluded. Pending items are counted only. The review cannot determine whether a vulnerability exists.

The latest draft, provider, time and input summary are saved on the shared assessment. Regenerating replaces that draft. Select **Review for export**, compare the text against the evidence and check the approval box to include it in that export. A changed input summary requires regeneration. Review again after changes to evidence even if the counts are unchanged.

For Groq, configure SHIELD_AI_PROVIDER=groq and GROQ_API_KEY on the backend only. GROQ_MODEL is optional. Keep secrets out of Git and the frontend. Restart the backend after changes. The standalone HTML preview does not call Groq.
