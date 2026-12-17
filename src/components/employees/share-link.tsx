"use client";
import { useState } from "react";
import { Check, Copy, Mail, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shows a one-time onboarding link with copy / WhatsApp / email share. */
export function ShareLink({ link, name, email, emailed }: { link: string; name?: string; email?: string; emailed?: boolean }) {
  const [copied, setCopied] = useState(false);
  const first = name?.split(" ")[0] ?? "";
  const msg = `Hello ${first}, welcome to Dechipher! Please set up your DECHIPHER OS staff account using this private link (valid for 7 days):\n\n${link}`;
  return (
    <div className="rounded-lg border border-green-200 bg-success-50 p-4">
      <div className="text-[13px] font-semibold text-success">Setup link ready{name ? ` for ${name}` : ""}</div>
      {emailed && email && <p className="mt-1 text-[12.5px] font-medium text-success">Emailed to {email} from dechiphertechnologies@gmail.com.</p>}
      <p className="mt-1 text-[12px] text-ink-2">{emailed ? "You can also share it" : "Share it"} privately with this person only. It works once and expires in 7 days. For security, this exact link won&apos;t be shown again, but you can generate a new one from Invitations.</p>
      <div className="mt-3 flex items-center gap-2 rounded-md border border-line bg-white p-1.5 pl-3">
        <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink-2">{link}</code>
        <Button type="button" size="sm" variant={copied ? "outline" : "primary"} onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
          {copied ? <><Check /> Copied</> : <><Copy /> Copy</>}
        </Button>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button asChild size="sm" variant="outline"><a href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer"><MessageCircle /> Share on WhatsApp</a></Button>
        <Button asChild size="sm" variant="outline"><a href={`mailto:${email ?? ""}?subject=${encodeURIComponent("Set up your DECHIPHER OS account")}&body=${encodeURIComponent(msg)}`}><Mail /> Send by email</a></Button>
      </div>
    </div>
  );
}
