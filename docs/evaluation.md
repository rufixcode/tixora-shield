# Demonstration and evaluation

## Five-minute walkthrough

1. Select Try demo. Explain the source of the synthetic counts. Open Findings > Verification and inspect the sample error message.
2. Record a synthetic review note and choose a verdict. Assign likelihood and impact. Compare the calculated score with your human severity.
3. Under Findings > AI Analysis, record a remediation note. In shared mode with a configured model, compare the explanation and remediation drafts with the original evidence. Never accept an AI claim automatically.
4. Under Reports, select the demo assessment. Check the list against the human verdicts. Review the automatic executive summary and export the PDF. Compare the HTML and JSON copies.
5. Open Settings > Audit Logs, then Exit demo. Check that personal records are unchanged.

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

## Final project evidence checklist

Use the instructor-approved application only. The class brief (pages 3-5) permits existing tool outputs. Do not scan public sites or university networks. Keep credentials, personal information and confidential content out of both reports and public AI services.

| Requirement | What to demonstrate and retain |
| --- | --- |
| Scope | Owner approval, dates, exact included and excluded assets and test accounts |
| Technical sources | Redacted Nmap XML and ZAP JSON, source dates, matching scope, hosts, ports, services and endpoint evidence where available |
| Assessment | Record the evidence, expected behavior, actual behavior and limitations for access control, input validation, exposed files and information disclosure. Demonstrate at least three. A planned category or empty count does not establish coverage. |
| AI | Capture real model outputs for at least two functions, including the model identifier, interpretation, suggested regression checks or remediation, plus assessor corrections. A mock response is not evidence of model quality. |
| Verification | Keep the rationale for each decision, severity, likelihood, impact, remediation and retest evidence. Do not promote hypothetical issues. |
| Reports | Retain the final reviewed PDF and compare the count and deductions against the confirmed open issues. Distinguish project weights from standardized risk scores. |
| Deployment | Demonstrate the updated deployed app, signed-in persistence and report download. Preserve screenshots with sensitive data removed. |

For the submission on page 6, include the proposal, architecture and database documentation, source and deployment, security assessment evidence, reviewed final report and presentation. Each member should demonstrate their contribution and explain limitations. Demo data is for rehearsal only.
