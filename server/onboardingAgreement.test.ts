import {describe,it,expect} from "vitest";
import {calculateAgreement,agreementBody,serviceValidationErrors,type AgreementService} from "../shared/onboardingAgreement";
const base: AgreementService={name:"Website",scope:"Five pages and a contact form",oneTimeFeeCents:100000,recurringFeeCents:4900,billingFrequency:"monthly",policy:"custom"};
describe("mandatory FlowSites agreement payment policy",()=>{
 it("requires half the custom project and first hosting period",()=>expect(calculateAgreement([base])).toEqual({oneTime:100000,recurring:4900,deposit:50000,initial:54900,remaining:50000}));
 it("keeps free website development free with $49 prepaid",()=>expect(calculateAgreement([{...base,policy:"free_website",oneTimeFeeCents:0}]).initial).toBe(4900));
 it("requires full payment on small jobs and advertising",()=>expect(calculateAgreement([{...base,policy:"small_job",recurringFeeCents:0},{...base,policy:"advertising",recurringFeeCents:0}]).initial).toBe(200000));
 it("rejects missing scope, zero fee, and altered free offer",()=>{
  expect(()=>calculateAgreement([{...base,scope:""}])).toThrow();
  expect(()=>calculateAgreement([{...base,oneTimeFeeCents:0,recurringFeeCents:0}])).toThrow();
  expect(()=>calculateAgreement([{...base,policy:"free_website",oneTimeFeeCents:100}])).toThrow();
 });
 it("includes exact fees and separates third party expenses",()=>{const body=agreementBody({businessName:"Example",clientName:"Test Customer",clientEmail:"test@example.com",services:[base]});expect(body).toContain("$549.00");expect(body).toContain("$500.00");expect(body).toContain("Five pages and a contact form");expect(body).toContain("separate from provider compensation");});
});

describe("onboarding service form regression",()=>{
 it("identifies the exact missing field and row for a custom service",()=>{
  const invalid={...base,name:"",scope:""};
  expect(serviceValidationErrors(invalid)).toEqual({name:"Enter a service name.",scope:"Describe what you will deliver."});
  expect(()=>calculateAgreement([base,invalid])).toThrow("Service 2: Enter a service name. Describe what you will deliver.");
 });
 it("requires a real recurring interval and accepts custom service names with mixed prices",()=>{
  const custom={...base,name:"web dev",scope:"test",oneTimeFeeCents:12500,recurringFeeCents:9900,billingFrequency:"one_time"};
  expect(serviceValidationErrors(custom).billingFrequency).toContain("recurring");
  const free={...base,name:"Website Design",scope:"test",policy:"free_website" as const,oneTimeFeeCents:0,recurringFeeCents:4900};
  const recurring={...base,name:"Test",scope:"Test",oneTimeFeeCents:0,recurringFeeCents:4800};
  expect(calculateAgreement([{...custom,billingFrequency:"monthly"},free,recurring])).toEqual({oneTime:12500,recurring:19600,deposit:6250,initial:25850,remaining:6250});
 });
});
