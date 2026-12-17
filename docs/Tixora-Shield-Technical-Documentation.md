# Tixora Shield Technical Documentation

| Layer | Technology and implementation |
|---|---|
| Languages | TypeScript and TSX for app code, with HTML and CSS for presentation |
| Frontend | React, Vite, Tailwind CSS, and Lucide React |
| Backend | Node.js, Express, and Zod validation. Express can serve the built frontend and API. |
| Shared database | MySQL with Prisma ORM and SQL migrations for users, sessions, targets, assessments, observations, findings, and audit events |
| Browser workspace | localStorage for browser-only records |
| Assessment tools | Built-in public homepage response check, Nmap XML import, and OWASP ZAP JSON import |
| Local tools | npm, Vite, Windows launch scripts, and Docker Compose as an option for local MySQL |
| Reports | PDF, printable HTML, and JSON exports |

## AI models and functions

- **Local default** uses Qwen3-4B GGUF through llama.cpp with a local llama-server.
- **Alternate local option** uses the model configured through Ollama.
- **Optional cloud mode** uses Groq. The source-code default model is openai/gpt-oss-120b. The active hosted provider was not independently verified.

The application can draft finding explanations, defensive remediation, and report summaries. Finding prompts use a CWE identifier and recorded severity. Summary prompts use aggregate severity counts. Assessors review the model output and decide the final verdict and remediation.

## Hosting and database

- **Tixora Shield** was observed running on [Render](https://tixora-shield.onrender.com). Locally, the project launcher supports a combined app at http://127.0.0.1:3000. Vite also supports frontend-only development.
- **Tixora**, the application being assessed, has a public reference deployment on [Vercel](https://tixora-self.vercel.app/). The proposal reserves deeper testing for an approved isolated test instance.
- **MySQL** is the database engine specified in the Prisma schema. The hosted database provider was not verified.

## Workflow and implementation status

Assessors register scope, create an assessment, collect public-check metadata or import reports, review findings, and export confirmed results. The signed-in homepage check was demonstrated and saved as an observation after an HTTP 200 response. Run analysis summarizes saved records. Backend-launched Nmap and ZAP execution remains a proposal feature.

Sources include the project README, frontend/package.json, backend/src/app.ts, backend/src/localAI.ts, backend/prisma/schema.prisma, docs/local-ai.md, and the [project proposal](https://chatgpt.com/library?file_id=libfile_bc29002457088191a922abfb2f1c4cc8&account_id=personal).
