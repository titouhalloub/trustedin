"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-9 w-full rounded-md border-0 bg-card px-3 py-2 text-sm shadow-field transition-shadow file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-gray-400 hover:shadow-field-hover focus:outline-none focus:shadow-field-focus focus-visible:outline-none aria-[invalid=true]:shadow-field-error disabled:cursor-not-allowed disabled:bg-muted disabled:text-gray-400",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }