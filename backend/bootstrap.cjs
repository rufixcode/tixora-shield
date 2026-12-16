process.chdir(__dirname);
require("dotenv/config");
const { PrismaClient }=require("@prisma/client");
const { hashPassword }=require("./dist/password");
const { z }=require("zod");
const db=new PrismaClient();
async function main(){
  if(await db.user.count({where:{role:"ADMIN"}})) return;
  if(!process.stdin.isTTY) throw Error("Run the launcher in an interactive terminal to set up the first administrator.");
  const readline=require("node:readline");
  const {Writable}=require("node:stream");
  let muted=false;
  const output=new Writable({write(chunk,_enc,done){if(!muted)process.stdout.write(chunk);done()}});
  const io=readline.createInterface({input:process.stdin,output,terminal:true});
  function ask(label,secret=false) {
    muted=secret;
    process.stdout.write(label);
    return new Promise(resolve=>io.question("",value=>{if(secret)console.log();resolve(value)}));
  }
  try {
    console.log("Create your first Tixora Shield administrator.");
    const email=z.email().max(191).parse((await ask("Admin email: ")).trim().toLowerCase());
    const password=await ask("Password (12-128 characters, hidden): ",true);
    if(password.length<12 || password.length>128 || password!==await ask("Repeat password: ",true)) throw Error("Invalid password.");
    await db.user.create({data:{email,password:hashPassword(password),role:"ADMIN"}});
    console.log("Administrator created.");
  } finally {
    try { io.close() } catch (error) {
      // Windows consoles may detach during the raw-mode reset.
      if (error.code !== "EPERM") throw error;
      process.stdin.pause();
    }
  }
}
main().catch(()=>{console.error("Setup failed. Check database access, email, password length and confirmation.");process.exitCode=1}).finally(async()=>{await db.$disconnect();process.exit(process.exitCode || 0)});
