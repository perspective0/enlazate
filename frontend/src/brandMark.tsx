import {
  AtSign,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Music2,
  Phone,
  Send,
} from "lucide-react";

export type LinkBrand = { key: string; test: RegExp };

const linkBrands: LinkBrand[] = [
  { key: "instagram", test: /instagram\.com/i },
  { key: "facebook", test: /facebook\.com|fb\.me/i },
  { key: "tiktok", test: /tiktok\.com/i },
  { key: "youtube", test: /youtube\.com|youtu\.be/i },
  { key: "linkedin", test: /linkedin\.com/i },
  { key: "x", test: /twitter\.com|x\.com/i },
  { key: "threads", test: /threads\.net/i },
  { key: "telegram", test: /t\.me|telegram\./i },
  { key: "whatsapp", test: /wa\.me|whatsapp\.com/i },
  { key: "maps", test: /maps\.google|goo\.gl\/maps|maps\.app\.goo\.gl/i },
  { key: "mail", test: /^mailto:/i },
  { key: "phone", test: /^tel:/i },
];

export function linkBrand(url: string): LinkBrand {
  return (
    linkBrands.find((brand) => brand.test.test(url)) || {
      key: "web",
      test: /./,
    }
  );
}

export function BrandMark({ name, size = 17 }: { name: string; size?: number }) {
  const base = { width: size, height: size, viewBox: "0 0 24 24" };
  switch (name) {
    case "instagram":
      return (
        <svg
          {...base}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.2" cy="6.9" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "facebook":
      return (
        <svg {...base} fill="currentColor" aria-hidden="true">
          <path d="M15 3h-1.9A4.1 4.1 0 0 0 9 7.1V10H6.5v3H9v8h3v-8h3l.7-3H12V7.3c0-.7.4-1.1 1.1-1.1H15V3Z" />
        </svg>
      );
    case "youtube":
      return (
        <svg {...base} fill="currentColor" aria-hidden="true">
          <rect x="2" y="5" width="20" height="14" rx="4" />
          <path d="M10 9.2 15.5 12 10 14.8V9.2Z" fill="#fff" />
        </svg>
      );
    case "linkedin":
      return (
        <svg {...base} fill="currentColor" aria-hidden="true">
          <path d="M4.8 3h14.4A1.8 1.8 0 0 1 21 4.8v14.4A1.8 1.8 0 0 1 19.2 21H4.8A1.8 1.8 0 0 1 3 19.2V4.8A1.8 1.8 0 0 1 4.8 3Zm1.9 5.1a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8ZM5.5 12v6.5H8V12H5.5Zm4.3 0v6.5h2.5v-3.4c0-1 .4-1.6 1.3-1.6s1.2.6 1.2 1.6v3.4H17v-3.9c0-2.1-1.1-3-2.7-3-1.2 0-1.9.6-2.2 1.3V12h-2.3Z" />
        </svg>
      );
    case "x":
      return (
        <svg {...base} fill="currentColor" aria-hidden="true">
          <path d="M17.6 3h3.1l-6.8 7.8L22 21h-6.3l-4.9-6.3L5.2 21H2.1l7.2-8.2L2 3h6.4l4.5 5.9L17.6 3Zm-1.1 16.1h1.7L7.4 4.8H5.6l10.9 14.3Z" />
        </svg>
      );
    case "tiktok":
      return <Music2 size={size} aria-hidden="true" />;
    case "threads":
      return <AtSign size={size} aria-hidden="true" />;
    case "telegram":
      return <Send size={size} aria-hidden="true" />;
    case "whatsapp":
      return <MessageCircle size={size} aria-hidden="true" />;
    case "maps":
      return <MapPin size={size} aria-hidden="true" />;
    case "mail":
      return <Mail size={size} aria-hidden="true" />;
    case "phone":
      return <Phone size={size} aria-hidden="true" />;
    default:
      return <Globe size={size} aria-hidden="true" />;
  }
}
