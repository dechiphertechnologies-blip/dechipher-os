"use client";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { signIn } from "@/lib/actions/auth";
import { FormMessage } from "@/components/ui/form";
import { cn } from "@/lib/utils";

const field = "peer h-11 w-full rounded-lg border border-line-strong bg-white pl-10 pr-3 text-[14px] text-ink shadow-[inset_0_1px_1px_rgba(13,25,71,0.03)] outline-none transition placeholder:text-muted/60 focus:border-navy-600 focus:ring-4 focus:ring-navy-100";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}
      className="group relative mt-2 flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-lg bg-navy-800 text-[14px] font-semibold text-white shadow-[0_10px_24px_-12px_rgba(18,34,93,.8)] transition hover:bg-navy-700 disabled:opacity-80">
      <span className="absolute inset-y-0 left-0 w-0 bg-brand-orange transition-all duration-500 group-hover:w-1" />
      {pending ? <><Loader2 className="size-4 animate-spin" /> Signing in…</> : <>Sign in <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /></>}
    </button>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signIn, null);
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  return (
    <form action={action} className="mt-7 flex flex-col gap-4" noValidate={false}>
      <input type="hidden" name="next" value={next ?? ""} />
      <div>
        <label htmlFor="email" className="mb-1.5 block text-[12.5px] font-medium text-ink-2">Email address</label>
        <div className="relative">
          <input id="email" name="email" type="email" autoComplete="username" required autoFocus className={field} />
          <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted transition-colors peer-focus:text-navy-700" />
        </div>
      </div>
      <div>
        <label htmlFor="password" className="mb-1.5 block text-[12.5px] font-medium text-ink-2">Password</label>
        <div className="relative">
          <input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required
            className={cn(field, "pr-11")} onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))} />
          <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted transition-colors peer-focus:text-navy-700" />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-ink">
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {caps && <p className="mt-1.5 text-[11.5px] font-medium text-warning">Caps Lock is on</p>}
      </div>
      <FormMessage state={state} />
      <Submit />
    </form>
  );
}
