# Demonstration and evaluation

## Five-minute walkthrough

1. Select Try demo. Explain the source of the synthetic counts. Select Pending review and open the sample policy record.
2. Record a synthetic review note and choose a verdict. Assign likelihood and impact. Compare the calculated score with your human severity.
3. Under AI Analysis, record a remediation note. In shared mode with a configured model, compare the explanation and remediation drafts with the original evidence. Never accept an AI claim automatically.
4. Under Reports, select the demo assessment. Check the list against the human verdicts. Write a short executive summary and export the PDF. Compare the HTML and JSON copies.
5. Open Audit Logs, then Exit demo. Check that personal records are unchanged.

## Test protocol

| Area | Expected result | Evidence to retain |
| --- | --- | --- |
| URL registration | Single URL, normalized hostname, duplicates refused | Screenshot |
| Scope | Expired approval prevents a new assessment | Test output |
| Shared storage | Sign in again after restart and retrieve records | Record ID and time |
| Access | Admin creates an assessor. Assessor receives 403 for user management | Test output |
| Conflict | A stale shared revision returns 409 | Test output |
| Evidence | A placeholder cannot confirm a finding | Test output |
| Verification | Verified fixed requires a confirmed verdict and retest note | Test output |
| Reports | Only confirmed records included. Raw attachments and AI drafts excluded | Redacted export |
| AI | Both finding drafts and a count-based summary are reviewed separately | Model name, counts, reviewer notes |
| Usability | Participant completes workflow without help | Completion time and feedback |

Record actual outcomes separately. A simulated model tests request handling only. It cannot demonstrate model quality. For each real draft, mark factual accuracy, usefulness and unsupported claims. Preserve the assessor's edits. Record failed tasks and incomplete responses.

## Participant questionnaire

Use a scale from 1 (strongly disagree) to 5 (strongly agree). Allow not applicable.

- I could tell which workspace held my records.
- I could register an application and locate its assessment.
- I could distinguish pending results from confirmed findings.
- I could see which text was AI generated.
- I could record a retest and locate it in the report.
- I understood which findings the report would include.

Ask which step was most confusing and what the participant would change. Use voluntary feedback and report only collected responses.

## Repeatable checks

Run npm.cmd --prefix backend test and npm.cmd --prefix frontend run lint, then npm.cmd --prefix frontend run build. On Windows with MySQL 8.4 run node backend/local.cjs --test. With Playwright and Chrome available, set SHIELD_BROWSER_TEST=1 for the shared browser check. The test appends synthetic data only to the isolated test instance. See the README for offline checks.
