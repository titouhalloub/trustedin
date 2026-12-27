import * as React from "react"

import { cn } from "@/lib/utils"

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(
          "flex min-h-[80px] w-full rounded-md border-0 bg-card px-3 py-2 text-sm shadow-field transition-shadow placeholder:text-gray-400 hover:shadow-field-hover focus:outline-none focus:shadow-field-focus focus-visible:outline-none aria-[invalid=true]:shadow-field-error disabled:cursor-not-allowed disabled:bg-muted disabled:text-gray-400",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Textarea.displayName = "Textarea"

export { Textarea }