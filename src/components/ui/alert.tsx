import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const alertVariants = cva(
  "group/alert relative grid w-full gap-0.5 rounded-lg border px-2.5 py-2 text-left text-sm has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pr-18 has-[>svg]:grid-cols-[auto_1fr] has-[>svg]:gap-x-2 *:[svg]:row-span-2 *:[svg]:translate-y-0.5 *:[svg]:text-current *:[svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-card text-card-foreground",
        destructive:
          "bg-card text-destructive *:data-[slot=alert-description]:text-destructive/90 *:[svg]:text-current",
        // login-register UI-018..UI-020: tonal form alerts with no border.
        "destructive-soft":
          "rounded-[8px] border-0 bg-destructive-soft px-4 py-3 text-destructive *:data-[slot=alert-description]:text-destructive",
        // create-recipe-steps UI-024: Inline Notice, Info tone; callers size the icon and set the role.
        info:
          "gap-x-3 rounded-[calc(var(--radius)-2px)] border-0 bg-muted p-4 text-foreground has-[>svg]:gap-x-3 *:[svg]:text-icon *:data-[slot=alert-description]:text-foreground",
        // create-recipe-wizard-edit UI-015: Inline Notice, Warning tone; callers size the icon.
        warning:
          "gap-x-3 gap-y-2 rounded-[calc(var(--radius)-2px)] border-0 bg-warning-soft p-4 text-foreground has-[>svg]:gap-x-3 *:[svg]:text-warning-strong *:data-[slot=alert-description]:text-foreground",
        success:
          "rounded-[8px] border-0 bg-sidebar-active-item px-4 py-3 text-foreground *:data-[slot=alert-description]:text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "font-medium group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "text-sm text-balance text-muted-foreground md:text-pretty [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-4",
        className
      )}
      {...props}
    />
  )
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-action"
      className={cn("absolute top-2 right-2", className)}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription, AlertAction }
