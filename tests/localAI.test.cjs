const {test}=require("node:test");
const assert=require("node:assert/strict");
const {EventEmitter}=require("node:events");
const ai=require("../backend/dist/localAI");
test("Qwen chat adapter uses one authenticated local server and extracts only the final answer",async t=>{
  process.env.SHIELD_AI_PROVIDER="local";
  delete process.env.SHIELD_OLLAMA_MODEL;
  process.env.SHIELD_LLAMA_SERVER=process.execPath;
  const fs=require("node:fs");
  const realExists=fs.existsSync, realStat=fs.statSync;
  const weight=file=>String(file).includes("Qwen3-4B-GGUF");
  t.mock.method(fs,"existsSync",file=>weight(file)||realExists(file));
  t.mock.method(fs,"statSync",(file,opts)=>weight(file)?{size:2497280256}:realStat(file,opts));
  let key, starts=0;
  const server=new EventEmitter();
  server.kill=()=>server.emit("exit");
  t.mock.method(require("node:child_process"),"spawn",(exe,args,opts)=>{
    starts++;
    assert.equal(args[args.indexOf("--host")+1],"127.0.0.1");
    assert.equal(opts.env.DATABASE_URL,undefined);
    key=args[args.indexOf("--api-key")+1];
    return server;
  });
  t.mock.method(global,"fetch",async(url,options)=>{
    assert.equal(options.headers.Authorization,"Bearer "+key);
    if(url.endsWith("/models"))return Response.json({data:[{id:"shield-qwen"}]});
    assert.equal(url,"http://127.0.0.1:18081/v1/chat/completions");
    const data=JSON.parse(options.body);
    assert.equal(data.chat_template_kwargs.enable_thinking,false);
    assert.ok(data.messages[0].content.includes("Sample summary"));
    return Response.json({choices:[{message:{content:"<think>internal</think>Final draft"}}]});
  });
  const draft=ai.generate("Sample summary");
  await assert.rejects(ai.generate("Second request"),/busy/);
  assert.equal(await draft,"Final draft");
  assert.equal(await ai.generate("Sample summary"),"Final draft");
  assert.equal(starts,1);
  server.kill();
  assert.equal(ai.aiStatus().state,"On demand");
});

test("Groq keeps credentials out of status and rejects incomplete drafts",async t=>{
  process.env.SHIELD_AI_PROVIDER="groq";
  process.env.GROQ_API_KEY="synthetic-secret";
  process.env.SHIELD_LOCAL_FALLBACK="false";
  assert.ok(!JSON.stringify(ai.aiStatus()).includes("synthetic-secret"));
  let status=200, reason="stop";
  t.mock.method(global,"fetch",async(url,opts)=>{
    assert.equal(url,"https://api.groq.com/openai/v1/chat/completions");
    assert.equal(opts.headers.Authorization,"Bearer synthetic-secret");
    assert.equal(opts.redirect,"error");
    assert.deepEqual(JSON.parse(opts.body).messages,[{role:"user",content:"Synthetic summary"}]);
    return Response.json({choices:[{finish_reason:reason,message:{content:"Summary"}}]},{status});
  });
  const run=()=>ai.generate("Synthetic summary");
  assert.equal(await run(),"Summary");
  reason="length";
  await assert.rejects(run,/incomplete/);
  status=429;
  await assert.rejects(run,/limit/);
  status=401;
  await assert.rejects(run,/denied/);
});
