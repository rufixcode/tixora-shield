import {lstat,readFile} from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";
import {z} from "zod";
import type {WorkspaceData} from "./workspace";

const ref=z.string().trim().min(1).max(250);
const policy=z.object({
  url:z.string().max(2048),authorization:ref,owner:ref,approvedBy:ref,
  expiresOn:z.iso.date(),outOfScope:z.string().max(2000).default(""),
  assets:z.array(ref).max(100).default([])
}).strict();

async function read(folder:string,name:string){
  const file=path.join(folder,name);
  const info=await lstat(file).catch((error:NodeJS.ErrnoException)=>{
    if(error.code!=="ENOENT")throw error;
  });
  if(!info)return null;
  if(!info.isFile() || info.size===0 || info.size>2000000)throw Error();
  const bytes=await readFile(file);
  if(bytes.length!==info.size)throw Error();
  return bytes.toString("utf8").replace(/^\uFEFF/,"");
}

// Only fixed filenames in the operator-controlled directory. Never fetch a submitted URL.
export async function reportInbox(url:string,records:WorkspaceData){
  const root=path.resolve(process.env.SHIELD_REPORT_INBOX || path.join(__dirname,"../../scanner/results/inbox"));
  const config=await read(root,"scope.json");
  if(!config)return null;
  const scope=policy.parse(JSON.parse(config));
  const allowed=new URL(scope.url);
  if(allowed.href!==url)return null;
  if(!/^https?:$/.test(allowed.protocol)||allowed.username||allowed.password||allowed.search||allowed.hash)throw Error();
  const today=new Date().toISOString().slice(0,10);
  const targets=records.targets.filter(t=>t.url===url);
  const target=targets[0];
  if(scope.expiresOn<today || targets.length>1 || (target && (target.scope!=="In scope" ||
     target.authorization!==scope.authorization || (target.expiresOn && target.expiresOn<today))))throw Error();
  const [zap,nmap]=await Promise.all([read(root,"zap.json"),read(root,"nmap.xml")]);
  if(!zap && !nmap)return null;
  if(zap){
    const sites=JSON.parse(zap).site;
    if(!Array.isArray(sites)||sites.length!==1||new URL(sites[0]["@name"]).href!==url)throw Error();
  }
  if(nmap && !scope.assets.length)throw Error();
  const fingerprint=createHash("sha256").update(JSON.stringify([url,scope.authorization,zap,nmap])).digest("hex");
  const existing=records.assessments.find(a=>a.targetId===target?.id && a.targetUrl===url && a.inboxHash===fingerprint);
  if(existing)return {existing:existing.id};
  return {scope:{...scope,url},fingerprint,zap,nmap};
}
