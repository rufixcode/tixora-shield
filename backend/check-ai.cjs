require("dotenv/config");
const {aiStatus,generate}=require("./dist/localAI");
const status=aiStatus();
console.log(status.provider, status.state);
if(status.state.includes("missing")) {
  console.error("See docs/local-ai.md for the missing files.");
  process.exitCode=1;
} else {
  generate("Write a one-sentence executive summary. There are two confirmed low severity findings and no other findings.").then(result=>{
    console.log("Live response:",result);
  }).catch(err=>{console.error(err.message);process.exitCode=1});
}
