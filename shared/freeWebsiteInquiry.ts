import { z } from "zod";

export const offerServices = [
  "Website design",
  "Lead generation",
  "AI automation",
  "Custom software",
  "AI video production",
] as const;

export const offerIndustries = [
  "Martial arts & fitness",
  "Beauty & wellness",
  "Home services",
  "Restaurants & cafés",
  "Professional services",
  "Retail & e-commerce",
  "Other",
] as const;

export const noWebsiteYet = "No website yet";

function isWebsite(value: string) {
  if (value === noWebsiteYet) return true;
  if (/\s/.test(value)) return false;
  try {
    const url = new URL(
      /^https?:\/\//i.test(value) ? value : `https://${value}`
    );
    return (
      ["http:", "https:"].includes(url.protocol) &&
      url.hostname.includes(".") &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export const freeWebsiteInquirySchema = z.object({
  contactName: z.string().trim().min(2, "Enter your full name.").max(255),
  businessName: z.string().trim().min(2, "Enter your business name.").max(255),
  email: z.string().trim().email("Enter a valid email address.").max(320),
  phone: z
    .string()
    .trim()
    .min(7)
    .max(50)
    .refine(
      value =>
        /^[+\d\s().-]+$/.test(value) &&
        /^\d{7,15}$/.test(value.replace(/\D/g, "")),
      "Enter a valid phone number."
    ),
  industry: z.enum(offerIndustries, {
    error: "Select an industry.",
  }),
  website: z
    .string()
    .trim()
    .min(1, "Enter your website or select No website yet.")
    .max(500)
    .refine(
      isWebsite,
      "Enter a valid website address or choose No website yet."
    ),
  interests: z
    .array(z.enum(offerServices))
    .min(1, "Select at least one service.")
    .max(offerServices.length),
  campaignSource: z.string().trim().max(100).default(""),
  campaignName: z.string().trim().max(150).default(""),
  campaignMedium: z.string().trim().max(100).default(""),
  campaignContent: z.string().trim().max(150).default(""),
});
