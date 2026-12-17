import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-navy-800 text-white hover:bg-navy-700 shadow-sm",
        accent: "bg-brand-orange text-white hover:bg-brand-orange-600 shadow-sm",
        outline: "border border-line-strong bg-white text-ink-2 hover:bg-surface hover:text-ink",
        ghost: "text-ink-2 hover:bg-navy-50 hover:text-navy-800",
        danger: "bg-brand-red text-white hover:bg-red-700",
        link: "text-navy-700 underline-offset-4 hover:underline px-0 h-auto",
      },
      size: { sm: "h-7 px-2.5 text-[12.5px]", md: "h-8.5 px-3 text-[13px]", lg: "h-10 px-4 text-sm", icon: "size-8" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, ...props }, ref) => {
  const Comp = asChild ? Slot : "button";
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
});
Button.displayName = "Button";
