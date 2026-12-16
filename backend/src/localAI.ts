import {spawn, type ChildProcess} from "node:child_process";
import {randomBytes} from "node:crypto";
import {existsSync, statSync} from "node:fs";
import path from "node:path";
import {setTimeout as wait} from "node:timers/promises";
import {z} from "zod";

const root = path.resolve(__dirname, "../..");
const jarvis = path.join(root, "Jarvis-prototype");
const hash = "7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5";
const model = path.join(jarvis, "models/hub/models--Qwen--Qwen3-4B-GGUF/blobs", hash);
const address = "http://127.0.0.1:18081";
const key = randomBytes(32).toString("hex");
let child: ChildProcess | undefined;
let ready = false;
let busy = false;
let idle: NodeJS.Timeout | undefined;

function binary() {
  const name = process.platform === "win32" ? "llama-server.exe" : "llama-server";
  const winget=path.join(process.env.USERPROFILE || "", "AppData/Local/Microsoft/WinGet");
  const folders = [path.join(jarvis,"llama"),path.join(jarvis,"llama/bin"),
    ...(process.env.PATH||"").split(path.delimiter),
    path.join(winget,"Links"),
    path.join(winget,"Packages/ggml.llamacpp_Microsoft.Winget.Source_8wekyb3d8bbwe")];
  const candidates = process.env.SHIELD_LLAMA_SERVER ? [process.env.SHIELD_LLAMA_SERVER] :
    folders.filter(folder=>path.isAbsolute(folder)).map(folder=>path.join(folder,name));
  return candidates.find(file=>existsSync(file) && statSync(file).isFile());
}
function hasWeights() {
  return existsSync(model) && statSync(model).size===2497280256;
}
const cloudEnabled = () => process.env.SHIELD_AI_PROVIDER === "groq" ||
  (!process.env.SHIELD_AI_PROVIDER && !!process.env.GROQ_API_KEY?.trim());
const cloudModel = () => process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";
export class CloudError extends Error {
  constructor(public status:number, message:string) { super(message); }
}

async function cloudDraft(prompt:string) {
  const token = process.env.GROQ_API_KEY?.trim();
  if (!token) throw new CloudError(503,"Groq API key missing on the server.");
  const model = cloudModel();
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method:"POST", redirect:"error", signal:AbortSignal.timeout(45000),
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
    body:JSON.stringify({model,stream:false,max_completion_tokens:1200,
      ...(model.startsWith("openai/gpt-oss-") ? {reasoning_effort:"low"} : {}),
      messages:[{role:"user",content:prompt}]})
  });
  if (response.status===429) throw new CloudError(429,"Groq usage limit reached. Try later or enter notes manually.");
  if ([401,403].includes(response.status)) throw new CloudError(503,"Groq access denied. Check the server API key.");
  if (!response.ok) throw new CloudError(502,"Groq request failed. Check the configured model.");
  const choice = (await response.json())?.choices?.[0];
  const answer = z.string().trim().min(1).safeParse(choice?.message?.content);
  if (!answer.success || choice.finish_reason !== "stop" || answer.data.length>3000)
    throw new CloudError(502,"Groq returned an incomplete draft. Try again.");
  return answer.data;
}

export function aiStatus() {
  if (cloudEnabled()) return {provider:"Groq · "+cloudModel(), state:!process.env.GROQ_API_KEY?.trim()?"API key missing":busy?"Generating":"Configured"};
  if (process.env.SHIELD_OLLAMA_MODEL) return {provider:"Ollama",state:busy?"Generating":"Configured"};
  const state = !hasWeights() ? "Model missing" : !binary() ? "llama-server missing" :
    busy ? ready ? "Generating" : "Starting" : ready ? "Running" : "On demand";
  return {provider:"Qwen3-4B · llama.cpp",state};
}
function stop() {
  clearTimeout(idle);
  ready=false;
  child?.kill();
  child=undefined;
}
process.once("exit",stop);
if (process.send) process.once("disconnect",()=>{stop();process.exit(0)});

async function start() {
  if (child && ready) return;
  const exe=binary();
  if (!exe || !hasWeights()) throw Error("Local AI files missing");
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>
    /^(path|systemroot|windir|temp|tmp|userprofile|localappdata|appdata|home|ld_library_path|cuda_path)$/i.test(k)));
  const server=spawn(exe,["-m",model,"--host","127.0.0.1","--port","18081",
    "--ctx-size","2048","--parallel","1","--alias","shield-qwen","--api-key",key,
    "-ngl",process.env.SHIELD_GPU_LAYERS || "0"],{windowsHide:true,stdio:"ignore",env});
  child=server;
  function reset(){if(child===server){child=undefined;ready=false}}
  server.once("error",reset);
  server.once("exit",reset);
  for(let i=0;i<90 && child===server;i++){
    await wait(750);
    try {
      const status=await fetch(address+"/v1/models",{headers:{Authorization:"Bearer "+key},signal:AbortSignal.timeout(1500),redirect:"error"});
      const list=z.object({data:z.array(z.object({id:z.string()}))}).parse(await status.json());
      if(status.ok && child===server && list.data.some(x=>x.id==="shield-qwen")) {ready=true;return}
    } catch { /* Model is loading. */ }
  }
  stop();
  throw Error("Local model failed to start");
}

export async function generate(prompt:string) {
  if(busy) throw Error("AI busy");
  busy=true;
  clearTimeout(idle);
  try {
    if (cloudEnabled()) {
      try {return await cloudDraft(prompt)}
      catch(error) {
        if (process.env.SHIELD_LOCAL_FALLBACK !== "true" || !hasWeights() || !binary()) {
          if(error instanceof CloudError) throw error;
          throw new CloudError(502,"Cannot reach Groq. Try later or enter notes manually.");
        }
      }
    }
    const ollama=cloudEnabled()?undefined:process.env.SHIELD_OLLAMA_MODEL;
    if(!ollama) await start();
    const response=await fetch(ollama ? "http://127.0.0.1:11434/api/generate" : address+"/v1/chat/completions",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(150000),
      headers:{"Content-Type":"application/json",...(!ollama?{Authorization:"Bearer "+key}:{})},
      body:JSON.stringify(ollama ? {model:ollama,stream:false,options:{num_predict:400},prompt} : {
        model:"shield-qwen",stream:false,max_tokens:400,temperature:0.1,
        chat_template_kwargs:{enable_thinking:false},
        messages:[{role:"user",content:prompt+"\n/no_think"}]
      })
    });
    if(!response.ok) throw Error("Generation failed");
    const data=await response.json();
    const answer=ollama ? data?.response : data?.choices?.[0]?.message?.content;
    const draft=z.string().parse(answer).replace(/<think>[\s\S]*?<\/think>/gi,"").trim();
    if(!draft || /<\/?think>/i.test(draft)) throw Error("Empty or incomplete answer");
    return draft.slice(0,3000);
  } finally {
    busy=false;
    if(child) idle=setTimeout(stop,120000).unref();
  }
}
