// Optional isolated MySQL runner for Windows. No existing server configuration is modified.
const fs = require("node:fs");
const path = require("node:path");
const {spawn,execFileSync} = require("node:child_process");
const {randomBytes} = require("node:crypto");
process.chdir(__dirname);
const bin = process.env.SHIELD_MYSQL_BIN || path.join(process.env.USERPROFILE,"AppData/Local/Programs/Local/resources/extraResources/lightning-services/mysql-8.4.0/bin/win64/bin");
const server = path.join(bin,"mysqld.exe");
const testing = process.argv.includes("--test");
const dir = path.resolve("../.shield-local", testing ? "test" : "workspace");
const port = testing ? 33318 : 33317;
const data = path.join(dir,"data");
const key = path.join(dir,"password");
const init = path.join(dir,"setup.sql");
if (!fs.existsSync(server)) throw Error("Set SHIELD_MYSQL_BIN to your MySQL 8.4 bin folder.");
fs.mkdirSync(dir,{recursive:true});
if (!fs.existsSync(key)) fs.writeFileSync(key,randomBytes(32).toString("hex"),{flag:"wx"});
const password=fs.readFileSync(key,"utf8");
if (!/^[a-f0-9]{64}$/.test(password)) throw Error("Invalid local database configuration.");
const args=["--no-defaults","--datadir="+data,"--basedir="+path.dirname(bin),"--console"];
if (!fs.existsSync(data)) {
  fs.writeFileSync(init,[
    "CREATE DATABASE shield;",
    "CREATE USER 'shield'@'127.0.0.1' IDENTIFIED BY '"+password+"';",
    "GRANT ALL PRIVILEGES ON shield.* TO 'shield'@'127.0.0.1';",
    "ALTER USER 'root'@'localhost' ACCOUNT LOCK;"
  ].join("\n"));
  execFileSync(server,[...args,"--initialize","--init-file="+init],{windowsHide:true,stdio:["ignore","ignore",fs.openSync(path.join(dir,"init.log"),"w")]});
  fs.unlinkSync(init);
}
const url="mysql://shield:"+password+"@127.0.0.1:"+port+"/shield";
process.env.DATABASE_URL=url;
process.env.SHADOW_DATABASE_URL=url+"_shadow";
const shutdownKey=randomBytes(32).toString("hex");
fs.writeFileSync(init,[
  "CREATE USER IF NOT EXISTS 'shield_stop'@'127.0.0.1' IDENTIFIED BY '"+shutdownKey+"';",
  "ALTER USER 'shield_stop'@'127.0.0.1' IDENTIFIED BY '"+shutdownKey+"';",
  "GRANT SHUTDOWN ON *.* TO 'shield_stop'@'127.0.0.1';"
].join("\n"));
const sql=spawn(server,[...args,"--init-file="+init,"--bind-address=127.0.0.1","--skip-name-resolve","--mysqlx=OFF","--port="+port],{windowsHide:true});
let service;
let stopping=false;
function stop(){
  if(stopping) return;
  stopping=true;
  if(service?.connected) service.disconnect(); else service?.kill();
  if (ready && sql.exitCode===null) {
    try {
      execFileSync(path.join(bin,"mysqladmin.exe"),["--no-defaults","-h127.0.0.1","-P"+port,"-ushield_stop","shutdown"],{env:{...process.env,MYSQL_PWD:shutdownKey}, windowsHide:true,timeout:20000});
    } catch { console.error("Database shutdown failed.");process.exitCode=1; }
  } else if (sql.exitCode===null) sql.kill();
}
process.once("SIGINT",stop);
process.once("SIGTERM",stop);
sql.once("exit",code=>{ if(!stopping) {console.error("Database stopped",code); service?.kill(); process.exitCode=1;} });
let ready=false;
sql.stderr.on("data",chunk=>{
  const msg=chunk.toString();
  if(msg.includes("[ERROR]")) console.error(msg);
  if(ready || !msg.includes("ready for connections")) return;
  ready=true;
  fs.unlinkSync(init);
  try {
    execFileSync(process.execPath,["node_modules/prisma/build/index.js","migrate","deploy"],{stdio:"inherit"});
    if (!testing && !process.argv.includes("--admin")) {
      execFileSync(process.execPath,["bootstrap.cjs"],{stdio:"inherit"});
    }
    const script=testing ? "../tests/shared.cjs" : process.argv.includes("--admin") ? "dist/createAssessor.js" : "dist/app.js";
    if(script.includes("createAssessor")) process.env.SHIELD_ROLE="ADMIN";
    service=spawn(process.execPath,[script],{stdio:script==="dist/app.js"?["inherit","inherit","inherit","ipc"]:"inherit",windowsHide:true});
    service.on("exit",code=>{process.exitCode=code ?? 1;stop()});
  } catch {process.exitCode=1;stop()}
});
