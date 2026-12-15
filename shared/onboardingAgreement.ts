export const agreementPolicy = ["custom", "free_website", "marketing", "advertising", "small_job"] as const;
export type AgreementService = {name:string;description?:string;scope?:string;oneTimeFeeCents:number;recurringFeeCents:number;billingFrequency:string;startDate?:string;completionDate?:string;policy?:typeof agreementPolicy[number]};
export const cents = (amount:number) => "$" + (amount/100).toFixed(2);
export function serviceValidationErrors(s: AgreementService): Partial<Record<"name"|"scope"|"policy"|"oneTimeFeeCents"|"recurringFeeCents"|"billingFrequency",string>> {
  const errors: ReturnType<typeof serviceValidationErrors> = {};
  if (!s.name.trim()) errors.name = "Enter a service name.";
  if (!s.scope?.trim()) errors.scope = "Describe what you will deliver.";
  if (!s.policy || !agreementPolicy.includes(s.policy)) errors.policy = "Choose a payment policy.";
  if (!Number.isSafeInteger(s.oneTimeFeeCents) || s.oneTimeFeeCents < 0) errors.oneTimeFeeCents = "Enter a valid nonnegative fee.";
  if (!Number.isSafeInteger(s.recurringFeeCents) || s.recurringFeeCents < 0) errors.recurringFeeCents = "Enter a valid nonnegative fee.";
  if (!errors.oneTimeFeeCents && !errors.recurringFeeCents && s.oneTimeFeeCents===0 && s.recurringFeeCents===0) errors.oneTimeFeeCents = "Enter a one-time or recurring fee.";
  if (!["one_time","weekly","biweekly","monthly","annual"].includes(s.billingFrequency) || s.recurringFeeCents>0 && s.billingFrequency==="one_time") errors.billingFrequency = "Choose how often the recurring fee is billed.";
  if (s.policy==="free_website" && (s.oneTimeFeeCents!==0 || s.recurringFeeCents!==4900 || s.billingFrequency!=="monthly")) errors.policy = "The free website program requires $0 development and $49/month hosting.";
  return errors;
}
export function calculateAgreement(services: AgreementService[]) {
  if (!services.length) throw new Error("Add at least one service.");
  for (let index=0; index<services.length; index++) {
    const errors = Object.values(serviceValidationErrors(services[index]));
    if (errors.length) throw new Error(`Service ${index+1}: ${errors.join(" ")}`);
  }
  const oneTime = services.reduce((n,s)=>n+s.oneTimeFeeCents,0);
  const recurring = services.reduce((n,s)=>n+s.recurringFeeCents,0);
  const deposit = services.reduce((n,s)=>n+(s.policy==="custom"?Math.ceil(s.oneTimeFeeCents/2):s.oneTimeFeeCents),0);
  const initial = deposit+recurring;
  if (initial<100||initial>100000000) throw new Error("The required initial payment must be at least $1 and below $1,000,000.");
  return {oneTime, recurring, deposit, initial, remaining:oneTime-deposit};
}
export function agreementBody(input:{businessName:string;clientName:string;clientEmail:string;services:AgreementService[];balanceDueDate?:string;additionalTerms?:string}) {
  const totals=calculateAgreement(input.services);
  return [
    "## Parties",
    "Provider: Flowsites Corp (FlowSites)",
    `Customer: ${input.businessName} — ${input.clientName} (${input.clientEmail})`,
    "## Agreed scope and compensation",
    ...input.services.flatMap(s=>[
      s.name, s.description||"", `Deliverables: ${s.scope}`,
      `One-time fee: ${cents(s.oneTimeFeeCents)} USD; recurring: ${cents(s.recurringFeeCents)} USD (${s.billingFrequency.replace("_"," ")}).`,
      `Start: ${s.startDate||"after signatures, cleared initial payment and receipt of required materials"}; target completion: ${s.completionDate||"as agreed in the scope"}.`
    ]),
    "## Payment schedule",
    `One-time project total: ${cents(totals.oneTime)} USD.`,
    `Required initial payment: ${cents(totals.initial)} USD, consisting of ${cents(totals.deposit)} toward one-time services and ${cents(totals.recurring)} for the first recurring service periods listed above.`,
    `Remaining one-time balance: ${cents(totals.remaining)} USD, due ${input.balanceDueDate||"before launch, handover or final delivery"}.`,
    "Recurring charges are billed on the listed service frequencies after the initial paid periods. Any automatic recurring payment authorization is separate.",
    "Advertising budgets and third-party subscriptions or expenses are separate from provider compensation and are not credited against service fees unless both parties expressly agree in writing. No unapproved third-party charges.",
    "## Work authorization and changes",
    "No development or service work begins until both parties sign this agreement and the required initial payment is received. The customer will supply necessary content, access and feedback. Changes to scope, price, deadlines, revisions, cancellation, refunds or ownership terms must be agreed in writing before affected work proceeds.",
    "Final delivery, publication or transfer is subject to payment of the agreed outstanding project balance.",
    "## Additional agreed terms",
    input.additionalTerms?.trim()||"No additional terms agreed.",
    "## Acceptance",
    "The signers acknowledge the scope, fees and payment conditions above and confirm that they are authorized to sign for their respective parties."
  ].filter(Boolean).join("\n\n");
}
