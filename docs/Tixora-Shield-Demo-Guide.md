# Tixora Shield Demo Guide

## Live public check

Sign in and open **Reconnaissance**. Check `https://tixora-self.vercel.app/`, then select **Tixora Public Homepage Review** and save the result as an observation if you want to keep this run. An earlier live run returned HTTP 200 and was saved. Choose the same assessment on **Dashboard** and click **Run analysis**.

## Login review sample inputs

Use an approved test instance and synthetic accounts. The sample finding is fictional.

| Screen | Field | Input |
|---|---|---|
| Targets | Application name | Tixora — Login Test Instance |
| Targets | Base URL | Your actual approved local or staging Tixora URL |
| Targets | Owner | Tixora project team |
| Targets | Hosting environment | Local development or approved staging |
| Targets | Authorization reference, approver, expiry | Actual approval reference, approver, and expiry if one applies |
| Targets | In scope | Approved host, port, login page, sign-in and sign-out with synthetic accounts |
| Targets | Out of scope | Public deployment for login testing, real accounts, payment and third-party systems |
| Targets | Scope status | In scope once authorization is confirmed |
| Assessments | Title | Tixora Login Page Review — Demo |
| Assessments | Target | Tixora — Login Test Instance |
| Assessments | Status | In progress |
| Assessments | Assigned assessor | Novy Nicole R. Magtuba or the teammate running the demo |
| Assessments | Categories | Authentication, login form validation, and password visibility |
| Assessments | Start and completion dates | Use the actual demo date. Leave completion blank until finished. |
| Assessments | Notes | Demonstrate recording login observations, reviewing a synthetic finding, and preparing a report. |
| Reconnaissance | Assessment | Tixora Login Page Review — Demo |
| Reconnaissance | Asset, service, port, protocol | Login page, Web application, and the real test instance port and protocol |
| Vulnerabilities | Assessment | Tixora Login Page Review — Demo |
| Vulnerabilities | Finding title | DEMO — Password visibility control has no accessible label |
| Vulnerabilities | Severity | Informational |
| Vulnerabilities | Category | Authentication interface accessibility |
| Vulnerabilities | Affected component | Login form — Show/Hide Password button |
| Vulnerabilities | Attachment | Optional labeled, redacted text file |

**Observation notes** — DEMO L01. Submit the login form with required fields empty. Expected: Required-field feedback appears. Simulated result: Feedback appeared and the login page stayed open. Outcome: Pass (simulated). Replace the simulated result with actual evidence if you perform the check.

**Finding evidence** — Synthetic example. The password visibility control appears as an eye icon and a screen reader announces it only as “button.” Expected: The control announces an action such as “Show password” or “Hide password.”

**Review note** — Synthetic record. Verify the accessible name in both visibility states before confirming any real finding.

**Remediation note** — Give the button an accessible name that matches its action. Verify both states with a keyboard and screen reader.

Select the demo assessment and run analysis. With exactly these records, expect one observation and one finding. Leave the synthetic finding **Pending review**. Preview the report and show the PDF, HTML, and JSON choices. An assessment with only pending findings will have an empty confirmed-findings section.

**Demo line** — “The public check captures a live response. The login example shows how we record evidence, review a finding, and prepare a report. Run analysis summarizes the records saved under the selected assessment.”
