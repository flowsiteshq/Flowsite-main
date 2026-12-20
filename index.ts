import {Database} from "bun:sqlite";

const env=Bun.env;
const phone=(s:string)=>s.replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");
const allowed=(env.APPROVED||"").split(",").map(phone).filter(p=>/^\d{10}$/.test(p));
const recipients=[...new Set((env.STAFF||"").split(/[,;\n]/).map(phone).filter(p=>allowed.includes(p)))];
const sender=phone(env.SENDER||"");
const status:{state:string,counts:Record<string,number>}={state:"idle",counts:{}};
Bun.serve({port:Number(env.PORT||3000),fetch:()=>Response.json(status)});
async function run(){
 if(!env.ALERTS)return;
 if(!env.KEY||!/^\d{10}$/.test(sender)||!recipients.length||env.RAILWAY_VOLUME_MOUNT_PATH!=="/data")throw Error("config");
 const events=JSON.parse(env.ALERTS);
 if(!Array.isArray(events)||events.length>10)throw Error("invalid");
 const db=new Database("/data/alerts.sqlite",{create:true});
 db.exec("CREATE TABLE IF NOT EXISTS sent (event TEXT, staff TEXT, state TEXT, PRIMARY KEY(event,staff))");
 status.state="running";
 for(const e of events){
 if(!/^[a-f0-9]{16,24}$/.test(e.id)||!Number.isInteger(e.count)||e.count<1||e.count>500)throw Error("input");
 const msg=e.id===env.BACKLOG_ID ? env.BACKLOG : "FlowSites: Meta reported "+e.count+" new lead(s). Check FlowSites in Meta Business Suite > Leads Center. Claim before calling and log follow-up. Ref "+e.id.slice(-6);
 if(!msg||msg.length>600)throw Error("message");
 for(const p of recipients){
 if(db.query("INSERT OR IGNORE INTO sent VALUES (?,?,'pending')").run(e.id,p).changes){
 let state="unknown";
 try{
 const res=await fetch("https://api.800.com/message",{method:"POST",headers:{Authorization:"Bearer "+env.KEY,"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({sender:"+1"+sender,recipient:"+1"+p,message:msg}),signal:AbortSignal.timeout(12000)});
 const json:any=await res.json().catch(()=>null);
 state=!res.ok?"http"+res.status:json?.data?.id?"accepted":"unconfirmed";
 }catch{}
 db.query("UPDATE sent SET state=? WHERE event=? AND staff=?").run(state,e.id,p);
 }
 const row:any=db.query("SELECT state FROM sent WHERE event=? AND staff=?").get(e.id,p);
 status.counts[row.state]=(status.counts[row.state]||0)+1;
 console.log("FS_SMS",e.id,p.slice(-4),row.state);
 }}
 status.state=Object.keys(status.counts).every(s=>s==="accepted")?"accepted":"review";
 db.close();
}
run().catch(()=>{status.state="configuration error";console.error("FS_SMS failed configuration")});