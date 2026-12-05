"use client";

import { useEffect, useRef, useState } from "react";
import data from "@emoji-mart/data";
import Picker from "@emoji-mart/react";
import { cn } from "@/lib/utils";

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  /** Open above the button (for composers at the bottom of a window). */
  placement?: "above" | "below";
  /** Which edge of the button the panel lines up with. */
  align?: "left" | "right";
}

export function EmojiPicker({ onSelect, placement = "below", align = "left" }: EmojiPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [isOpen]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Add emoji"
        aria-expanded={isOpen}
        className="p-2 rounded hover:bg-muted"
        onClick={() => setIsOpen(!isOpen)}
      >
        😊
      </button>

      {isOpen && (
        <div
          className={cn(
            "absolute z-50",
            placement === "above" ? "bottom-full mb-2" : "top-full mt-2",
            align === "right" ? "right-0" : "left-0"
          )}
        >
          <Picker
            data={data}
            onEmojiSelect={(emoji: any) => {
              onSelect(emoji.native);
              setIsOpen(false);
            }}
            theme="auto"
            perLine={7}
            previewPosition="none"
          />
        </div>
      )}
    </div>
  );
}
