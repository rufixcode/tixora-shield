const {test}=require("node:test");
const assert=require("node:assert/strict");
const {EventEmitter}=require("node:events");
const ai=require("../backend/dist/localAI");
test("Qwen chat adapter uses one authenticated local server and extracts only the final answer",async t=>{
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
