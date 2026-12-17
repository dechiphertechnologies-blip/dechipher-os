"use client";
import * as React from "react";
import * as M from "@radix-ui/react-dropdown-menu";
import { cn } from "@/lib/utils";

export const Menu = M.Root;
export const MenuTrigger = M.Trigger;
export function MenuContent({ children, align = "end", className }: { children: React.ReactNode; align?: "start" | "end" | "center"; className?: string }) {
  return (
    <M.Portal>
      <M.Content align={align} sideOffset={6} className={cn("z-50 min-w-48 rounded-md border border-line bg-white p-1 shadow-pop", className)}>
        {children}
      </M.Content>
    </M.Portal>
  );
}
export const MenuItem = React.forwardRef<HTMLDivElement, M.DropdownMenuItemProps & { danger?: boolean }>(({ className, danger, ...p }, ref) => (
  <M.Item
    ref={ref}
    className={cn(
      "flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-[13px] outline-none data-[highlighted]:bg-navy-50 data-[highlighted]:text-navy-900 [&_svg]:size-4 [&_svg]:text-muted",
      danger ? "text-brand-red" : "text-ink-2",
      className,
    )}
    {...p}
  />
));
MenuItem.displayName = "MenuItem";
export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <M.Label className="px-2 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">{children}</M.Label>;
}
export function MenuSeparator() {
  return <M.Separator className="my-1 h-px bg-line" />;
}
