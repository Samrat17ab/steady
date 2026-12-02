"use client";

import * as Dialog from "@radix-ui/react-dialog";
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as Popover from "@radix-ui/react-popover";
import { X } from "lucide-react";
import { cn } from "./primitives";

/** Centered dialog on desktop, bottom sheet on mobile. Radix traps and restores focus. */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
        <Dialog.Content
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-[24px] border border-border bg-surface p-5 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-2xl focus:outline-none",
            "md:inset-auto md:left-1/2 md:top-1/2 md:w-full md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[20px] md:p-6",
            wide ? "md:max-w-2xl" : "md:max-w-lg",
          )}
        >
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-dim md:hidden" aria-hidden />
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="font-display text-lg font-bold">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-1 text-sm text-muted">{description}</Dialog.Description> : <Dialog.Description className="sr-only">{title}</Dialog.Description>}
            </div>
            <Dialog.Close className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text" aria-label="Close">
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export interface MenuItemDef {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  hint?: string;
  danger?: boolean;
  icon?: React.ReactNode;
}

export function DropMenu({
  trigger,
  items,
  label,
  align = "end",
  open,
  onOpenChange,
}: {
  trigger: React.ReactNode;
  items: MenuItemDef[];
  label: string;
  align?: "start" | "end";
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
}) {
  return (
    <Menu.Root modal={false} open={open} onOpenChange={onOpenChange}>
      <Menu.Trigger asChild aria-label={label}>
        {trigger}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align={align} sideOffset={6} className="z-[55] min-w-48 rounded-2xl border border-border-strong bg-surface-2 p-1.5 shadow-xl">
          {items.map((it) => (
            <Menu.Item
              key={it.label}
              disabled={it.disabled}
              onSelect={it.onSelect}
              className={cn(
                "flex cursor-pointer select-none flex-col rounded-xl px-3 py-2.5 text-sm outline-none data-[disabled]:cursor-not-allowed data-[highlighted]:bg-accent-soft data-[disabled]:opacity-50",
                it.danger ? "text-danger" : "text-text",
              )}
            >
              <span className="flex items-center gap-2">
                {it.icon}
                {it.label}
              </span>
              {it.hint && <span className="mt-0.5 text-xs text-muted">{it.hint}</span>}
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function Pop({ open, onOpenChange, trigger, children, label }: { open?: boolean; onOpenChange?: (o: boolean) => void; trigger: React.ReactNode; children: React.ReactNode; label: string }) {
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content aria-label={label} sideOffset={8} className="z-[55] rounded-2xl border border-border-strong bg-surface-2 p-3 shadow-xl focus:outline-none">
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
