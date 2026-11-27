import { useEffect, useRef, useState } from "react";
import { empty, type Data } from "./domain";
import { workspaceSchema } from "./schema";

const storageKey = "presenca-local";

export function useWorkspace() {
  const [data, setData] = useState<Data>(empty);
  const [mode, setMode] = useState<"loading" | "local" | "remote">("loading");
  const [error, setError] = useState("");
  const pending = useRef(Promise.resolve());
  const [saved, setSaved] = useState<Data>(empty);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      let initial = empty;
      let source: "local" | "remote" = "local";
      try {
        const local = workspaceSchema.safeParse(
          JSON.parse(localStorage.getItem(storageKey) ?? "null"),
        );
        if (local.success) initial = local.data;
      } catch {
        setError("Não foi possível ler os dados locais.");
      }
      try {
        const response = await fetch("/api/workspace", {
          signal: controller.signal,
        });
        if (response.ok) {
          const remote = await response.json();
          initial = remote === null ? empty : workspaceSchema.parse(remote);
          source = "remote";
        } else if (response.status !== 401) {
          throw new Error();
        }
      } catch {
        if (!controller.signal.aborted)
          setError("Conta indisponível. Usando o armazenamento local.");
      }
      if (!controller.signal.aborted) {
        setData(initial);
        setSaved(initial);
        setMode(source);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  const dirty = data !== saved;
  async function save(next: Data) {
    setData(next);
    setError("");
    const write = pending.current.then(async () => {
      if (mode === "remote") {
        const response = await fetch("/api/workspace", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });
        if (!response.ok) throw new Error();
      } else {
        localStorage.setItem(storageKey, JSON.stringify(next));
      }
      setSaved(next);
      setError("");
    });
    pending.current = write.catch(() => {});
    try {
      await write;
    } catch {
      setError("Não foi possível salvar as alterações.");
    }
  }
  return { data, mode, error, dirty, save };
}
