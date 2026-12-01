"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[#E7E4DC] bg-white shadow-[0_1px_3px_rgba(20,20,19,0.03),0_8px_20px_-14px_rgba(20,20,19,0.06)] transition-shadow duration-200",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex items-center justify-between border-b border-[#F1EFE9] px-5 py-4",
        className
      )}
    >
      {children}
    </div>
  );
}

export function CardTitle({
  className,
  children,
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={cn("text-sm font-semibold tracking-tight text-[#141413]", className)}>
      {children}
    </h3>
  );
}

export function CardContent({
  className,
  children,
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-5", className)}>{children}</div>;
}

type ButtonVariant = "primary" | "gold" | "outline" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", type = "button", ...props }, ref) => {
    const variants: Record<ButtonVariant, string> = {
      primary:
        "bg-[#141413] text-white hover:bg-[#2A2927] border border-transparent shadow-xs hover:shadow-sm",
      gold:
        "bg-gradient-to-b from-[#C49E52] to-[#B08A3E] text-white hover:from-[#B89246] hover:to-[#9B7732] border border-[#A58139]/40 shadow-xs hover:shadow-sm",
      outline:
        "bg-white text-[#141413] border border-[#E7E4DC] hover:bg-[#FAF9F6] hover:border-[#D5CFC2]",
      ghost:
        "bg-transparent text-[#5C5852] hover:bg-[#F4F1EA] hover:text-[#141413]",
      danger:
        "bg-red-600 text-white hover:bg-red-700 border border-transparent shadow-xs",
    };
    const sizes: Record<ButtonSize, string> = {
      sm: "h-8 px-3 text-xs",
      md: "h-9 px-4 text-sm",
      lg: "h-11 px-5 text-sm",
    };

    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89246]/60 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "h-9 w-full rounded-xl border border-[#E7E4DC] bg-white px-3 text-sm text-[#141413] placeholder:text-[#8A847B] transition-all duration-150 focus:border-[#B89246] focus:outline-none focus:ring-2 focus:ring-[#B89246]/20 disabled:bg-[#F4F1EA]",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "h-9 w-full rounded-xl border border-[#E7E4DC] bg-white px-3 text-sm text-[#141413] transition-all duration-150 focus:border-[#B89246] focus:outline-none focus:ring-2 focus:ring-[#B89246]/20 disabled:bg-[#F4F1EA]",
      className
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "w-full rounded-xl border border-[#E7E4DC] bg-white p-3 text-sm text-[#141413] placeholder:text-[#8A847B] transition-all duration-150 focus:border-[#B89246] focus:outline-none focus:ring-2 focus:ring-[#B89246]/20",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: "neutral" | "gold" | "success" | "warning" | "danger";
  className?: string;
}) {
  const tones = {
    neutral: "bg-[#F4F1EA] text-[#5C5852] border-[#E7E4DC]",
    gold: "bg-[#FBF6EB] text-[#8F6D2B] border-[#EAD9B5]",
    success: "bg-emerald-50 text-emerald-700 border-emerald-200",
    warning: "bg-amber-50 text-amber-700 border-amber-200",
    danger: "bg-red-50 text-red-700 border-red-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-tight transition-colors",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton-shimmer rounded-xl", className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="animate-fade-in-up flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E7E4DC] bg-[#FAF9F6] px-6 py-12 text-center">
      {icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#FBF6EB] text-[#B89246] ring-1 ring-[#EAD9B5]">
          {icon}
        </div>
      )}
      <h4 className="text-sm font-semibold text-[#141413]">{title}</h4>
      <p className="mt-1 max-w-md text-xs text-[#6E6A63]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          "animate-scale-in max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-[#E7E4DC] bg-white shadow-2xl",
          maxWidth
        )}
      >
        <div className="flex items-start justify-between border-b border-[#F1EFE9] px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-[#141413]">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-[#6E6A63]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-[#6E6A63] transition-colors hover:bg-[#F4F1EA] hover:text-[#141413] cursor-pointer"
          >
            ✕
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
