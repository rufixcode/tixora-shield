process.env.SHIELD_AI_PROVIDER="local";
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {PrismaClient}=require("../backend/node_modules/@prisma/client");
const {hashPassword}=require("../backend/dist/password");
if(!process.env.DATABASE_URL?.endsWith("@127.0.0.1:33318/shield")) throw Error("Use isolated local runner");
const fs=require("node:fs");
const path=require("node:path");
const inbox=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"shield-inbox-"));
process.env.SHIELD_REPORT_INBOX=inbox;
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
        await page.getByText("Start Assessment",{exact:true}).waitFor();
        await page.getByRole("button",{name:"Settings",exact:true}).click();
        await page.getByText("Evidence setup",{exact:true}).click();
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
        await page.getByText("Back to overview",{exact:true}).click();
        await page.getByLabel("Website address").fill("quick-"+id+".invalid");
        await page.getByText("Start Assessment",{exact:true}).click();
        await page.getByText("Synthetic review",{exact:true}).waitFor();
        await page.getByText("Regenerate AI review",{exact:true}).click();
        await page.getByText("Regenerate AI review",{exact:true}).waitFor();
        assert.ok(await page.getByText("Confirm verified finding",{exact:true}).isDisabled());
        await page.getByText("Reject as unsupported",{exact:true}).click();
        await page.getByText("100%",{exact:true}).waitFor();
        await page.getByText("Regenerate AI review",{exact:true}).waitFor();
        process.env.SHIELD_AI_PROVIDER="local";
        const stored=(await call("workspace","GET",admin.token)).records.assessments.find(a=>a.targetUrl.includes("quick-"+id));
        assert.equal(stored.aiReview.draft,"Synthetic review");
        assert.equal(JSON.parse(stored.aiReview.inputs).pending,0);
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
        await page.getByText("Start Assessment",{exact:true}).waitFor();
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
        const approved="https://inbox-"+id+".invalid/";
        const put=(name,value)=>fs.writeFileSync(path.join(inbox,name),value);
        const scope={url:approved,owner:"QA",approvedBy:"Test",authorization:"LAB",assets:["192.0.2.7"],expiresOn:"2099-12-31"};
        put("scope.json",JSON.stringify(scope));
        put("zap.json",JSON.stringify({site:[{"@name":approved,alerts:[{alert:"Inbox alert",riskcode:"1",cweid:"200"}]}]}));
        const xml=asset=>'<nmaprun><host><address addr="'+asset+'"/><ports><port portid="443"><state state="open"/></port></ports></host></nmaprun>';
        put("nmap.xml",xml("192.0.2.8"));
        const openInbox=async()=>{
          await page.getByRole("button",{name:"Dashboard",exact:true}).click();
          await page.getByLabel("Website address").fill(approved);
          await page.getByText("Start Assessment",{exact:true}).click();
        };
        await openInbox();
        await page.getByText(/outside the inbox approval/).waitFor();
        const inboxRecords=async()=>(await call("workspace","GET",admin.token)).records.assessments.filter(a=>a.targetUrl===approved);
        assert.equal((await inboxRecords()).length,0);
        put("nmap.xml",xml(scope.assets[0]));
        for(let i=0;i<2;i++){
          await openInbox();
          await page.getByText("Inbox alert",{exact:true}).first().waitFor();
          await page.getByText("192.0.2.7",{exact:true}).waitFor();
          await page.getByText("Test draft",{exact:true}).waitFor();
          assert.equal((await inboxRecords()).length,1);
        }
        put("zap.json",JSON.stringify({site:[{"@name":"https://other.invalid/",alerts:[]}]}));
        await openInbox();
        await page.getByText(/Report pickup paused/).waitFor();
        assert.equal((await inboxRecords()).length,1);
        put("zap.json",JSON.stringify({site:[{"@name":approved,alerts:[{alert:"Changed inbox alert",riskcode:"2"}]}]}));
        await openInbox();
        await page.getByText("Changed inbox alert",{exact:true}).first().waitFor();
        await page.getByText("Test draft",{exact:true}).waitFor();
        assert.equal((await inboxRecords()).length,2);
        put("scope.json",JSON.stringify({...scope,expiresOn:"2000-01-01"}));
        await openInbox();
        await page.getByText(/Report pickup paused/).waitFor();
        await page.getByRole("button",{name:"Findings",exact:true}).click();
        await page.getByText("All findings",{exact:true}).click();
        await page.getByText("Code and configuration review",{exact:true}).click();
        await page.getByLabel("Assessment to review").selectOption(stored.id);
        await page.getByLabel("Review area").selectOption({label:"Booking access control"});
        await page.getByLabel("Local code preview").setInputFiles({name:"booking.ts",mimeType:"text/plain",buffer:Buffer.from("// PRIVATE_FILE_CANARY")});
        await page.getByText(/PRIVATE_FILE_CANARY/).waitFor();
        await page.getByLabel("Redacted review note").fill("Synthetic QA note for review");
        await page.getByText("Flag for verification",{exact:true}).click();
        await page.getByText(/Saved for verification/).waitFor();
        await page.getByLabel("File reference").fill("config.ts line 10");
        await page.getByLabel("Redacted review note").fill("Synthetic observation only");
        await page.getByText("Save observation",{exact:true}).first().click();
        await page.getByText(/Observation saved/).waitFor();
        const checked=(await call("workspace","GET",admin.token)).records;
        assert.ok(!JSON.stringify(checked).includes("PRIVATE_FILE_CANARY"));
        assert.ok(checked.observations.some(o=>o.assessmentId===stored.id && o.source==="Code review"));
        assert.ok(checked.findings.some(f=>f.assessmentId===stored.id && f.verdict==="Pending review" && f.category==="CWE-862" && f.affectedComponent==="booking.ts"));
        await page.getByRole("button",{name:"Verification",exact:true}).click();
        await page.getByText("Booking access control review",{exact:true}).first().waitFor();
        await page.getByRole("button",{name:"Settings"}).click();
        await page.getByText("Sign out",{exact:true}).click();
        await page.getByText("Sign in to share records").waitFor();
        console.log("Shared Chrome login, records and sign-out passed");
      } finally {await browser.close()}
    }
    global.fetch=real;
    console.log("MySQL, roles, sessions, revision conflicts, reports and mock AI passed");
  } catch(err){console.error(err);process.exitCode=1}
  finally{
    for(const file of ["scope.json","zap.json","nmap.xml"])fs.rmSync(path.join(inbox,file),{force:true});
    fs.rmdirSync(inbox);
    server.close();await db.$disconnect()}
});
