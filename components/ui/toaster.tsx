"use client"

import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"
import { useToast } from "@/components/ui/use-toast"
import { useVisitorT } from "@/components/platform/visitor"

export function Toaster() {
  const { toasts } = useToast()
  // Away from the side menu, which is on the right in Arabic.
  const { t, dir } = useVisitorT()

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props}>
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
            </div>
            {action}
            <ToastClose />
          </Toast>
        )
      })}
      <ToastViewport label={t("Notifications")} className={dir === "rtl" ? "sm:left-0 sm:right-auto" : undefined} />
    </ToastProvider>
  )
}