"use client";

import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useRef, useState } from "react";
import { X } from "lucide-react";

interface ToastItem {
  id: number;
  message: string;
  tone?: "default" | "error";
  action?: { label: string; onClick: () => void };
}

const ToastContext = createContext<{ show: (t: Omit<ToastItem, "id">) => void }>({ show: () => {} });

/** Bottom-center toasts with an optional action (Undo). Announced politely to screen readers. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const show = useCallback(
    (t: Omit<ToastItem, "id">) => {
      const id = nextId.current++;
      setItems((xs) => [...xs.slice(-2), { ...t, id }]);
      setTimeout(() => dismiss(id), 5000);
    },
    [dismiss],
  );
  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6">
        <AnimatePresence initial={false}>
          {items.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.15 }}
              className={`pointer-events-auto flex min-h-11 max-w-md items-center gap-3 rounded-full border border-border-strong bg-surface-2 py-1.5 pl-4 pr-1.5 text-sm shadow-lg ${t.tone === "error" ? "text-danger" : "text-text"}`}
            >
              <span>{t.message}</span>
              {t.action && (
                <button
                  type="button"
                  className="rounded-full px-3 py-1.5 font-display text-sm font-semibold text-accent hover:bg-accent-soft"
                  onClick={() => {
                    t.action!.onClick();
                    dismiss(t.id);
                  }}
                >
                  {t.action.label}
                </button>
              )}
              <button type="button" aria-label="Dismiss" className="grid size-8 place-items-center rounded-full text-muted hover:text-text" onClick={() => dismiss(t.id)}>
                <X className="size-4" aria-hidden />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
