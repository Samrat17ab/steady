"use client";

import { useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import { useState } from "react";
import { api, errorMessage } from "@/lib/api";
import type { Habit } from "@/lib/types";
import { DropMenu, Modal } from "../ui/overlay";
import { Button, Field } from "../ui/primitives";
import { useToast } from "../ui/toast";

/** ⋯ menu for a habit row: Edit, Archive (undoable), Delete (type the name to confirm). */
export function HabitRowActions({ habit, onEdit }: { habit: Habit; onEdit: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);

  const archive = async () => {
    try {
      await api(`/habits/${habit.id}/archive`, { method: "POST" });
      await qc.invalidateQueries();
      toast.show({
        message: `${habit.name} archived.`,
        action: {
          label: "Undo",
          onClick: async () => {
            await api(`/habits/${habit.id}/restore`, { method: "POST" });
            qc.invalidateQueries();
          },
        },
      });
    } catch (e) {
      toast.show({ message: errorMessage(e), tone: "error" });
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api(`/habits/${habit.id}`, { method: "DELETE" });
      setConfirm(false);
      await qc.invalidateQueries();
      toast.show({ message: `${habit.name} deleted.` });
    } catch (e) {
      toast.show({ message: errorMessage(e), tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DropMenu
        label={`Options for ${habit.name}`}
        trigger={
          <button type="button" className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text md:opacity-0 md:group-hover/row:opacity-100 md:focus:opacity-100 md:data-[state=open]:opacity-100">
            <MoreHorizontal className="size-4" aria-hidden />
          </button>
        }
        items={[
          { label: "Edit", onSelect: onEdit },
          { label: "Archive", onSelect: archive, hint: "Hides it everywhere. History is kept." },
          { label: "Delete", danger: true, onSelect: () => setConfirm(true) },
        ]}
      />
      <Modal open={confirm} onOpenChange={setConfirm} title={`Delete ${habit.name}?`} description="This removes the habit and all of its check-ins. It can't be undone. Archive instead if you might want it back.">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (typed === habit.name) void remove();
          }}
        >
          <Field label={`Type "${habit.name}" to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={typed !== habit.name} loading={busy}>
              Delete habit
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
