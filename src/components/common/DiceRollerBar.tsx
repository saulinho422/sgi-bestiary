import { useEffect, useState } from "react";
import { Dices, Eye, EyeOff, History, Trash2, X } from "lucide-react";
import type { RollLogEntry } from "@/integrations/dice/diceService";
import { performRoll } from "@/integrations/dice/diceService";
import { useBestiaryStore } from "@/stores/useBestiaryStore";
import { cn } from "@/utils/cn";

const QUICK_DICE = ["d20", "d12", "d10", "d8", "d6", "d4"] as const;

export function DiceRollerBar({
  rollMode,
  onChangeMode,
  rollVisibility,
  onChangeVisibility,
}: {
  rollMode: "normal" | "advantage" | "disadvantage";
  onChangeMode: (m: "normal" | "advantage" | "disadvantage") => void;
  rollVisibility: "public" | "gm-only";
  onChangeVisibility: (v: "public" | "gm-only") => void;
}) {
  const rollLog = useBestiaryStore((s) => s.rollLog);
  const role = useBestiaryStore((s) => s.role);
  const [customExpr, setCustomExpr] = useState("1d20+5");
  const [rollError, setRollError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [dismissedId, setDismissedId] = useState<string | null>(null);

  const latest: RollLogEntry | undefined = rollLog[0];

  useEffect(() => {
    setDismissedId(null);
  }, [latest?.id]);

  const showBanner = latest && latest.id !== dismissedId;

  const executeRoll = async (expression: string, label: string) => {
    try {
      setRollError(null);
      await performRoll({
        actorName: role === "GM" ? "Mestre" : "Jogador",
        label,
        expression,
        mode: rollMode,
        visibility: rollVisibility,
      });
    } catch {
      setRollError("Fórmula inválida (ex.: 1d20+5, 2d6).");
    }
  };

  const handleQuickRoll = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeRoll(customExpr, "Rolagem rápida");
  };

  return (
    <div className="border-t border-[var(--sgi-border)] bg-[var(--sgi-surface)] px-2.5 py-1.5 text-xs">
      {showBanner && (
        <div
          className={cn(
            "mb-1.5 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5",
            latest.result.isCritical
              ? "border-[#24875E]/50 bg-[#2FA877]/12 text-[var(--sgi-text)]"
              : latest.result.isFumble
                ? "border-[var(--sgi-crimson)]/55 bg-[var(--sgi-crimson)]/12 text-[var(--sgi-text)]"
                : "border-[var(--sgi-amber)]/45 bg-[var(--sgi-surface-elevated)] text-[var(--sgi-text)]",
          )}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 truncate">
              <Dices
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  latest.result.isCritical
                    ? "text-[var(--sgi-emerald)]"
                    : latest.result.isFumble
                      ? "text-[var(--sgi-crimson-ink)]"
                      : "text-[var(--sgi-amber)]",
                )}
              />
              <span className="truncate font-semibold">{latest.actorName}</span>
              <span className="truncate text-[11px] text-[var(--sgi-muted)]">
                • {latest.label}
              </span>
              {latest.visibility === "gm-only" && (
                <span className="rounded border border-[var(--sgi-amber)]/35 bg-[var(--sgi-amber)]/12 px-1 py-0.2 text-[10px] font-semibold text-[var(--sgi-amber)]">
                  Privado
                </span>
              )}
            </div>
            <div className="sgi-num truncate text-[11px] text-[var(--sgi-muted)]">
              {latest.result.expression} ({latest.result.breakdown})
              {latest.result.mode !== "normal" &&
                ` [${latest.result.mode === "advantage" ? "Vantagem" : "Desvantagem"}]`}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={cn(
                "sgi-num rounded-md border px-2 py-0.5 text-sm font-bold",
                latest.result.isCritical
                  ? "border-[#24875E]/50 bg-[#2FA877]/20 text-[var(--sgi-emerald)]"
                  : latest.result.isFumble
                    ? "border-[var(--sgi-crimson)]/55 bg-[var(--sgi-crimson)]/20 text-[var(--sgi-crimson-ink)]"
                    : "border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] text-[var(--sgi-text)]",
              )}
            >
              {latest.result.total}
            </span>
            <button
              type="button"
              onClick={() => setDismissedId(latest.id)}
              title="Ocultar aviso"
              className="rounded p-0.5 text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)] hover:text-[var(--sgi-text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {rollError && (
        <div
          role="alert"
          className="mb-1 flex items-center justify-between rounded border border-[var(--sgi-crimson)]/45 bg-[var(--sgi-crimson)]/10 px-2 py-0.5 text-[11px] font-medium text-[var(--sgi-crimson-ink)]"
        >
          <span>{rollError}</span>
          <button
            type="button"
            onClick={() => setRollError(null)}
            className="rounded p-0.5 opacity-75 hover:opacity-100"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <form onSubmit={handleQuickRoll} className="flex items-center gap-1">
          <input
            type="text"
            value={customExpr}
            onChange={(e) => {
              setCustomExpr(e.target.value);
              if (rollError) setRollError(null);
            }}
            aria-label="Expressão de dados"
            placeholder="1d20+5"
            className="sgi-num w-[76px] rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-2 py-1 text-[11px] font-medium text-[var(--sgi-text)] placeholder:text-[var(--sgi-muted)] focus:border-[var(--sgi-crimson)] focus:outline-none"
          />
          <button
            type="submit"
            title="Rolar dados"
            className="sgi-btn-press inline-flex items-center gap-1 rounded-md bg-[var(--sgi-crimson)] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[var(--sgi-crimson-hover)]"
          >
            <Dices className="h-3 w-3" />
            Rolar
          </button>
        </form>

        <div className="flex items-center gap-0.5">
          {QUICK_DICE.map((die) => (
            <button
              key={die}
              type="button"
              onClick={() => executeRoll(`1${die}`, `1${die}`)}
              title={`Rolar 1${die}`}
              className="sgi-btn-press sgi-num rounded border border-[var(--sgi-border)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--sgi-muted)] hover:border-[var(--sgi-border-strong)] hover:text-[var(--sgi-text)]"
            >
              {die}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          {(["normal", "advantage", "disadvantage"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onChangeMode(m)}
              title={
                m === "normal"
                  ? "Rolagem normal"
                  : m === "advantage"
                    ? "Vantagem (2d20, maior)"
                    : "Desvantagem (2d20, menor)"
              }
              className={cn(
                "sgi-btn-press rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide",
                rollMode === m
                  ? m === "advantage"
                    ? "bg-[var(--sgi-emerald)] text-white"
                    : m === "disadvantage"
                      ? "bg-[var(--sgi-crimson)] text-white"
                      : "bg-[var(--sgi-border-strong)] text-[var(--sgi-text)]"
                  : "text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)] hover:text-[var(--sgi-text)]",
              )}
            >
              {m === "normal" ? "N" : m === "advantage" ? "VAN" : "DESV"}
            </button>
          ))}

          {role === "GM" && (
            <button
              type="button"
              onClick={() =>
                onChangeVisibility(rollVisibility === "public" ? "gm-only" : "public")
              }
              title={
                rollVisibility === "public"
                  ? "Rolagem pública para a sala"
                  : "Rolagem secreta (somente mestre)"
              }
              className={cn(
                "sgi-btn-press rounded p-1",
                rollVisibility === "gm-only"
                  ? "bg-[var(--sgi-amber)]/18 text-[var(--sgi-amber)]"
                  : "text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)] hover:text-[var(--sgi-text)]",
              )}
            >
              {rollVisibility === "gm-only" ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowHistory((h) => !h)}
            title="Histórico de rolagens"
            className="sgi-btn-press sgi-num inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)] hover:text-[var(--sgi-text)]"
          >
            <History className="h-3.5 w-3.5" />
            <span>{rollLog.length}</span>
          </button>
        </div>
      </div>

      {showHistory && rollLog.length > 0 && (
        <div className="mt-1.5 max-h-32 space-y-1 overflow-y-auto rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-inset)] p-1.5">
          <div className="flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--sgi-muted)]">
            <span>Histórico recente</span>
            <button
              type="button"
              onClick={() => useBestiaryStore.setState({ rollLog: [] })}
              className="inline-flex items-center gap-1 hover:text-[var(--sgi-crimson-ink)]"
            >
              <Trash2 className="h-3 w-3" /> Limpar
            </button>
          </div>
          {rollLog.slice(0, 12).map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between rounded px-1.5 py-0.5 text-[11px] odd:bg-[var(--sgi-surface)]"
            >
              <span className="truncate text-[var(--sgi-text)]">
                <strong>{entry.actorName}</strong>{" "}
                <span className="text-[var(--sgi-muted)]">({entry.label}):</span>{" "}
                <span className="sgi-num text-[var(--sgi-muted)]">
                  {entry.result.breakdown}
                </span>
              </span>
              <span className="sgi-num ml-2 font-bold text-[var(--sgi-amber)]">
                {entry.result.total}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
