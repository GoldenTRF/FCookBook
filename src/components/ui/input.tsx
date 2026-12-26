import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const inputVariants = cva(
  "h-11 w-full min-w-0 rounded-lg border border-input bg-transparent hover:border-muted-foreground px-2.5 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20  dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:ring-destructive/40",
  {
    variants: {
      variant: {
        default: "",
        // login-register UI-011, UI-012: auth form field; a disabled field keeps its card fill at 50 % opacity.
        auth: "h-11 rounded-(--radius-control) bg-card pl-3 pr-3 sm:h-10 disabled:bg-card dark:bg-card dark:disabled:bg-card",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Input({ className, type, variant, ...props }: React.ComponentProps<"input"> & VariantProps<typeof inputVariants>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(inputVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Input }
