import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/utils/cn";

export function Badge({
  children,
  variant = "default",
  className,
}: {
  children: ReactNode;
  variant?:
    | "default"
    | "monster"
    | "npc"
    | "character"
    | "accent"
    | "warning"
    | "success";
  className?: string;
}) {
  const styles: Record<NonNullable<typeof variant>, string> = {
    default:
      "border-[#D8D1C4] bg-[#EAE5DB] text-[#4C473F] dark:border-[#282D3A] dark:bg-[#1D212B] dark:text-[#C5CBD8]",
    monster:
      "border-[#A62C2C]/35 bg-[#A62C2C]/10 text-[#8E2323] dark:border-[#C23B3B]/45 dark:bg-[#C23B3B]/15 dark:text-[#F29B9B]",
    npc:
      "border-[#B57B20]/35 bg-[#D49535]/12 text-[#85550E] dark:border-[#D49535]/40 dark:bg-[#D49535]/15 dark:text-[#ECC27A]",
    character:
      "border-[#3B77C7]/35 bg-[#4A8FE7]/12 text-[#26579B] dark:border-[#4A8FE7]/40 dark:bg-[#4A8FE7]/15 dark:text-[#9BC4F6]",
    accent:
      "border-[#3B77C7]/35 bg-[#4A8FE7]/12 text-[#26579B] dark:border-[#4A8FE7]/40 dark:bg-[#4A8FE7]/15 dark:text-[#9BC4F6]",
    warning:
      "border-[#B57B20]/40 bg-[#D49535]/15 text-[#85550E] dark:border-[#D49535]/45 dark:bg-[#D49535]/18 dark:text-[#F4CB88]",
    success:
      "border-[#24875E]/35 bg-[#2FA877]/12 text-[#1A6B4A] dark:border-[#2FA877]/40 dark:bg-[#2FA877]/15 dark:text-[#7FE0B7]",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[10px] font-semibold leading-none tracking-wide",
        styles[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function CollapsibleSection({
  title,
  subtitle,
  defaultOpen = true,
  rightSlot,
  children,
}: {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  rightSlot?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)]">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex flex-1 items-center gap-1.5 text-left text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--sgi-text)] transition-colors hover:text-[var(--sgi-crimson-ink)]"
        >
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--sgi-muted)]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--sgi-muted)]" />
          )}
          <span>{title}</span>
          {subtitle && (
            <span className="text-[11px] font-medium normal-case tracking-normal text-[var(--sgi-muted)]">
              {subtitle}
            </span>
          )}
        </button>
        {rightSlot}
      </div>
      {open && (
        <div className="border-t border-[var(--sgi-border)] px-3 py-2.5">
          {children}
        </div>
      )}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  danger = true,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onCancel();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090B0E]/75 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-sm rounded-xl border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] p-4">
        <h3
          id={titleId}
          className="text-sm font-bold tracking-tight text-[var(--sgi-text)]"
        >
          {title}
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--sgi-muted)]">
          {message}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-3 py-1.5 text-xs font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={cn(
              "sgi-btn-press rounded-md px-3 py-1.5 text-xs font-semibold text-white transition-colors",
              danger
                ? "bg-[var(--sgi-crimson)] hover:bg-[var(--sgi-crimson-hover)]"
                : "bg-[#B87C22] hover:bg-[#9F6A1A]",
            )}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-2" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-2.5 rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] px-3 py-2.5"
        >
          <div className="h-9 w-9 shrink-0 rounded-md sgi-skeleton" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3.5 w-2/3 rounded sgi-skeleton" />
            <div className="h-2.5 w-1/2 rounded sgi-skeleton" />
          </div>
          <div className="flex gap-1.5">
            <div className="h-6 w-10 rounded sgi-skeleton" />
            <div className="h-6 w-10 rounded sgi-skeleton" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Editable comma-separated list field that preserves in-progress spaces and
 * trailing commas while typing without losing external resets.
 */
export function CommaListInput({
  value,
  onChange,
  placeholder,
  className,
  ariaLabel,
  id,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  id?: string;
}) {
  const serialized = value.join(", ");
  const [draft, setDraft] = useState(serialized);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(serialized);
    }
  }, [serialized, focused]);

  return (
    <input
      id={id}
      type="text"
      aria-label={ariaLabel}
      value={draft}
      placeholder={placeholder}
      className={className}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const nextRaw = e.target.value;
        setDraft(nextRaw);
        onChange(
          nextRaw
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        );
      }}
      onBlur={() => {
        setFocused(false);
        const cleaned = draft
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
        setDraft(cleaned.join(", "));
      }}
    />
  );
}
