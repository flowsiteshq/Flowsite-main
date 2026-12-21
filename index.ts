import mysql from "mysql2@3.15.3";

const env=Bun.env;
const phone=(s:string)=>s.replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");
const allowed=(env.APPROVED||"").split(",").map(phone).filter(p=>/^\d{10}$/.test(p));
const recipients=[...new Set((env.STAFF||"").split(/[,;\n]/).map(phone).filter(p=>allowed.includes(p)))];
const sender=phone(env.SENDER||"");
const status:{state:string,counts:Record<string,number>,meta?:string,probe?:string}={state:"idle",counts:{}};
Bun.serve({port:Number(env.PORT||3000),fetch:()=>Response.json(status)});
async function run(){
 
 if(!env.KEY||!/^\d{10}$/.test(sender)||!recipients.length||!env.DATABASE_URL)throw Error("config");
 const events=JSON.parse(env.ALERTS||"[]");
 if(!Array.isArray(events)||events.length>10)throw Error("invalid");
 const conn=mysql.createConnection({uri:env.DATABASE_URL,ssl:{rejectUnauthorized:true}}).promise();
 try{
 const db=async(parts:TemplateStringsArray,...args:any[])=> (await conn.execute(parts.join("?"),args))[0] as any;
 await db`CREATE TABLE IF NOT EXISTS flowsites_staff_sms_receipts (event_id VARCHAR(24) NOT NULL, staff VARCHAR(10) NOT NULL, state VARCHAR(24) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(event_id,staff))`;
 status.state="running";
 for(const e of events){
 if(!e.metaId)continue; // Retire count-only alerts, including existing deployment inputs.
 const msg=contactMessage(e);
 await dispatch("m"+e.metaId,msg);
 }
 async function dispatch(id:string,msg:string){
 const e={id};
 for(const p of recipients){
 let claim=false;
 try{await db`INSERT INTO flowsites_staff_sms_receipts(event_id,staff,state) VALUES (${e.id},${p},'pending')`;claim=true;}catch(err:any){if(!/duplicate entry/i.test(err.message))throw err;}
 if(claim){
 let state="unknown";
 try{
 const res=await fetch("https://api.800.com/message",{method:"POST",headers:{Authorization:"Bearer "+env.KEY,"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({sender:"+1"+sender,recipient:"+1"+p,message:msg}),signal:AbortSignal.timeout(12000)});
 const json:any=await res.json().catch(()=>null);
 state=!res.ok?"http"+res.status:json?.data?.id?"accepted":"unconfirmed";
 }catch{}
 await db`UPDATE flowsites_staff_sms_receipts SET state=${state} WHERE event_id=${e.id} AND staff=${p}`;
 }
 const [row]=await db`SELECT state FROM flowsites_staff_sms_receipts WHERE event_id=${e.id} AND staff=${p}`;
 status.counts[row.state]=(status.counts[row.state]||0)+1;
 console.log("FS_SMS",e.id,p.slice(-4),row.state);
 }}

 status.state=events.length?Object.keys(status.counts).every(s=>s==="accepted")?"accepted":"review":"idle";
 await db`CREATE TABLE IF NOT EXISTS meta_lead_receipts(metaLeadId VARCHAR(64) PRIMARY KEY,leadId INT)`;
 await db`CREATE TABLE IF NOT EXISTS fs_meta_alert_queue(meta_id VARCHAR(24) PRIMARY KEY,lead_id INT NOT NULL,done TINYINT DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`;
 const insert=async (id:string,a:any,probe=false)=>{
   const data=normalize(a);
   await conn.beginTransaction();
   try {
     await db`INSERT INTO meta_lead_receipts(metaLeadId) VALUES (${id})`;
     const result=await db`INSERT INTO wizard_submissions(businessName,contactName,businessType,phone,email,colorScheme,primaryGoal,timeline,source,additionalNotes,createdAt) VALUES (${data.company},${data.name},'Other',${data.phone},${data.email},'not_specified','Website design','flexible','social',${"Meta Instant Form "+a.form_id+" / Meta lead ID: "+id},FROM_UNIXTIME(${data.time}))`;
     const lid=result.insertId;
     await db`UPDATE meta_lead_receipts SET leadId=${lid} WHERE metaLeadId=${id}`;
     await db`INSERT INTO fs_meta_alert_queue(meta_id,lead_id) VALUES (${id},${lid})`;
     const [row]=await db`SELECT contactName,phone,email FROM wizard_submissions WHERE id=${lid} AND removedAt IS NULL`;
     if(!row||row.contactName!==data.name||row.email!==data.email||row.phone!==data.phone)throw Error("readback");
     if(probe){
       await conn.rollback();
       const rows=await db`SELECT id FROM wizard_submissions WHERE id=${lid}`;
       if(rows.length)throw Error("rollback");
       return row;
     }
     await conn.commit();
   }catch(err:any){
     await conn.rollback();
     if(!probe&&err.code==="ER_DUP_ENTRY"){
       const [old]=await db`SELECT leadId FROM meta_lead_receipts WHERE metaLeadId=${id}`;
       if(old?.leadId)return;
     }
     throw err;
   }
 };
 if(env.FS_PROBE==="dec20-v1"&&!status.probe){
   const id="test202612200001";
   const row=await insert(id,{form_id:forms[0],created_time:new Date().toISOString(),field_data:[{name:"full_name",values:["FlowSites Test"]},{name:"email",values:["test@example.com"]},{name:"phone_number",values:["+12025550147"]}]},true);
   await dispatch(id,"TEST ONLY - No follow-up needed.\n"+format(row));
   status.probe=Object.keys(status.counts).length===1&&status.counts.accepted===recipients.length?"passed":"review";
   console.log("FS_PROBE dashboard readback and rollback OK",status.probe);
 }

 let errors=0;
 if(env.META_LEAD_PAGE_ACCESS_TOKEN){
   const page=await graph("me",{fields:"id"});
   if(page.id!=="1256262310910528")throw Error("wrong page");
   for(const form of forms){
    try{
     let after="";
     const since=Math.max(Date.parse("2026-12-20T16:00:00Z")/1000,Math.floor(Date.now()/1000)-7*86400);
     for(let i=0;i<50;i++){
       const batch=await graph(form+"/leads",{fields:"id,form_id,created_time,field_data",limit:"100",filtering:JSON.stringify([{field:"time_created",operator:"GREATER_THAN",value:since}]),...(after?{after}:{})});
       if(!Array.isArray(batch.data))throw Error("format");
       for(const lead of batch.data){
         try{
          if(lead.form_id!==form||!/^\d{5,23}$/.test(lead.id))throw Error("identity");
          if(Date.parse(lead.created_time)/1000<=since)continue;
          const [old]=await db`SELECT leadId FROM meta_lead_receipts WHERE metaLeadId=${lead.id}`;
          if(!old?.leadId)await insert(lead.id,lead);
         }catch{errors++}
       }
       if(!batch.paging?.next)break;
       after=batch.paging.cursors?.after;
       if(!after||i===49)throw Error("pagination");
     }
    }catch{errors++;console.warn("FS_META form unavailable",form)}
   }
   status.meta=errors?"review":"connected";
 }else status.meta="needs Page access";
 const queue=await db`SELECT q.meta_id,w.contactName,w.phone,w.email FROM fs_meta_alert_queue q JOIN wizard_submissions w ON w.id=q.lead_id WHERE q.done=0 AND w.removedAt IS NULL ORDER BY q.created_at LIMIT 50`;
 for(const row of queue){
   const key="m"+row.meta_id;
   await dispatch(key,format(row));
   const ok=await db`SELECT staff FROM flowsites_staff_sms_receipts WHERE event_id=${key} AND state='accepted'`;
   if(recipients.every(p=>ok.some((r:any)=>r.staff===p)))await db`UPDATE fs_meta_alert_queue SET done=1 WHERE meta_id=${row.meta_id}`;
   else {status.meta="review";console.warn("FS_META missing SMS acceptance")}
 }
 }finally{await conn.end()}
}
const forms=["1146585104933736","1633939501840798"];
function normalize(a:any){
 const fields=Object.fromEntries(a.field_data.map((f:any)=>[f.name.toLowerCase(),String(f.values?.[0]||"").replace(/\s+/g," ").trim()]));
 const time=Math.floor(Date.parse(a.created_time)/1000);
 if(!Number.isFinite(time))throw Error("date");
 const name=(fields.full_name||[fields.first_name,fields.last_name].filter(Boolean).join(" ")||"Not provided").slice(0,255);
 return {name,company:(fields.company_name||fields.business_name||name).slice(0,255),phone:(fields.phone_number||fields.phone||"Not provided").slice(0,50),email:(fields.email||fields.work_email||"").toLowerCase().slice(0,320),time};
}
function contactMessage(e:any){
 if(typeof e.metaId!=="string"||!/^\d{5,23}$/.test(e.metaId)||!forms.includes(e.formId))throw Error("identity");
 const clean=(s:any)=>{
   if(typeof s!=="string"||!s.trim())throw Error("missing");
   return s.replace(/[\x00-\x1f\x7f\s]+/g," ").trim();
 };
 const msg=["FlowSites Meta lead","Name: "+clean(e.name),"Phone: "+clean(e.phone),"Email: "+clean(e.email),"Claim and log follow-up. Ref "+e.metaId].join("\n");
 if(msg.length>600)throw Error("length");
 return msg;
}
function format(row:any){return ["FlowSites Meta lead","Name: "+(row.contactName||row.name||"Not provided"),"Phone: "+row.phone,"Email: "+(row.email||"Not provided"),"https://flow-sites.com/flowsites-admin-leads"].join("\n")}
async function graph(path:string,params:any){
 const url=new URL("https://graph.facebook.com/v24.0/"+path);
 url.search=new URLSearchParams(params).toString();
 const r=await fetch(url,{headers:{Authorization:"Bearer "+env.META_LEAD_PAGE_ACCESS_TOKEN},redirect:"error",signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error("Graph");
 return r.json() as Promise<any>;
}
async function tick(){
 status.counts={};
 try{await run()}catch(err:any){status.meta="error";console.error("FS_META failed",err.code||"access or data")}
 if(env.META_LEAD_PAGE_ACCESS_TOKEN)setTimeout(tick,60000);
}
tick();
