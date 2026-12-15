import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import Stripe from "stripe";
import { clientAccounts, clientInvoices } from "../drizzle/schema";
import { ENV } from "./_core/env";

export { agreementPolicy, agreementBody, calculateAgreement } from "../shared/onboardingAgreement";
export type Gate = {version:1;body:string;initialAmountCents:number;invoiceId?:number;checkoutSessionId?:string;documentId?:number;fileKey?:string;authorizedAt?:string};
type Account=typeof clientAccounts.$inferSelect;
export function getGate(account:Pick<Account,"paymentArrangementJson">): Gate | undefined {
  try { return JSON.parse(account.paymentArrangementJson||"{}").agreementGate; } catch { return undefined; }
}
export async function writeGate(db:any, account:Account, gate:Gate) {
  const arrangement=JSON.parse(account.paymentArrangementJson||"{}");
  await db.update(clientAccounts).set({paymentArrangementJson:JSON.stringify({...arrangement,agreementGate:gate})}).where(eq(clientAccounts.id,account.id));
}
function payload(account:Account,gate:Gate) {
  const hash=createHash("sha256").update(gate.body).digest("hex");
  return {title:"FlowSites Service Agreement",reference:`FS-${account.id}-${hash}`,body:gate.body,customerName:account.clientName,customerEmail:account.clientEmail};
}
async function callFlowDocs(path:"agreement"|"verify",data:unknown) {
  const secret=process.env.FLOWSITES_AGREEMENT_SECRET;
  if(!secret||secret.length<32)throw new TRPCError({code:"PRECONDITION_FAILED",message:"FlowDocs integration is not configured. Work remains locked."});
  let response:Response;
  try { response=await fetch("https://myflowdoc.com/api/integrations/flowsites/"+path,{method:"POST",headers:{"Authorization":"Bearer "+secret,"Content-Type":"application/json"},body:JSON.stringify(data),signal:AbortSignal.timeout(25000)}); }
  catch { throw new TRPCError({code:"PRECONDITION_FAILED",message:"FlowDocs is unavailable. Work remains locked; retry."}); }
  if(!response.ok)throw new TRPCError({code:"PRECONDITION_FAILED",message:"FlowDocs could not confirm the agreement. Work remains locked; retry."});
  return await response.json();
}
export async function prepareAgreement(db:any,account:Account) {
  const gate=getGate(account);
  if(!gate)throw new TRPCError({code:"BAD_REQUEST",message:"This account has no new-project agreement."});
  if(gate.documentId&&gate.fileKey){
    const existing=await signedAgreement(account);
    if(gate.authorizedAt||!["changed","declined","void"].includes(existing.status))return {documentId:gate.documentId,status:existing.status};
  }
  const result=await callFlowDocs("agreement",payload(account,gate));
  if(!Number.isInteger(result.documentId)||typeof result.fileKey!=="string")throw new Error("Invalid FlowDocs response");
  await writeGate(db,account,{...gate,documentId:result.documentId,fileKey:result.fileKey});
  return {documentId:result.documentId as number,status:result.status as string};
}
export async function signedAgreement(account:Account) {
  const gate=getGate(account);
  if(!gate?.documentId||!gate.fileKey)return {signed:false,status:"not_created"};
  const result=await callFlowDocs("verify",{...payload(account,gate),documentId:gate.documentId,fileKey:gate.fileKey});
  return {signed:result.signed===true,status:String(result.status)};
}
/** Use one exact, reusable checkout for this agreement. No subscription is created here. */
export async function createAgreementCheckout(db:any,account:Account,invoice:typeof clientInvoices.$inferSelect) {
  const gate=getGate(account);
  if(!gate||gate.invoiceId!==invoice.id||invoice.totalAmountCents!==gate.initialAmountCents||!invoice.shareToken||!["open","overdue"].includes(invoice.status))throw new TRPCError({code:"PRECONDITION_FAILED",message:"The required agreement invoice must be finalized at the exact agreed amount."});
  if(!(await signedAgreement(account)).signed)throw new TRPCError({code:"PRECONDITION_FAILED",message:"Both signatures must be verified before payment."});
  const stripe=new Stripe(ENV.stripeSecretKey,{apiVersion:"2026-02-25.clover" as any});
  if(gate.checkoutSessionId){
    const previous=await stripe.checkout.sessions.retrieve(gate.checkoutSessionId);
    if(previous.status==="complete")throw new TRPCError({code:"PRECONDITION_FAILED",message:"Payment has already been submitted. Refresh the invoice."});
    if(previous.status==="open"&&previous.url&&previous.amount_total===gate.initialAmountCents)return {checkoutUrl:previous.url};
  }
  const metadata={invoiceId:String(invoice.id),clientAccountId:String(account.id),shareToken:invoice.shareToken,billingMode:"flowsites_agreement"};
  const session=await stripe.checkout.sessions.create({mode:"payment",payment_method_types:["card"],customer_email:account.clientEmail,metadata,payment_intent_data:{metadata},line_items:[{quantity:1,price_data:{currency:"usd",unit_amount:gate.initialAmountCents,product_data:{name:"FlowSites agreed upfront payment"}}}],success_url:`https://flow-sites.com/invoice/${invoice.shareToken}?payment=success`,cancel_url:`https://flow-sites.com/invoice/${invoice.shareToken}?payment=cancelled`},{idempotencyKey:`flowsites-agreement-${invoice.id}-${gate.checkoutSessionId||"first"}`});
  if(!session.livemode||!session.url)throw new TRPCError({code:"PRECONDITION_FAILED",message:"A live payment link could not be prepared."});
  await writeGate(db,account,{...gate,checkoutSessionId:session.id});
  return {checkoutUrl:session.url};
}
export async function verifyInitialPayment(db:any,account:Account) {
  const gate=getGate(account);
  if(!gate?.invoiceId||!gate.checkoutSessionId)return false;
  const [invoice]=await db.select().from(clientInvoices).where(and(eq(clientInvoices.id,gate.invoiceId),eq(clientInvoices.clientAccountId,account.id)));
  if(!invoice||!["open","overdue","paid"].includes(invoice.status)||invoice.totalAmountCents!==gate.initialAmountCents)return false;
  const stripe=new Stripe(ENV.stripeSecretKey,{apiVersion:"2026-02-25.clover" as any});
  const session=await stripe.checkout.sessions.retrieve(gate.checkoutSessionId);
  if(!session.livemode||session.mode!=="payment"||session.status!=="complete"||session.payment_status!=="paid"||session.currency!=="usd"||session.amount_total!==gate.initialAmountCents||session.metadata?.invoiceId!==String(invoice.id)||session.metadata?.clientAccountId!==String(account.id)||session.metadata?.shareToken!==invoice.shareToken||session.metadata?.billingMode!=="flowsites_agreement")return false;
  const id=typeof session.payment_intent==="string"?session.payment_intent:session.payment_intent?.id;
  if(!id)return false;
  const intent=await stripe.paymentIntents.retrieve(id,{expand:["latest_charge"]});
  const charge=intent.latest_charge as Stripe.Charge|null;
  if(!intent.livemode||intent.status!=="succeeded"||intent.currency!=="usd"||intent.amount_received!==gate.initialAmountCents||!charge?.paid||charge.refunded||charge.disputed||charge.amount_refunded)return false;
  if(invoice.status!=="paid"||invoice.stripePaymentIntentId!==id){
    // Reconcile through the provider even if the webhook was delayed or unavailable.
    await db.transaction(async(tx:any)=>{
      const [fresh]=await tx.select().from(clientInvoices).where(eq(clientInvoices.id,invoice.id)).for("update");
      if(!fresh||!["open","overdue","paid"].includes(fresh.status)||fresh.totalAmountCents!==gate.initialAmountCents)throw new Error("Invoice changed during verification");
      await tx.update(clientInvoices).set({status:"paid",paidAt:new Date(),stripePaymentIntentId:id}).where(eq(clientInvoices.id,invoice.id));
    });
  }
  return true;
}
export async function authorizeAccount(db:any,account:Account) {
  const gate=getGate(account);
  if(!gate)return;
  if(gate.authorizedAt)return;
  if(!(await signedAgreement(account)).signed)throw new TRPCError({code:"PRECONDITION_FAILED",message:"Both signatures on the exact FlowDocs agreement must be verified before work starts."});
  if(!(await verifyInitialPayment(db,account)))throw new TRPCError({code:"PRECONDITION_FAILED",message:"The required initial Stripe payment has not been verified. Work remains locked."});
  await writeGate(db,account,{...gate,authorizedAt:new Date().toISOString()});
}

export async function requireNewProjectAuthorization(db:any,email:string,businessName:string) {
  const rows:Account[]=await db.select().from(clientAccounts).where(and(eq(clientAccounts.clientEmail,email),eq(clientAccounts.businessName,businessName)));
  const account=rows.find(a=>!a.removedAt&&a.status==="active"&&getGate(a)?.authorizedAt&&!a.projectId);
  if(!account) throw new TRPCError({code:"PRECONDITION_FAILED",message:"Create the customer quote in onboarding, obtain both FlowDocs signatures and clear the required payment before starting a new project."});
  return account;
}
export async function requireExistingProjectAuthorization(db:any,projectId:number) {
  const accounts:Account[]=await db.select().from(clientAccounts).where(eq(clientAccounts.projectId,projectId));
  if(accounts.some(a=>getGate(a)&&(!getGate(a)?.authorizedAt||a.status!=="active")))throw new TRPCError({code:"PRECONDITION_FAILED",message:"Project work is locked pending the signed agreement and payment."});
}
export function requireAgreementOnboarding():void {
  throw new TRPCError({code:"PRECONDITION_FAILED",message:"Use Customers → Add customer to prepare the mandatory agreement and upfront invoice. No direct customer activation is permitted."});
}
