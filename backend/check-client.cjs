const fs=require("node:fs");
const path=require("node:path");
try {
  const {Prisma}=require("@prisma/client");
  const schema=fs.readFileSync(path.join(__dirname,"prisma/schema.prisma"),"utf8");
  const generated=fs.readFileSync(require.resolve(".prisma/client/index.js"),"utf8");
  const match=generated.match(/"inlineSchema":\s*("(?:[^"\\]|\\.)*")/);
  const compact=s=>s.replace(/\s+/g,"");
  if (!Prisma.dmmf.datamodel.models.some(m=>m.name==="Session") || !match || compact(JSON.parse(match[1]))!==compact(schema)) process.exitCode=1;
} catch {process.exitCode=1}
