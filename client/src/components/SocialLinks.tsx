import { Facebook, Instagram } from "lucide-react";

const profiles = [
  { name: "Facebook", href: "https://www.facebook.com/p/Flowsites-61593058050212/", Icon: Facebook, color: "hover:text-[#1877F2]" },
  { name: "Instagram", href: "https://www.instagram.com/flowsitesagency/", Icon: Instagram, color: "hover:text-[#E4405F]" },
  { name: "TikTok", href: "https://www.tiktok.com/@flowsitesofficial", Icon: TikTokIcon, color: "hover:text-slate-950" },
];

function TikTokIcon({ size = 19 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.6 2c.3 2.5 1.7 4 4.4 4.2v3.1a8.3 8.3 0 0 1-4.4-1.4v6.7a6.7 6.7 0 1 1-6.7-6.7c.4 0 .8 0 1.2.1v3.3a3.5 3.5 0 1 0 2.2 3.3V2z"/></svg>;
}

export default function SocialLinks({ compact = false }: { compact?: boolean }) {
  return <div role="group" aria-label="Follow FlowSites" className="flex shrink-0 items-center gap-1">
    {profiles.map(({ name, href, Icon, color }) => (
      <a key={name} href={href} target="_blank" rel="noopener noreferrer" aria-label={`FlowSites on ${name} (opens in a new tab)`} title={name} className={`inline-flex items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${compact ? "h-9 w-9" : "h-11 w-11"} ${color}`}>
        <Icon size={19} aria-hidden="true" />
      </a>
    ))}
  </div>;
}
