process.env.SHIELD_AI_PROVIDER="local";
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {PrismaClient}=require("../backend/node_modules/@prisma/client");
const {hashPassword}=require("../backend/dist/password");
if(!process.env.DATABASE_URL?.endsWith("@127.0.0.1:33318/shield")) throw Error("Use isolated local runner");
const db=new PrismaClient();
const {app}=require("../backend/dist/app");
const server=app.listen(0,"127.0.0.1",async()=>{
  try {
    const password=randomUUID(), email=randomUUID()+"@example.invalid";
    await db.user.create({data:{email,password:hashPassword(password),role:"ADMIN"}});
    const url="http://127.0.0.1:"+server.address().port+"/api/";
    async function call(path,method,token,body,status=200){
      const res=await fetch(url+path,{method,headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(body)});
      const data=res.status===204?null:await res.json();
      assert.equal(res.status,status,path+" "+(data?.error||res.status));
      return data;
    }
    const admin=await call("session","POST","",{email,password});
    const account={email:randomUUID()+"@example.invalid",password};
    await call("users","POST",admin.token,account,201);
    const {token}=await call("session","POST","",account);
    await call("users","GET",token,undefined,403);
    await call("users","POST",token,account,403);
    const ai=await call("ai-status","GET",token);
    assert.ok(ai.provider && ai.state);
    const state=await call("workspace","GET",token);
    const id=randomUUID();
    state.records.targets.push({id,name:"Demo",url:"https://"+id+".invalid/",owner:"QA",environment:"Lab",scope:"In scope",authorization:"DEMO"});
    state.records.assessments.push({id,targetId:id,targetName:"Demo",targetUrl:"https://demo.invalid/",authorization:"DEMO",title:"Demo",notes:"",status:"Planned"});
    const next=await call("workspace","PUT",token,state);
    await call("workspace","PUT",token,state,409);
    await call("reports","POST",token,{assessmentId:id,revision:next.revision});
    const saved=await call("workspace","GET",admin.token);
    assert.equal(saved.revision,next.revision);
    assert.equal(saved.records.activity[0].recordId,id);
    assert.ok(saved.records.targets.some(x=>x.id===id));
    process.env.SHIELD_OLLAMA_MODEL="test";
    const real=global.fetch;
    global.fetch=async(u,opts)=>{
      if(String(u)==="https://api.groq.com/openai/v1/chat/completions"){
        const prompt=JSON.parse(opts.body).messages[0].content;
        assert.ok(prompt.includes("Score explanation"));
        assert.ok(!prompt.includes("Synthetic shared result") && !prompt.includes(".invalid") && !prompt.includes("PRIVATE"));
        return Response.json({choices:[{finish_reason:"stop",message:{content:"Synthetic review"}}]});
      }
      if(!String(u).startsWith("http://127.0.0.1:11434/")) return real(u,opts);
      assert.ok(!opts.body.includes("PRIVATE"));
      return Response.json({response:"Test draft"});
    };
    for(const mode of ["summary","explanation","aiDraft"]){
      const response=await call("analysis","POST",token,{mode,cwe:"CWE-79",severity:"High",counts:[0,1,0,0,0],evidence:"PRIVATE"});
      assert.equal(response.draft,"Test draft");
    }

    await call("session","DELETE",token,undefined,204);
    await call("workspace","GET",token,undefined,401);
    if (process.env.SHIELD_BROWSER_TEST) {
      const { chromium }=require("playwright");
      const browser=await chromium.launch({channel:"chrome"});
      try {
        const page=await browser.newPage();
        page.setDefaultTimeout(6000);
        await page.goto(url.slice(0,-4));
        await page.getByRole("button",{name:"Settings"}).click();
        await page.locator("[name=email]").fill(email);
        await page.locator("[name=password]").fill(password);
        await page.locator("button[type=submit]").click();
        await page.getByText("Import or create assessment",{exact:true}).click();
        const picker=page.getByLabel("Choose assessment for analysis");
        await picker.selectOption("new");
        await page.locator("[name=url]").fill("https://quick-"+id+".invalid");
        await page.locator("[name=reference]").fill("DEMO");
        await page.locator("[name=approved]").check();
        await page.locator("[name=reports]").setInputFiles({name:"review.json",mimeType:"application/json",
          buffer:Buffer.from(JSON.stringify({site:[{alerts:[{alert:"Synthetic shared result",riskcode:"1"}]}]}))});
        await page.getByText("Import & analyze",{exact:true}).click();
        await page.getByText("Analysis results",{exact:true}).waitFor();
        process.env.SHIELD_AI_PROVIDER="groq";
        process.env.GROQ_API_KEY="synthetic";
        await page.getByText("Generate AI review",{exact:true}).click();
        await page.getByText("Synthetic review",{exact:true}).waitFor();
        await page.getByText("Regenerate AI review",{exact:true}).click();
        await page.getByText("Regenerate AI review",{exact:true}).waitFor();
        process.env.SHIELD_AI_PROVIDER="local";
        const stored=(await call("workspace","GET",admin.token)).records.assessments.find(a=>a.targetUrl.includes("quick-"+id));
        assert.equal(stored.aiReview.draft,"Synthetic review");
        await page.getByText("Review for export",{exact:true}).click();
        for(const approved of [false,true]){
          await page.locator("[name=format]").selectOption("json");
          if(approved)await page.locator("[name=includeReview]").check();
          const result=page.waitForEvent("download");
          await page.getByRole("button",{name:"Download report"}).click();
          const json=JSON.parse(await require("node:fs/promises").readFile(await (await result).path(),"utf8"));
          assert.equal(json.approvedReview?.draft,approved?"Synthetic review":undefined);
          assert.ok(!json.assessment.aiReview);
        }
        assert.ok((await call("workspace","GET",admin.token)).records.targets.some(t=>t.name==="quick-"+id+".invalid"));
        await page.getByRole("button",{name:"Settings"}).click();
        await page.getByText("Create assessor account").waitFor();
        await page.getByRole("button",{name:"Assessments",exact:true}).click();
        await page.getByRole("button",{name:"Targets"}).click();
        await page.getByText("https://"+id+".invalid/",{exact:true}).waitFor();
        await page.getByRole("button",{name:"Dashboard"}).click();
        await page.getByText("Assessment progress",{exact:true}).waitFor();
        await page.getByRole("button",{name:"Reports"}).click();
        await page.locator("[name=assessment]").selectOption(id);
        await page.getByText("Draft from confirmed severity counts").click();
        await page.getByText("AI draft ready.",{exact:false}).waitFor();
        assert.equal(await page.locator("[name=summary]").inputValue(),"Test draft");
        await page.getByRole("button",{name:"Download report"}).click();
        assert.equal(await page.locator("input[type=checkbox]:invalid").count(),1);
        await page.getByRole("checkbox").check();
        await page.locator("[name=format]").selectOption("json");
        const exported=page.waitForEvent("download");
        await page.getByRole("button",{name:"Download report"}).click();
        const json=JSON.parse(await require("node:fs/promises").readFile(await (await exported).path(),"utf8"));
        assert.equal(json.summary,"Test draft");
        await page.getByRole("button",{name:"Settings"}).click();
        await page.getByText("Sign out",{exact:true}).click();
        await page.getByText("Sign in to share records").waitFor();
        console.log("Shared Chrome login, records and sign-out passed");
      } finally {await browser.close()}
    }
    global.fetch=real;
    console.log("MySQL, roles, sessions, revision conflicts, reports and mock AI passed");
  } catch(err){console.error(err);process.exitCode=1}
  finally{server.close();await db.$disconnect()}
});
