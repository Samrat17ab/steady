"use client";

import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Task } from "@/lib/types";
import { useToast } from "../ui/toast";

type WithTasks = { tasks: Task[] };

/** Apply an edit to every cached query that holds a tasks array (Today and Tasks weeks). */
function editTaskCaches(qc: QueryClient, edit: (tasks: Task[]) => Task[]) {
  const snapshots: [readonly unknown[], unknown][] = [];
  for (const key of [["today"], ["tasks"]]) {
    for (const [k, data] of qc.getQueriesData<WithTasks>({ queryKey: key })) {
      if (!data?.tasks) continue;
      snapshots.push([k, data]);
      qc.setQueryData<WithTasks>(k, { ...data, tasks: edit(data.tasks) });
    }
  }
  return () => snapshots.forEach(([k, d]) => qc.setQueryData(k, d));
}

const sortTasks = (t: Task[]) => [...t].sort((a, b) => (a.date === b.date ? a.sortOrder - b.sortOrder : a.date < b.date ? -1 : 1));

/** Optimistic task mutations with rollback and an error toast. */
export function useTaskActions() {
  const qc = useQueryClient();
  const toast = useToast();
  const settle = () => {
    qc.invalidateQueries({ queryKey: ["today"] });
    qc.invalidateQueries({ queryKey: ["tasks"] });
  };
  const fail = (e: unknown) => toast.show({ message: e instanceof Error ? e.message : "Couldn't save that.", tone: "error" });

  const patch = useMutation({
    mutationFn: ({ id, ...body }: { id: string; title?: string; done?: boolean; date?: string; sortOrder?: number }) => api(`/tasks/${id}`, { method: "PATCH", body }),
    onMutate: ({ id, ...body }) => ({ rollback: editTaskCaches(qc, (ts) => sortTasks(ts.map((t) => (t.id === id ? { ...t, ...body } : t)))) }),
    onError: (e, _v, ctx) => {
      ctx?.rollback();
      fail(e);
    },
    onSettled: settle,
  });

  const create = useMutation({
    mutationFn: (v: { date: string; title: string }) => api<{ task: Task }>("/tasks", { method: "POST", body: v }),
    onMutate: (v) => {
      const temp: Task = { id: `temp-${Math.random()}`, date: v.date, title: v.title, done: false, completedAt: null, sortOrder: 999 };
      return { rollback: editTaskCaches(qc, (ts) => [...ts, temp]) };
    },
    onError: (e, _v, ctx) => {
      ctx?.rollback();
      fail(e);
    },
    onSettled: settle,
  });

  const remove = useMutation({
    mutationFn: (task: Task) => api(`/tasks/${task.id}`, { method: "DELETE" }),
    onMutate: (task) => ({ rollback: editTaskCaches(qc, (ts) => ts.filter((t) => t.id !== task.id)) }),
    onError: (e, _v, ctx) => {
      ctx?.rollback();
      fail(e);
    },
    onSuccess: (_d, task) =>
      toast.show({
        message: "Task deleted.",
        action: { label: "Undo", onClick: () => create.mutate({ date: task.date, title: task.title }) },
      }),
    onSettled: settle,
  });

  const reorder = useMutation({
    mutationFn: (v: { date: string; ids: string[] }) => api("/tasks/reorder", { method: "POST", body: v }),
    onMutate: ({ date, ids }) => ({
      rollback: editTaskCaches(qc, (ts) => sortTasks(ts.map((t) => (ids.includes(t.id) ? { ...t, date, sortOrder: ids.indexOf(t.id) } : t)))),
    }),
    onError: (e, _v, ctx) => {
      ctx?.rollback();
      fail(e);
    },
    onSettled: settle,
  });

  const copyPrevious = useMutation({
    mutationFn: (date: string) => api("/tasks/copy-previous", { method: "POST", body: { date } }),
    onError: fail,
    onSettled: settle,
  });

  const toggle = (task: Task) => {
    patch.mutate({ id: task.id, done: !task.done });
    if (!task.done) toast.show({ message: "Task completed.", action: { label: "Undo", onClick: () => patch.mutate({ id: task.id, done: false }) } });
  };

  return { patch, create, remove, reorder, copyPrevious, toggle };
}
