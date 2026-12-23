import { cva, type VariantProps } from "class-variance-authority";
import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-[color,background-color,border-color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-hope text-white shadow-sm shadow-hope/20 hover:bg-hope-700 active:bg-hope-700",
        /** Laranja: reservado às chamadas para doar (destaque máximo, contraste AA com texto branco). */
        accent: "bg-warmth-600 text-white shadow-sm shadow-warmth/25 hover:bg-warmth-700 active:bg-warmth-700",
        institutional: "bg-trust text-white hover:bg-trust-700",
        outline: "border border-line bg-white text-trust hover:border-trust/40 hover:bg-trust-50",
        ghost: "text-trust hover:bg-trust-50",
        danger: "bg-danger text-white hover:bg-danger/90",
        link: "rounded-none px-0 text-hope underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-10 px-4 text-sm sm:h-9",
        md: "h-11 px-5 text-[0.95rem]",
        lg: "h-13 px-4 text-base min-[400px]:px-7",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

type ButtonLinkProps = ComponentProps<typeof Link> & VariantProps<typeof buttonVariants>;

export function ButtonLink({ className, variant, size, ...props }: ButtonLinkProps) {
  return <Link className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
