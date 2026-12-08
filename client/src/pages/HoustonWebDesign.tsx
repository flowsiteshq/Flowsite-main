import { Link } from "wouter";
import { ArrowRight, Bot, CheckCircle2, Globe2, MapPin, Megaphone, PhoneCall } from "lucide-react";
import { useSEO } from "@/hooks/useSEO";
import { leadCaptureHref } from "@/lib/leadCapture";

const services = [
  { icon: Globe2, image: "/flowsites-service-websites.webp", title: "Website design and development", copy: "A fast, mobile-first website built around the questions Houston customers ask before they call, book, or buy." },
  { icon: Megaphone, image: "/flowsites-service-video.webp", title: "Lead generation and marketing", copy: "Focused landing pages, campaign creative, conversion tracking, and calls to action that turn local attention into inquiries." },
  { icon: Bot, image: "/flowsites-service-automation.webp", title: "AI automation", copy: "Automated lead response, appointment follow-up, customer communication, and practical workflows that help your team move faster." },
];

const faqs = [
  { question: "Is FlowSites based in Houston?", answer: "Yes. FlowSites is a Houston-based, U.S.-based digital services company serving local businesses and clients across the country." },
  { question: "What does FlowSites build?", answer: "We build business websites, landing pages, lead capture systems, custom software, AI automation, campaign creative, and AI-assisted video content." },
  { question: "How quickly can a website launch?", answer: "Qualifying projects can launch in as little as 24 hours after we receive the required business information, brand assets, and approvals. Larger projects receive a project-specific timeline." },
  { question: "Can I start with a free consultation?", answer: "Yes. The first consultation is free and gives us a chance to understand your business, customers, goals, and the right digital system for your needs." },
];

export default function HoustonWebDesign() {
  const intakeUrl = leadCaptureHref({ intent: "Houston web design consultation" });

  useSEO({
    title: "Houston Web Design & AI Automation Company",
    description: "Houston web design, AI automation, lead generation, and digital marketing from a local U.S.-based team. Request a free consultation with FlowSites.",
    keywords: "Houston web design, Houston website company, Houston AI automation, Houston lead generation, Houston digital marketing, small business web design Houston",
    canonical: "/houston-web-design",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Service",
        name: "Houston Web Design and AI Automation",
        serviceType: ["Website Design", "Web Development", "Lead Generation", "AI Business Automation", "Digital Marketing"],
        provider: { "@id": "https://www.flow-sites.com/#organization" },
        areaServed: { "@type": "City", name: "Houston" },
        url: "https://www.flow-sites.com/houston-web-design",
        description: "Website design, lead generation, digital marketing, and AI automation for Houston businesses.",
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
    ],
  });

  return (
    <div className="bg-white text-slate-950">
      <section className="relative isolate overflow-hidden bg-[#020814] pb-24 pt-36 text-white sm:pb-32 sm:pt-44 lg:min-h-[780px] lg:flex lg:items-center">
        <img src="/houston-skyline.webp" alt="" fetchPriority="high" className="absolute inset-0 -z-20 h-full w-full object-cover object-[65%_center]" />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(2,8,20,0.96),rgba(2,8,20,0.68)_48%,rgba(2,8,20,0.12)),linear-gradient(0deg,rgba(2,8,20,0.85),transparent_50%)]" />
        <div className="container grid items-center gap-14 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-blue-300/25 bg-blue-400/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] text-blue-100"><MapPin size={15} /> Houston-based digital growth team</p>
            <h1 className="mt-7 max-w-4xl text-5xl font-black leading-[0.94] tracking-[-0.055em] sm:text-6xl lg:text-7xl">Houston, let’s build something <span className="text-sky-300">extraordinary.</span></h1>
            <p className="mt-7 max-w-2xl text-lg leading-8 text-slate-200">Houston web design, lead generation, intelligent AI automation, custom software, and cinematic marketing. Built right here in Houston, Texas.</p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href="/free-website-offer" className="inline-flex h-13 items-center justify-center gap-2 rounded-xl bg-blue-500 px-6 text-sm font-bold text-white shadow-lg shadow-blue-500/25 transition hover:bg-blue-400">Get Your Free Website <ArrowRight size={17} /></Link>
              <a href="tel:+18889333010" className="inline-flex h-13 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/[0.06] px-6 text-sm font-bold text-white transition hover:bg-white hover:text-slate-950"><PhoneCall size={17} /> Call (888) 933-3010</a>
            </div>
            <p className="mt-4 text-sm text-slate-200">Qualifying one-page website: $0 design fee + $49/month hosting and maintenance.</p>
          </div>

          <div className="rounded-[2rem] border border-white/15 bg-slate-950/55 p-7 shadow-2xl shadow-blue-950/40 backdrop-blur-md sm:p-9">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-300">Built around your business</p>
            <h2 className="mt-4 text-3xl font-black tracking-tight">A complete online foundation.</h2>
            <ul className="mt-7 space-y-4">
              {["Clear offer and customer journey", "Mobile-first design and local search foundation", "Lead capture connected to your follow-up process", "Analytics, website health, and campaign visibility", "A U.S.-based team you can speak with"].map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm leading-6 text-slate-200"><CheckCircle2 size={18} className="mt-0.5 shrink-0 text-blue-300" /> {item}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="bg-[#f7faff] py-20 sm:py-28">
        <div className="container">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600">Houston website and automation services</p>
            <h2 className="mt-4 text-4xl font-black tracking-[-0.045em] sm:text-6xl">One team for the website, leads, and follow-up.</h2>
          </div>
          <div className="mt-12 grid gap-5 lg:grid-cols-3">
            {services.map(({ icon: Icon, title, copy, image }) => (
              <article key={title} className="group overflow-hidden rounded-[1.5rem] border border-slate-200 bg-white shadow-sm">
                <div className="aspect-[16/10] overflow-hidden bg-slate-950"><img src={image} alt="" loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" /></div>
                <div className="p-7">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><Icon size={22} /></span>
                <h3 className="mt-6 text-2xl font-black tracking-tight">{title}</h3>
                <p className="mt-4 text-sm leading-7 text-slate-600">{copy}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 sm:py-28">
        <div className="container grid gap-14 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600">Frequently asked questions</p>
            <h2 className="mt-4 text-4xl font-black tracking-[-0.045em]">Working with FlowSites in Houston.</h2>
          </div>
          <div className="divide-y divide-slate-200 border-y border-slate-200">
            {faqs.map((faq) => (
              <div key={faq.question} className="py-7">
                <h3 className="text-lg font-black text-slate-950">{faq.question}</h3>
                <p className="mt-3 text-sm leading-7 text-slate-600">{faq.answer}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-blue-600 py-16 text-white sm:py-20">
        <div className="container flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-100">Free consultation</p>
            <h2 className="mt-3 text-4xl font-black tracking-[-0.04em]">Tell us what your business needs next.</h2>
          </div>
          <Link href={intakeUrl} className="inline-flex h-13 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-6 text-sm font-bold text-blue-700 transition hover:bg-blue-50">Start Your Consultation <ArrowRight size={17} /></Link>
        </div>
      </section>
    </div>
  );
}
