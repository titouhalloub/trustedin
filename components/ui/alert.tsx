import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";// adjust path if utils is in project root

const alertVariants = cva(
  "rounded-md border px-4 py-3 text-sm",
  {
    variants: {
      variant: {
        default: "border-gray-200 bg-gray-100 text-foreground",
        success: "border-green-200 bg-green-50 text-green-700",
        error: "border-red-200 bg-red-50 text-red-700",
        warning: "border-amber-200 bg-amber-50 text-amber-700",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

interface AlertProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof alertVariants> {
  title?: string;
  description?: string;
}

export const Alert = React.forwardRef<HTMLDivElement, AlertProps>(
  ({ title, description, variant, className, ...props }, ref) => (
    <div ref={ref} className={cn(alertVariants({ variant, className }))} {...props}>
      {title && <div className="font-semibold">{title}</div>}
      {description && <div className="text-sm mt-1">{description}</div>}
      {props.children}
    </div>
  )
);

Alert.displayName = "Alert";
