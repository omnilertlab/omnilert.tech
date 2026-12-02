"use client";

import type { RefObject } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  closeLabel: string;
  children: React.ReactNode;
  className?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  returnFocusRef?: RefObject<HTMLElement | null>;
  contentRef?: RefObject<HTMLDivElement | null>;
  contentTestId?: string;
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  closeLabel,
  children,
  className,
  initialFocusRef,
  returnFocusRef,
  contentRef,
  contentTestId,
}: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="editorial-dialog-overlay surface-blur fixed inset-0 z-50 bg-background/80 backdrop-blur-sm" />
        <Dialog.Content
          ref={contentRef}
          data-testid={contentTestId}
          aria-modal="true"
          className={cn(
            "editorial-dialog-panel fixed inset-x-4 bottom-4 top-12 z-50 mx-auto flex w-full max-w-xl flex-col overflow-hidden overscroll-contain rounded-lg border border-border bg-surface shadow-overlay",
            className,
          )}
          onOpenAutoFocus={(event) => {
            if (!initialFocusRef?.current) return;
            event.preventDefault();
            initialFocusRef.current.focus();
          }}
          onCloseAutoFocus={(event) => {
            if (!returnFocusRef?.current?.isConnected) return;
            event.preventDefault();
            returnFocusRef.current.focus();
          }}
        >
          <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
            <div className="min-w-0">
              <Dialog.Title className="text-sm font-semibold text-foreground">{title}</Dialog.Title>
              <Dialog.Description className="sr-only">{description}</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={closeLabel}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground lg:h-9 lg:w-9"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
