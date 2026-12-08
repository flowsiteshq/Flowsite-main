import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  Check,
  CalendarDays,
  ShieldCheck,
  Globe,
  BarChart3,
  Users,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useSEO } from "@/hooks/useSEO";

import {
  freeWebsiteInquirySchema,
  noWebsiteYet,
  offerIndustries as industries,
  offerServices as services,
} from "@shared/freeWebsiteInquiry";

const work = [
  {
    name: "MyDojo Martial Arts",
    industry: "Fitness & education",
    image: "/portfolio/mydojo-clean.webp",
  },
  {
    name: "Creative Cyber",
    industry: "Technology",
    image: "/portfolio/creativecyber-clean.webp",
  },
  {
    name: "Green Bahamas",
    industry: "Travel & hospitality",
    image: "/portfolio/greenbahamas-clean.webp",
  },
];
const inputClass =
  "mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

export default function FreeWebsiteOffer() {
  useSEO({
    title: "Get a Free Website | FlowSites",
    description:
      "Get a professional one-page business website with no upfront design fee. Hosting and maintenance are $49 per month.",
    canonical: "/free-website-offer",
  });
  const [form, setForm] = useState({
    contactName: "",
    businessName: "",
    email: "",
    phone: "",
    industry: "",
    website: "",
  });
  const [interests, setInterests] = useState<Array<(typeof services)[number]>>(
    []
  );
  const [submitted, setSubmitted] = useState(false);
  const [websiteStatus, setWebsiteStatus] = useState("");
  const [formError, setFormError] = useState("");
  const capture = trpc.leads.captureCampaignInquiry.useMutation({
    onSuccess: () => {
      setSubmitted(true);
      try {
        sessionStorage.setItem(
          "flowsites-offer-booking",
          JSON.stringify({
            guestName: form.contactName,
            guestEmail: form.email,
            guestPhone: form.phone,
            businessName: form.businessName,
          })
        );
      } catch {
        /* Booking remains available without storage. */
      }
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (capture.isPending || submitted) return;
    const params = new URLSearchParams(window.location.search);
    const result = freeWebsiteInquirySchema.safeParse({
      ...form,
      website:
        websiteStatus === "none"
          ? noWebsiteYet
          : websiteStatus === "existing"
            ? form.website
            : "",
      interests,
      campaignSource: (params.get("utm_source") || "").slice(0, 100),
      campaignName: (params.get("utm_campaign") || "").slice(0, 150),
      campaignMedium: (params.get("utm_medium") || "").slice(0, 100),
      campaignContent: (params.get("utm_content") || "").slice(0, 150),
    });
    if (!result.success) {
      setFormError(
        result.error.issues[0]?.message || "Complete all required fields."
      );
      return;
    }
    setFormError("");
    capture.mutate(result.data);
  };
  const update = (key: keyof typeof form, value: string) =>
    setForm(previous => ({ ...previous, [key]: value }));

  return (
    <div className="bg-white text-slate-950">
      <header className="border-b border-slate-100 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link href="/" aria-label="FlowSites home">
            <img
              src="/flowsites-logo-transparent.png"
              alt="FlowSites"
              className="h-10 w-auto object-contain"
            />
          </Link>
          <a
            href="tel:+18889333010"
            className="text-sm font-semibold text-slate-600"
          >
            (888) 933-3010
          </a>
        </div>
      </header>
      <section
        className="bg-[#050e22] px-5 py-10 text-white sm:py-14"
        style={{
          backgroundImage:
            "radial-gradient(ellipse at 25% 30%, #123b69 0%, transparent 48%)",
        }}
      >
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1fr_0.95fr] lg:items-center">
          <div>
            <p className="mb-4 text-xs font-bold uppercase tracking-[.18em] text-blue-300">
              For business owners
            </p>
            <h1 className="text-4xl font-black leading-[1.05] tracking-[-.05em] sm:text-6xl">
              Your new website.
              <br />
              <span className="text-blue-300">Built for free.</span>
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-slate-300">
              Get a professional one-page website that helps customers find you, trust
              you, and get in touch.
            </p>
            <div className="mt-6 flex items-end gap-3">
              <span className="text-5xl font-black tracking-tight">$0</span>
              <span className="pb-1 text-sm text-slate-300">
                upfront design fee
              </span>
            </div>
            <p className="mt-2 text-xl font-bold text-blue-200">
              $49/month{" "}
              <span className="text-base font-normal text-slate-300">
                hosting &amp; maintenance
              </span>
            </p>
            <ul className="mt-6 grid gap-3 text-sm text-slate-200 sm:grid-cols-2">
              {[
                "Professional website design",
                "Mobile-friendly experience",
                "Website hosting & maintenance",
                "Your own client dashboard",
              ].map(item => (
                <li key={item} className="flex items-center gap-2">
                  <Check size={17} className="shrink-0 text-cyan-300" />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-xs leading-relaxed text-slate-400">
              Applies to qualifying one-page business websites. Scope, service
              terms and any additional costs are confirmed before enrollment.
            </p>
          </div>
          <div
            id="lead-form"
            className="rounded-2xl bg-white p-5 text-slate-950 shadow-2xl sm:p-7"
          >
            {submitted ? (
              <div role="status" className="py-10 text-center">
                <Check className="mx-auto h-12 w-12 rounded-full bg-emerald-50 p-3 text-emerald-600" />
                <h2 className="mt-5 text-3xl font-black">
                  You're one step closer.
                </h2>
                <p className="mt-3 text-slate-600">
                  Your inquiry is saved. Choose a time to meet with our team and
                  discuss your new website.
                </p>
                <Link
                  href="/schedule?from=free-website-offer"
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 font-bold text-white"
                >
                  <CalendarDays size={19} /> Book my free consultation{" "}
                  <ArrowRight size={17} />
                </Link>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4">
                <div>
                  <h2 className="text-2xl font-black tracking-tight">
                    Get your free website
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Tell us a little about your business to get started. All
                    fields are required.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm font-semibold">
                    Full name
                    <input
                      autoComplete="name"
                      required
                      minLength={2}
                      maxLength={255}
                      className={inputClass}
                      value={form.contactName}
                      onChange={e => update("contactName", e.target.value)}
                      placeholder="Jane Smith"
                    />
                  </label>
                  <label className="text-sm font-semibold">
                    Business name
                    <input
                      autoComplete="organization"
                      required
                      minLength={2}
                      maxLength={255}
                      className={inputClass}
                      value={form.businessName}
                      onChange={e => update("businessName", e.target.value)}
                      placeholder="Your business"
                    />
                  </label>
                  <label className="text-sm font-semibold">
                    Email address
                    <input
                      autoComplete="email"
                      type="email"
                      required
                      maxLength={320}
                      className={inputClass}
                      value={form.email}
                      onChange={e => update("email", e.target.value)}
                      placeholder="you@business.com"
                    />
                  </label>
                  <label className="text-sm font-semibold">
                    Phone number
                    <input
                      autoComplete="tel"
                      type="tel"
                      required
                      minLength={7}
                      maxLength={50}
                      className={inputClass}
                      value={form.phone}
                      onChange={e => update("phone", e.target.value)}
                      placeholder="(555) 555-0100"
                    />
                  </label>
                  <label className="text-sm font-semibold">
                    Industry
                    <select
                      required
                      className={inputClass}
                      value={form.industry}
                      onChange={e => update("industry", e.target.value)}
                    >
                      <option value="">Select industry</option>
                      {industries.map(industry => (
                        <option key={industry}>{industry}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm font-semibold">
                    Current website
                    <select
                      required
                      className={inputClass}
                      value={websiteStatus}
                      onChange={e => {
                        setWebsiteStatus(e.target.value);
                        update("website", "");
                      }}
                    >
                      <option value="">Select an option</option>
                      <option value="existing">I have a website</option>
                      <option value="none">No website yet</option>
                    </select>
                  </label>
                  {websiteStatus === "existing" && (
                    <label className="text-sm font-semibold sm:col-span-2">
                      Website address
                      <input
                        required
                        maxLength={500}
                        className={inputClass}
                        value={form.website}
                        onChange={e => update("website", e.target.value)}
                        placeholder="yourbusiness.com"
                      />
                    </label>
                  )}
                </div>
                <fieldset>
                  <legend className="text-sm font-semibold">
                    What are you interested in? (Select at least one)
                  </legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {services.map(service => (
                      <label
                        key={service}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${interests.includes(service) ? "border-blue-500 bg-blue-50 text-blue-800" : "border-slate-200 text-slate-600"}`}
                      >
                        <input
                          type="checkbox"
                          className="accent-blue-600"
                          checked={interests.includes(service)}
                          onChange={e =>
                            setInterests(previous =>
                              e.target.checked
                                ? [...previous, service]
                                : previous.filter(item => item !== service)
                            )
                          }
                        />
                        {service}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {formError && (
                  <p role="alert" className="text-sm text-red-700">
                    {formError}
                  </p>
                )}
                {capture.error && (
                  <p role="alert" className="text-sm text-red-700">
                    We couldn't save your inquiry. Please check your information
                    and try again.
                  </p>
                )}
                <button
                  disabled={capture.isPending}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3.5 text-base font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {capture.isPending ? "Submitting…" : "Get My Free Website"}
                  <ArrowRight size={18} />
                </button>
                <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">
                  <ShieldCheck size={17} className="shrink-0 text-slate-400" />
                  By submitting you agree to be contacted about your request. No
                  payment is required. See our{" "}
                  <Link
                    href="/privacy-policy"
                    className="text-blue-700 underline"
                  >
                    Privacy Policy
                  </Link>
                  .
                </p>
              </form>
            )}
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
        <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
          Real projects
        </p>
        <h2 className="mt-2 text-3xl font-black tracking-tight">
          Work built for businesses like yours.
        </h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-3">
          {work.map(project => (
            <article
              key={project.name}
              className="overflow-hidden rounded-xl border border-slate-200"
            >
              <img
                className="aspect-[16/10] w-full object-cover object-top"
                src={project.image}
                alt={`${project.name} website`}
                loading="lazy"
              />
              <div className="p-4">
                <p className="font-bold">{project.name}</p>
                <p className="text-sm text-slate-500">{project.industry}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="bg-slate-50 px-5 py-12">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-3xl font-black tracking-tight">
            Your website is just the beginning.
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-3">
            {[
              {
                icon: Globe,
                title: "Website management",
                body: "See your website, health, and performance from your own portal.",
              },
              {
                icon: BarChart3,
                title: "Grow your business",
                body: "Explore lead generation, marketing campaigns, and business automation.",
              },
              {
                icon: Users,
                title: "A team behind you",
                body: "Talk directly with FlowSites about your goals and the tools your business needs.",
              },
            ].map(({ icon: Icon, title, body }) => (
              <div
                key={title}
                className="rounded-xl border border-slate-200 bg-white p-5"
              >
                <Icon className="text-blue-600" />
                <h3 className="mt-3 font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {body}
                </p>
              </div>
            ))}
          </div>
          <a
            href="#lead-form"
            className="mt-8 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 font-bold text-white"
          >
            Get My Free Website
            <ArrowRight size={18} />
          </a>
        </div>
      </section>
      <footer className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-5 py-6 text-xs text-slate-500">
        <span>© {new Date().getFullYear()} FlowSites</span>
        <Link href="/privacy-policy">Privacy policy</Link>
      </footer>
    </div>
  );
}
