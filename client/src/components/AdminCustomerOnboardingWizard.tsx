import { calculateAgreement, agreementPolicy, serviceValidationErrors } from "../../../shared/onboardingAgreement";
import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";

type Service = {
  policy: typeof agreementPolicy[number];
  name: string;
  description: string;
  oneTimeFeeCents: number;
  recurringFeeCents: number;
  billingFrequency: "one_time" | "weekly" | "biweekly" | "monthly" | "annual";
  startDate: string;
  completionDate: string;
  scope: string;
  projectManagerId: number | null;
};

type Contact = { name: string; email: string; phone: string };

const SERVICE_OPTIONS = [
  "Free Website Program", "Custom Website Package", "Website Design", "Website Maintenance", "Website Hosting", "Mobile App Development", "SaaS Development", "CRM Development", "AI Chatbot Integration", "AI Voice Agent", "SEO", "Digital Marketing", "Domain Management", "Technical Support", "Custom Development",
];

const emptyService = (): Service => ({ policy: "custom", name: "", description: "", oneTimeFeeCents: 0, recurringFeeCents: 0, billingFrequency: "one_time", startDate: "", completionDate: "", scope: "", projectManagerId: null });

export function AdminCustomerOnboardingWizard({ isDark, onClose, onCreated, prefill }: { isDark: boolean; onClose: () => void; onCreated: (accountId?: number) => void; prefill?:{businessName:string;clientName:string;clientEmail:string;clientPhone?:string;websiteUrl?:string} }) {
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [agreementTerms,setAgreementTerms]=useState("");
  const [customer, setCustomer] = useState({ businessName: prefill?.businessName??"", clientName: prefill?.clientName??"", clientEmail: prefill?.clientEmail??"", clientPhone: prefill?.clientPhone??"", websiteUrl: prefill?.websiteUrl??"", industry: "", customerType: "business" as "business" | "individual", billingAddress: "", billingCity: "", billingState: "", billingZip: "", billingCountry: "United States", customerStatus: "active", referralSource: "", preferredCommunicationMethod: "email" as "email" | "phone" | "sms" | "either", adminNotes: "", assignedTechnicianId: null as number | null });
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [services, setServices] = useState<Service[]>([emptyService()]);
  const [balanceDueDate, setBalanceDueDate] = useState("");
  const [communication, setCommunication] = useState<"welcome" | "custom" | "cue" | "none">("none");
  const [emailSubject, setEmailSubject] = useState("Welcome to Flow Sites");
  const [emailBody, setEmailBody] = useState("Hello,\n\nWelcome to Flow Sites. We are looking forward to helping your business grow.");
  const create = trpc.clientBilling.adminCreateAccount.useMutation({ onSuccess: (result) => onCreated(result.id), onError: (e) => setError(e.message) });

  const oneTimeTotal = useMemo(() => services.reduce((sum, service) => sum + service.oneTimeFeeCents, 0), [services]);
  const recurringTotal = useMemo(() => services.reduce((sum, service) => sum + service.recurringFeeCents, 0), [services]);
  let quote: ReturnType<typeof calculateAgreement>|null=null;
  try { quote=calculateAgreement(services); } catch {}
  const remaining = quote?.remaining ?? oneTimeTotal;
  const inputClass = `w-full rounded-lg border px-3 py-2 text-sm outline-none ${isDark ? "border-white/10 bg-white/5 text-white placeholder:text-white/30" : "border-gray-200 bg-white text-gray-900 placeholder:text-gray-400"}`;
  const muted = isDark ? "text-white/50" : "text-gray-500";
  const panel = isDark ? "bg-white/5 border-white/10" : "bg-white border-gray-200 shadow-sm";

  function updateCustomer<K extends keyof typeof customer>(key: K, value: (typeof customer)[K]) { setCustomer(prev => ({ ...prev, [key]: value })); }
  function updateService(index: number, changes: Partial<Service>) {
    setServices(prev => prev.map((s,i)=>i===index?{...s,...changes}:s));
    setError(prev=>prev ? (()=>{try{calculateAgreement(services.map((s,i)=>i===index?{...s,...changes}:s));return "";}catch(e){return e instanceof Error?e.message:prev;}})() : "");
  }
  function validateCurrent() {
    if (step === 0 && (!customer.businessName.trim() || !customer.clientName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.clientEmail.trim()))) return "Business name, primary contact, and email are required.";
    if (step >= 1) { try { calculateAgreement(services); } catch(e) { return e instanceof Error?e.message:"Complete the service quote."; } }
    return "";
  }
  function next() { const message = validateCurrent(); if (message) { setError(message); return; } setError(""); setStep(current => Math.min(4, current + 1)); }
  function submit() {
    const message = validateCurrent(); if (message) { setError(message); return; }
    const recurring = recurringTotal;
    create.mutate({
      ...customer,
      monthlyPriceCents: recurring,
      billingStartDate: new Date().toISOString().slice(0, 10),
      assignedTechnicianId: customer.assignedTechnicianId,
      assignedPartnerId: null,
      authorizedContacts: contacts.filter(c => c.name && c.email),
      services,
      agreementTerms,
      paymentArrangement: { type: "down_payment", projectTotalCents: oneTimeTotal, downPaymentCents: quote?.deposit??0, remainingBalanceCents: remaining, installmentAmountCents: 0, balanceDueDate, recurringAmountCents: recurring },
      communicationPreference: communication,
      adminNotes: `${customer.adminNotes}${communication !== "none" ? `\nCommunication draft prepared: ${communication}. Subject: ${emailSubject}\n${emailBody}` : ""}`.trim(),
    });
  }

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6">
    <div className={`flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border ${panel}`}>
      <div className={`flex items-center justify-between border-b px-5 py-4 ${isDark ? "border-white/10" : "border-gray-200"}`}>
        <div><p className={`text-[10px] font-semibold uppercase tracking-[0.18em] ${muted}`}>Customer onboarding</p><h2 className={`text-xl font-semibold ${isDark ? "text-white" : "text-gray-900"}`}>Add customer</h2></div>
        <button onClick={onClose} className={`text-sm ${muted}`}>Cancel</button>
      </div>
      <div className={`grid grid-cols-5 border-b px-4 py-3 ${isDark ? "border-white/10" : "border-gray-200"}`}>
        {["Customer", "Services", "Agreement", "Communication", "Review"].map((label, index) => <button key={label} onClick={() => index < step && setStep(index)} className={`text-left text-xs ${index === step ? "font-semibold text-blue-600" : muted}`}><span className={`mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full border text-[10px] ${index === step ? "border-blue-600 bg-blue-600 text-white" : isDark ? "border-white/20" : "border-gray-300"}`}>{index + 1}</span>{label}</button>)}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {step === 0 && <div className="space-y-5"><Section title="Business information" muted={muted}><div className="grid gap-3 md:grid-cols-2">{[["Business name *", "businessName"], ["Primary contact name *", "clientName"], ["Email address *", "clientEmail"], ["Phone number", "clientPhone"], ["Website", "websiteUrl"], ["Business type / industry", "industry"], ["Billing address", "billingAddress"], ["City", "billingCity"], ["State", "billingState"], ["ZIP code", "billingZip"], ["Country", "billingCountry"]].map(([label, key]) => <label key={key} className="space-y-1"><span className={`text-xs ${muted}`}>{label}</span><input className={inputClass} type={key === "clientEmail" ? "email" : "text"} value={customer[key as keyof typeof customer] as string} onChange={e => updateCustomer(key as keyof typeof customer, e.target.value as never)} /></label>)}</div></Section><Section title="Account details" muted={muted}><div className="grid gap-3 md:grid-cols-3"><Select label="Customer type" value={customer.customerType} onChange={v => updateCustomer("customerType", v as never)} options={[["business", "Business"], ["individual", "Individual"]]} inputClass={inputClass} muted={muted}/><p className="text-sm">Status: locked until signed and paid</p><Select label="Preferred communication" value={customer.preferredCommunicationMethod} onChange={v => updateCustomer("preferredCommunicationMethod", v as never)} options={[["email", "Email"], ["phone", "Phone"], ["sms", "SMS"], ["either", "Either"]]} inputClass={inputClass} muted={muted}/></div><div className="mt-3 grid gap-3 md:grid-cols-2"><label className="space-y-1"><span className={`text-xs ${muted}`}>Referral source</span><input className={inputClass} value={customer.referralSource} onChange={e => updateCustomer("referralSource", e.target.value)}/></label><p className="text-sm">Assign development after authorization.</p></div></Section><Section title="Authorized contacts" muted={muted}>{contacts.map((contact, index) => <div key={index} className="mb-2 grid gap-2 md:grid-cols-[1fr_1fr_1fr_auto]"><input className={inputClass} placeholder="Name" value={contact.name} onChange={e => setContacts(prev => prev.map((c, i) => i === index ? {...c, name: e.target.value} : c))}/><input className={inputClass} placeholder="Email" type="email" value={contact.email} onChange={e => setContacts(prev => prev.map((c, i) => i === index ? {...c, email: e.target.value} : c))}/><input className={inputClass} placeholder="Phone" value={contact.phone} onChange={e => setContacts(prev => prev.map((c, i) => i === index ? {...c, phone: e.target.value} : c))}/><button className="text-xs text-red-500" onClick={() => setContacts(prev => prev.filter((_, i) => i !== index))}>Remove</button></div>)}<button className="text-xs font-semibold text-blue-600" onClick={() => setContacts(prev => [...prev, {name: "", email: "", phone: ""}])}>+ Add authorized contact</button></Section></div>}
        {step === 1 && <Section title="Services purchased" muted={muted}>
          <p className={`mb-4 text-sm ${muted}`}>Add at least one service. Enter the deliverables and fees; the required upfront payment is calculated automatically.</p>
          {services.map((service, index) => {
            const issues = error ? serviceValidationErrors(service) : {};
            const preset = SERVICE_OPTIONS.includes(service.name) ? service.name : "__custom";
            const free = service.policy === "free_website";
            const fieldError = (key: keyof typeof issues) => issues[key] ? <span className="block text-xs text-red-500" role="alert">{issues[key]}</span> : null;
            return <div key={index} className={`mb-4 grid gap-3 rounded-xl border p-4 md:grid-cols-2 ${isDark ? "border-white/10" : "border-gray-200"}`}>
              <div className="col-span-full flex items-center justify-between"><h4 className="font-semibold text-sm">Service {index + 1}</h4><button type="button" className="text-xs text-red-500" onClick={() => {setServices(prev=>prev.filter((_,i)=>i!==index));setError("");}}>Remove service</button></div>
              <label className="space-y-1"><span className={`text-xs ${muted}`}>Service type</span><select className={inputClass} value={preset} onChange={e=>{const name=e.target.value;updateService(index,name==="__custom"?{name:""}:name==="Free Website Program"?{name,policy:"free_website",oneTimeFeeCents:0,recurringFeeCents:4900,billingFrequency:"monthly"}:{name});}}><option value="__custom">Custom service (enter name)</option>{SERVICE_OPTIONS.map(option=><option key={option} value={option}>{option}</option>)}</select></label>
              <label className="space-y-1"><span className={`text-xs ${muted}`}>Service name *</span><input className={inputClass} placeholder="e.g. Website development" value={service.name} aria-invalid={!!issues.name} onChange={e=>updateService(index,{name:e.target.value})}/>{fieldError("name")}</label>
              <label className="col-span-full space-y-1"><span className={`text-xs ${muted}`}>Scope of work / deliverables *</span><textarea className={`${inputClass} min-h-20`} maxLength={4000} placeholder="e.g. Five-page website, mobile layout, contact form and two revisions" value={service.scope} aria-invalid={!!issues.scope} onChange={e=>updateService(index,{scope:e.target.value})}/>{fieldError("scope")}</label>
              <label className="space-y-1"><span className={`text-xs ${muted}`}>Additional description (optional)</span><input className={inputClass} maxLength={2000} placeholder="Additional details" value={service.description} onChange={e=>updateService(index,{description:e.target.value})}/></label>
              <label className="space-y-1"><span className={`text-xs ${muted}`}>Required payment policy</span><select className={inputClass} value={service.policy} onChange={e=>updateService(index,{policy:e.target.value as Service["policy"],...(e.target.value==="free_website"?{oneTimeFeeCents:0,recurringFeeCents:4900,billingFrequency:"monthly" as const}: {})})}><option value="custom">Custom project — 50% upfront</option><option value="free_website">Free website — first $49 monthly payment</option><option value="marketing">Marketing — first period prepaid</option><option value="advertising">Advertising budget — 100% prepaid</option><option value="small_job">Small technical job — 100% upfront</option></select>{fieldError("policy")}</label>
              <label className="space-y-1"><span className={`text-xs ${muted}`}>One-time fee ($)</span><MoneyField className={inputClass} disabled={free} cents={service.oneTimeFeeCents} onChange={oneTimeFeeCents=>updateService(index,{oneTimeFeeCents})}/>{fieldError("oneTimeFeeCents")}</label>
              <label className="space-y-1"><span className={`text-xs ${muted}`}>Recurring fee ($)</span><MoneyField className={inputClass} disabled={free} cents={service.recurringFeeCents} onChange={recurringFeeCents=>updateService(index,{recurringFeeCents,billingFrequency:recurringFeeCents>0&&service.billingFrequency==="one_time"?"monthly":recurringFeeCents===0?"one_time":service.billingFrequency})}/>{fieldError("recurringFeeCents")}</label>
              <label className="space-y-1"><span className={`text-xs ${muted}`}>Recurring billing frequency</span><select className={inputClass} value={service.billingFrequency} disabled={free||service.recurringFeeCents===0} onChange={e=>updateService(index,{billingFrequency:e.target.value as Service["billingFrequency"]})}>{service.recurringFeeCents===0&&<option value="one_time">No recurring billing</option>}<option value="weekly">Weekly</option><option value="biweekly">Biweekly</option><option value="monthly">Monthly</option><option value="annual">Annual</option></select>{fieldError("billingFrequency")}</label>
              <div className="self-end text-sm text-blue-600 font-medium">{free?"$49/month — fixed free-website offer":`Upfront: ${format((service.policy==="custom"?Math.ceil(service.oneTimeFeeCents/2):service.oneTimeFeeCents)+service.recurringFeeCents)}`}</div>
            </div>;
          })}
          <button className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-600" onClick={()=>{setServices(prev=>[...prev,emptyService()]);setError("");}}>+ Add service</button>
          <div className={`mt-5 grid gap-3 rounded-xl p-4 md:grid-cols-3 ${isDark?"bg-white/5":"bg-gray-50"}`}><Metric label="One-time services" value={format(oneTimeTotal)} muted={muted}/><Metric label="Recurring services (first periods)" value={format(recurringTotal)} muted={muted}/><Metric label="Required upfront payment" value={quote?format(quote.initial):"Complete services"} muted={muted}/></div>
        </Section>}
        {step === 2 && <Section title="Mandatory payment and agreement" muted={muted}><p className="mb-3 text-sm">Both parties must sign in FlowDocs, then the customer pays the required initial amount. Development remains locked until both are verified.</p><div className="grid gap-3 md:grid-cols-3"><Metric label="One-time service total" value={format(oneTimeTotal)} muted={muted}/><Metric label="Required upfront payment" value={format(quote?.initial??0)} muted={muted}/><Metric label="Remaining one-time balance" value={format(remaining)} muted={muted}/></div><label className="mt-4 block space-y-1"><span className={`text-xs ${muted}`}>Remaining balance due date (otherwise before delivery)</span><input className={inputClass} type="date" value={balanceDueDate} onChange={e=>setBalanceDueDate(e.target.value)}/></label><label className="mt-4 block space-y-1"><span className={`text-xs ${muted}`}>Agreed revisions, delivery schedule, cancellations, refunds and ownership terms</span><textarea className={`${inputClass} min-h-32`} value={agreementTerms} onChange={e=>setAgreementTerms(e.target.value)} placeholder="Enter negotiated additional terms, if any"/></label></Section>}
        {step === 3 && <Section title="Customer communication" muted={muted}><p className={`mb-4 text-sm ${muted}`}>Nothing sends automatically. Choose a draft communication now, then confirm sending deliberately after review.</p><div className="grid gap-3 md:grid-cols-2">{[["none", "No email"], ["welcome", "Welcome email"], ["custom", "Custom email"], ["cue", "Cue AI email"]].map(([value, label]) => <button key={value} onClick={() => setCommunication(value as typeof communication)} className={`rounded-xl border p-4 text-left ${communication === value ? "border-blue-600 ring-1 ring-blue-600" : isDark ? "border-white/10" : "border-gray-200"}`}><p className="text-sm font-semibold">{label}</p><p className={`mt-1 text-xs ${muted}`}>{value === "cue" ? "Cue uses this customer and service pricing to draft the message." : value === "none" ? "Create the record without a message." : "Prepare an editable message for representative confirmation."}</p></button>)}</div>{communication !== "none" && <div className="mt-4 space-y-3"><label className="block space-y-1"><span className={`text-xs ${muted}`}>Subject</span><input className={inputClass} value={emailSubject} onChange={e => setEmailSubject(e.target.value)}/></label><label className="block space-y-1"><span className={`text-xs ${muted}`}>Email body</span><textarea className={`${inputClass} min-h-40`} value={emailBody} onChange={e => setEmailBody(e.target.value)}/></label><p className={`text-xs ${muted}`}>This draft is saved in the customer onboarding notes for review. Sending remains a separate deliberate action.</p></div>}</Section>}
        {step === 4 && <Section title="Review & create" muted={muted}><div className="grid gap-4 md:grid-cols-2"><Summary title="Customer" items={[customer.businessName, customer.clientName, customer.clientEmail, customer.clientPhone || "No phone", customer.industry || "Industry not specified"]} muted={muted}/><Summary title="Services" items={services.length ? services.map(s => `${s.name}: ${format(s.oneTimeFeeCents)} one-time${s.recurringFeeCents ? ` + ${format(s.recurringFeeCents)} recurring` : ""}`) : ["No services selected"]} muted={muted}/><Summary title="Payment" items={[`Arrangement: mandatory upfront payment`, `Project total: ${format(oneTimeTotal)}`, `Required upfront: ${format(quote?.initial??0)}`, `Remaining: ${format(remaining)}`, recurringTotal ? `Recurring: ${format(recurringTotal)} / listed billing periods` : "No recurring charge"]} muted={muted}/><Summary title="Communication" items={[communication === "none" ? "No email" : communication, communication === "none" ? "Nothing will be sent" : emailSubject, "Invoice remains draft until Finalize & Send"]} muted={muted}/></div><div className={`mt-5 rounded-xl border p-4 text-sm ${isDark ? "border-amber-500/30 bg-amber-500/10" : "border-amber-200 bg-amber-50"}`}>Creates a locked customer record and draft upfront invoice. Open the FlowDocs agreement from the customer record to review and send it. No work is authorized, no email is sent, and no card is charged automatically.</div></Section>}
        
      </div>
      <div role="alert" className={error?"px-5 pt-3 text-sm text-red-500": "hidden"}>{error}</div>
      <div className={`flex items-center justify-between border-t px-5 py-4 ${isDark ? "border-white/10" : "border-gray-200"}`}><button disabled={step === 0} onClick={() => setStep(current => Math.max(0, current - 1))} className={`rounded-lg px-4 py-2 text-sm ${muted} disabled:opacity-30`}>Back</button><div className="flex gap-2"><button onClick={onClose} className={`rounded-lg px-4 py-2 text-sm ${muted}`}>Cancel</button>{step < 4 ? <button onClick={next} className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white">Continue</button> : <button onClick={submit} disabled={create.isPending} className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{create.isPending ? "Saving…" : "Save & require agreement"}</button>}</div></div>
    </div>
  </div>;
}

function Section({ title, muted, children }: { title: string; muted: string; children: React.ReactNode }) { return <section><h3 className="mb-1 text-base font-semibold">{title}</h3><div className={`mb-4 text-xs ${muted}`}>Review each field before continuing.</div>{children}</section>; }
function Select({ label, value, onChange, options, inputClass, muted }: { label: string; value: string; onChange: (value: string) => void; options: string[][]; inputClass: string; muted: string }) { return <label className="space-y-1"><span className={`text-xs ${muted}`}>{label}</span><select className={inputClass} value={value} onChange={e => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>; }
function Metric({ label, value, muted }: { label: string; value: string; muted: string }) { return <div><p className={`text-xs ${muted}`}>{label}</p><p className="mt-1 text-lg font-semibold">{value}</p></div>; }
function Summary({ title, items, muted }: { title: string; items: string[]; muted: string }) { return <div className="rounded-xl border border-gray-200 p-4"><h4 className="mb-2 text-sm font-semibold">{title}</h4>{items.map((item, i) => <p key={i} className={`border-b py-1.5 text-xs last:border-0 ${muted}`}>{item}</p>)}</div>; }
function format(cents: number) { return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }

function MoneyField({className,cents,disabled,onChange}:{className:string;cents:number;disabled:boolean;onChange:(cents:number)=>void}) {
  const [draft,setDraft]=useState<string|null>(null);
  return <input type="text" inputMode="decimal" className={className} disabled={disabled} value={draft??(cents/100).toFixed(2)} onFocus={e=>{setDraft(cents===0?"":String(cents/100));e.target.select();}} onBlur={()=>setDraft(null)} onChange={e=>{const raw=e.target.value;if(!/^\d*(?:\.\d{0,2})?$/.test(raw))return;setDraft(raw);const n=Number(raw||0);onChange(Number.isFinite(n)?Math.round(n*100):0);}}/>;
}
