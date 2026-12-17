import {reportInbox} from "./reportInbox";
import { aiStatus, generate, CloudError } from "./localAI";
import "dotenv/config";
import path from "node:path";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { createHash, randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { hashPassword, verifyPassword } from "./password";
import { workspace } from "./workspace";
import { getWorkspace, InvalidWorkspaceChange, updateWorkspace, WorkspaceConflict } from "./workspaceRepository";

export const app = express();
const db = new PrismaClient();
const dummyPassword = hashPassword(randomBytes(32).toString("hex"));
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const attempts = new Map<string, { count: number; expires: number }>();
const signedInRoles = ["ASSESSOR", "ADMIN"];

app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "16mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "Tixora Shield API", timestamp: new Date().toISOString() });
});

app.post("/api/session", async (req, res) => {
  const credentials = z.object({ email: z.email().max(191), password: z.string().min(1).max(128) }).safeParse(req.body);
  if (!credentials.success) return res.status(400).json({ error: "Enter a valid email and password." });

  const now = Date.now();
  for (const [key, attempt] of attempts) if (attempt.expires <= now) attempts.delete(key);
  const address = req.ip ?? "unknown";
  const attempt = attempts.get(address) ?? { count: 0, expires: now + 60_000 };
  if (attempt.count >= 8 || (!attempts.has(address) && attempts.size >= 1000)) {
    return res.status(429).json({ error: "Too many sign-in attempts. Try again in a minute." });
  }
  attempt.count++;
  attempts.set(address, attempt);

  const user = await db.user.findUnique({ where: { email: credentials.data.email.toLowerCase() } });
  const valid = verifyPassword(credentials.data.password, user?.password ?? dummyPassword);
  if (!valid || !user || !signedInRoles.includes(user.role)) {
    return res.status(401).json({ error: "Invalid sign-in." });
  }

  await db.session.deleteMany({ where: { expires: { lte: new Date() } } });
  const token = randomBytes(32).toString("base64url");
  await db.session.create({ data: { digest: digest(token), userId: user.id, expires: new Date(now + 8 * 60 * 60 * 1000) } });
  res.setHeader("Cache-Control", "no-store");
  return res.json({ token, email: user.email, role: user.role });
});

app.use("/api", async (req, res, next) => {
  const token = req.get("authorization")?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  const session = token && await db.session.findUnique({ where: { digest: digest(token) },
    select: { expires: true, user: { select: { email: true, role: true } } } });
  if (!session || session.expires.getTime() <= Date.now()) return res.status(401).json({ error: "Please sign in again." });
  const user = session.user;
  res.locals.role = user.role;
  if (!user || !signedInRoles.includes(user.role)) return res.status(403).json({ error: "Assessor access is required." });
  res.setHeader("Cache-Control", "no-store");
  res.locals.token = token;
  res.locals.email = user.email;
  return next();
});

app.delete("/api/session", async (_req, res) => {
  await db.session.deleteMany({ where: { digest: digest(res.locals.token) } });
  res.sendStatus(204);
});

app.use("/api/users", (_req, res, next) => {
  if (res.locals.role !== "ADMIN") return res.status(403).json({ error: "Administrator access required." });
  return next();
});

app.get("/api/users", async (_req, res) => {
  return res.json(await db.user.findMany({ select: { email: true, role: true }, orderBy: { email: "asc" } }));
});

app.post("/api/users", async (req, res) => {
  const account = z.object({ email: z.email().max(191), password: z.string().min(12).max(128) }).safeParse(req.body);
  if (!account.success) return res.status(400).json({ error: "Enter an email and a password of 12 to 128 characters." });
  const email = account.data.email.toLowerCase();
  try {
    await db.$transaction([
      db.user.create({ data: { email, password: hashPassword(account.data.password), role: "ASSESSOR" } }),
      db.auditEvent.create({ data: { actor: res.locals.email, date: new Date(), action: "Created assessor", recordId: email } })
    ]);
    return res.status(201).json({ email, role: "ASSESSOR" });
  } catch (error) {
    if ((error as {code?: string}).code === "P2002") return res.status(409).json({ error: "Email already registered." });
    throw error;
  }
});

app.post("/api/report-inbox", async (req,res)=>{
  const input=z.object({url:z.string().max(2048),revision:z.number().int().nonnegative()}).safeParse(req.body);
  if(!input.success)return res.status(400).json({error:"Invalid report request."});
  const current=await getWorkspace(db);
  if(input.data.revision!==current.revision)return res.status(409).json({error:"Shared records changed. Refresh the workspace and try again."});
  try{
    return res.json(await reportInbox(input.data.url,current.records));
  }catch{
    return res.status(422).json({error:"Report pickup paused. Ask the owner to check scope, expiry, file sizes and target matching."});
  }
});

app.get("/api/workspace", async (_req, res) => {
  return res.json(await getWorkspace(db));
});

app.put("/api/workspace", async (req, res) => {
  const incoming = z.object({
    revision: z.number().int().nonnegative(), records: workspace, reportId: z.string().max(191).optional(),
  }).safeParse(req.body);
  if (!incoming.success) return res.status(400).json({ error: "Some workspace records are invalid." });
  try {
    return res.json(await updateWorkspace(db, incoming.data, res.locals.email));
  } catch (error) {
    if (error instanceof WorkspaceConflict) return res.status(409).json({ error: error.message });
    if (error instanceof InvalidWorkspaceChange) return res.status(400).json({ error: error.message });
    throw error;
  }
});

app.post("/api/reports", async (req, res) => {
  const input = z.object({ assessmentId: z.string().min(1).max(191), revision: z.number().int().nonnegative() }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Choose a saved assessment." });
  const { assessmentId, revision } = input.data;
  const event = await db.$transaction(async tx => {
    const current = await tx.workspace.findUnique({ where: { id: 1 } });
    if (current?.revision !== revision) throw new WorkspaceConflict("Reload shared records before exporting.");
    if (!await tx.assessment.findUnique({ where: { id: assessmentId } })) return null;
    return tx.auditEvent.create({ data: {
      date: new Date(), actor: res.locals.email, recordId: assessmentId, action: "Assessment report requested"
    }, select: { date: true, actor: true, recordId: true, action: true } });
  });
  if (!event) return res.status(404).json({ error: "Assessment unavailable." });
  return res.json(event);
});

app.get("/api/ai-status", (_req,res)=>res.json(aiStatus()));

app.post("/api/analysis", async (req, res) => {
  const count=z.number().int().min(0).max(5000);
  const review=z.object({
    mode:z.literal("review"),score:z.number().int().min(0).max(100).nullable(),
    pending:count,open:z.array(count).length(5),fixed:count,omitted:count,
    groups:z.array(z.object({key:z.string().regex(/^(Critical|High|Medium|Low|Informational) (CWE-[1-9]\d{0,4}|unmapped)$/),count})).max(30)
  }).safeParse(req.body);
  const summary = z.object({ mode: z.literal("summary"), counts: z.array(z.number().int().min(0).max(5000)).length(5) }).safeParse(req.body);
  const parsed = z.object({
    severity: z.enum(["Critical", "High", "Medium", "Low", "Informational"]),
    mode: z.enum(["explanation","aiDraft"]).default("aiDraft"),
    cwe: z.string().regex(/^CWE-[1-9]\d{0,4}$/),
  }).safeParse(req.body);
  if (!parsed.success && !summary.success && !review.success) return res.status(400).json({ error: "Choose a severity and provide a CWE identifier such as CWE-79." });
  try {
    const prompt = review.success
      ? `Write an advisory assessment in plain text under 180 words. Use three headings: Review status, Score explanation, Recommended actions. Data: ${JSON.stringify(review.data)}. Open counts are confirmed, ordered Critical, High, Medium, Low, Informational. Groups are a breakdown of these same counts. Omitted counts groups outside the breakdown. Use the supplied score exactly, null means unrated. Explain deductions of 25,12,5,1,0 respectively from 100 with a floor of zero. Pending means provisional. Pending and verified fixes cost zero. Never assume a pending alert is confirmed or a site safe. Describe potential impact and defensive remediation for the highest priority recorded CWE categories. For unmapped issues request evidence review. Do not invent evidence, targets, categories, or tests performed. No attack steps or payloads.`
      : summary.success
          ? `Write a concise executive summary of confirmed findings by severity. Critical, High, Medium, Low, Informational counts in order: ${summary.data.counts.join(", ")}. Use only these counts. Do not infer causes, scope, actual losses or individual vulnerabilities. Give general remediation priorities, under 120 words.`
          : parsed.success ? `For ${parsed.data.cwe} with recorded severity ${parsed.data.severity}, ${parsed.data.mode === "explanation" ? "interpret the reported category and severity, explain possible business impact and reasons for false positives. Recommend a defensive regression test using synthetic fixtures and expected safe behavior in an isolated unit test. Never suggest probing a site." : "summarize risk factors and recommend prioritized defensive remediation. Leave final severity to the assessor."} Do not provide exploitation steps, payloads, or claims about a specific system. Keep it under 200 words.` : "";
    return res.json({draft:await generate(prompt),provider:aiStatus().provider});
  } catch (error) {
    if(error instanceof CloudError) return res.status(error.status).json({error:error.message});
    if(error instanceof Error && error.message === "AI busy") return res.status(429).json({error:"Another draft is running. Try again shortly."});
    const status=aiStatus();
    if(status.state.includes("missing")) return res.status(503).json({error:status.state+". Check the local AI setup in Settings."});
    return res.status(502).json({error:"Local generation failed. Check available RAM and model server configuration."});
  }
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof WorkspaceConflict) return res.status(409).json({ error: error.message });
  if (error instanceof SyntaxError) return res.status(400).json({ error: "Invalid JSON request." });
  if ((error as { status?: number })?.status === 413) return res.status(413).json({ error: "Workspace data exceeds the request limit." });
  return res.status(503).json({ error: "The API could not complete the request. Check the database and migrations." });
});

app.use(express.static(path.resolve(__dirname, "../../frontend/dist")));

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, process.env.HOST || "127.0.0.1", () => console.log(`Tixora Shield API listening on port ${port}`));
}