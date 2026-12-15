import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
const fake=vi.hoisted(()=>({session:{} as any,intent:{} as any,create:vi.fn(),retrieve:vi.fn(),retrieveIntent:vi.fn(),signed:false,body:"",account:{} as any,invoice:{} as any}));
vi.mock("stripe",()=>({default:class {checkout={sessions:{create:fake.create,retrieve:fake.retrieve}};paymentIntents={retrieve:fake.retrieveIntent}}}));
import {clientAccounts,clientInvoices} from "../drizzle/schema";
import {agreementBody,calculateAgreement} from "../shared/onboardingAgreement";
import {authorizeAccount,createAgreementCheckout,getGate,prepareAgreement,requireNewProjectAuthorization,verifyInitialPayment} from "./onboardingAgreement";
const db:any={select:()=>({from:(table:any)=>({where:()=>Object.assign(Promise.resolve([table===clientInvoices?fake.invoice:fake.account]),{for:async()=>[table===clientInvoices?fake.invoice:fake.account]})})}),update:(table:any)=>({set:(data:any)=>({where:async()=>Object.assign(table===clientInvoices?fake.invoice:fake.account,data)})}),transaction:async(fn:any)=>fn(db)};
const services=[{name:"Business website",scope:"Five pages and contact form",oneTimeFeeCents:100000,recurringFeeCents:4900,billingFrequency:"monthly",policy:"custom" as const}];
beforeEach(()=>{
 vi.stubEnv("FLOWSITES_AGREEMENT_SECRET","synthetic-test-secret-longer-than-32-characters");
 fake.signed=false;fake.create.mockReset();fake.retrieve.mockReset();fake.retrieveIntent.mockReset();
 fake.body=agreementBody({businessName:"Synthetic company",clientName:"Synthetic Customer",clientEmail:"customer@example.invalid",services});
 fake.account={id:9,clientName:"Synthetic Customer",clientEmail:"customer@example.invalid",businessName:"Synthetic company",status:"paused",paymentArrangementJson:JSON.stringify({agreementGate:{version:1,body:fake.body,initialAmountCents:calculateAgreement(services).initial,invoiceId:31}})};
 fake.invoice={id:31,status:"open",totalAmountCents:54900,shareToken:"test-only"};
 fake.session={id:"cs_test_simulation",livemode:true,mode:"payment",status:"open",payment_status:"unpaid",currency:"usd",amount_total:54900,url:"https://example.invalid/checkout",metadata:{invoiceId:"31",clientAccountId:"9",shareToken:"test-only",billingMode:"flowsites_agreement"},payment_intent:"pi_simulated"};
 fake.intent={livemode:true,status:"succeeded",currency:"usd",amount_received:54900,latest_charge:{paid:true,refunded:false,disputed:false,amount_refunded:0}};
 fake.create.mockImplementation(async()=>fake.session);fake.retrieve.mockImplementation(async()=>fake.session);fake.retrieveIntent.mockImplementation(async()=>fake.intent);
 vi.stubGlobal("fetch",vi.fn(async(url:string,init:any)=>{
   const p=JSON.parse(init.body);expect(p.body).toBe(fake.body);expect(p.reference).toMatch(/^FS-9-[a-f0-9]{64}$/);
   return Response.json(url.endsWith("/agreement")?{documentId:77,fileKey:"original.pdf",status:"draft"}:{signed:fake.signed,status:fake.signed?"completed":"pending"});
 }));
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs()});
describe("FlowSites full agreement and payment gate (synthetic FlowDocs and Stripe)",()=>{
 it("prepares the proposal, rejects unsigned checkout, validates payment and releases exactly one project",async()=>{
  expect(await prepareAgreement(db,fake.account)).toEqual({documentId:77,status:"draft"});
  expect(getGate(fake.account)?.documentId).toBe(77);
  await expect(createAgreementCheckout(db,fake.account,fake.invoice)).rejects.toThrow("Both signatures");
  await expect(authorizeAccount(db,fake.account)).rejects.toThrow("Both signatures");
  fake.signed=true;
  expect(await createAgreementCheckout(db,fake.account,fake.invoice)).toEqual({checkoutUrl:"https://example.invalid/checkout"});
  expect(fake.create.mock.calls[0][0].line_items[0].price_data.unit_amount).toBe(54900);
  await expect(authorizeAccount(db,fake.account)).rejects.toThrow("payment");
  await createAgreementCheckout(db,fake.account,fake.invoice);expect(fake.create).toHaveBeenCalledTimes(1);
  fake.session.status="complete";fake.session.payment_status="paid";
  expect(await verifyInitialPayment(db,fake.account)).toBe(true);
  expect(fake.invoice.status).toBe("paid");
  await authorizeAccount(db,fake.account);expect(getGate(fake.account)?.authorizedAt).toBeTruthy();
  fake.account.status="active";expect(await requireNewProjectAuthorization(db,fake.account.clientEmail,fake.account.businessName)).toBe(fake.account);
  fake.account.projectId=99;await expect(requireNewProjectAuthorization(db,fake.account.clientEmail,fake.account.businessName)).rejects.toThrow();
 });
 it("rejects incorrect amounts and refunded or disputed payments",async()=>{
  await prepareAgreement(db,fake.account);fake.signed=true;await createAgreementCheckout(db,fake.account,fake.invoice);
  fake.session.status="complete";fake.session.payment_status="paid";fake.session.amount_total=1;
  expect(await verifyInitialPayment(db,fake.account)).toBe(false);
  fake.session.amount_total=54900;fake.intent.latest_charge.refunded=true;expect(await verifyInitialPayment(db,fake.account)).toBe(false);
  fake.intent.latest_charge.refunded=false;fake.intent.latest_charge.disputed=true;expect(await verifyInitialPayment(db,fake.account)).toBe(false);
 });
});
