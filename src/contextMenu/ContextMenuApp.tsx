import { useEffect, useRef, useState } from "react";
import OBR, { type Image } from "@owlbear-rodeo/sdk";
import { FileText, Heart, Shield, Sparkles } from "lucide-react";
import type { TempHpRuleMode } from "@/domain/entities/settings";
import type { CreatureSheet } from "@/domain/entities/sheet";
import type {
  PublicTokenProjection,
  TokenInstance,
} from "@/domain/entities/tokenInstance";
import {
  DND5E_CONDITIONS,
  createConditionFromCatalog,
} from "@/domain/rules/conditionsCatalog";
import {
  addConditionToInstance,
  mutateInstanceStats,
  readPublicProjectionFromItem,
  removeConditionFromInstance,
  type InstanceHpMutation,
} from "@/services/instanceService";
import {
  ensureSceneScopeId,
  openSheetModal,
  syncInstancesToObrItems,
} from "@/integrations/owlbear/obrBridge";
import {
  storageProvider,
  subscribeDbSync,
} from "@/integrations/storage/dexieRepository";
import { BROADCAST_CHANNELS } from "@/utils/pluginId";
import { applyDomTheme } from "@/utils/themeSync";
import { cn } from "@/utils/cn";

const QUICK_CONDITIONS = [
  { id: "poisoned", label: "Veneno" },
  { id: "prone", label: "Caído" },
  { id: "grappled", label: "Agarr." },
  { id: "incapacitated", label: "Incap." },
];

export function ContextMenuApp() {
  const [role, setRole] = useState<"GM" | "PLAYER">("GM");
  const [sceneId, setSceneId] = useState("default");
  const [item, setItem] = useState<Image | null>(null);
  const [instance, setInstance] = useState<TokenInstance | null>(null);
  const [sheet, setSheet] = useState<CreatureSheet | null>(null);
  const [projection, setProjection] = useState<PublicTokenProjection | null>(null);
  const [tempHpRule, setTempHpRule] = useState<TempHpRuleMode>("dnd5e-max");
  const [hpInput, setHpInput] = useState("");
  const [loading, setLoading] = useState(true);

  const selectedIdRef = useRef<string | null>(null);
  const roleRef = useRef<"GM" | "PLAYER">("GM");
  const sceneIdRef = useRef<string>("default");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialTheme = params.get("theme");
    applyDomTheme(initialTheme !== "LIGHT", "sm");
  }, []);

  useEffect(() => {
    let mounted = true;
    const cleanups: Array<() => void> = [];

    const loadContext = async () => {
      if (!OBR.isAvailable) {
        if (mounted) setLoading(false);
        return;
      }

      const [playerRole, selection, scId, theme, cfg] = await Promise.all([
        OBR.player.getRole(),
        OBR.player.getSelection(),
        ensureSceneScopeId(),
        OBR.theme.getTheme(),
        storageProvider.settings.getSettings(),
      ]);
      applyDomTheme(theme.mode === "DARK", "sm");

      if (!mounted) return;
      roleRef.current = playerRole;
      sceneIdRef.current = scId;
      setRole(playerRole);
      setSceneId(scId);
      setTempHpRule(cfg.ui.tempHpRule);

      const firstId = selection?.[0] ?? null;
      selectedIdRef.current = firstId;
      if (!firstId) {
        setItem(null);
        setProjection(null);
        setInstance(null);
        setLoading(false);
        return;
      }

      const items = await OBR.scene.items.getItems<Image>([firstId]);
      const target = items[0] ?? null;
      if (!mounted || !target) {
        setItem(null);
        setProjection(null);
        setInstance(null);
        setLoading(false);
        return;
      }

      setItem(target);
      const proj = readPublicProjectionFromItem(target);
      setProjection(proj);

      if (playerRole === "GM") {
        const inst = await storageProvider.instances.getInstance(target.id, scId);
        if (!mounted) return;
        setInstance(inst ?? null);
        if (inst) {
          const sh = await storageProvider.library.getSheet(inst.templateId);
          if (mounted) setSheet(sh ?? null);
        }
      }
      if (mounted) setLoading(false);
    };

    const boot = () => {
      void loadContext();
      cleanups.push(
        OBR.scene.items.onChange((items) => {
          const trackedId = selectedIdRef.current;
          if (!trackedId) {
            void loadContext();
            return;
          }
          const matched = items.find((i) => i.id === trackedId);
          if (!matched) {
            void loadContext();
            return;
          }
          const img = matched as Image;
          setItem(img);
          setProjection(readPublicProjectionFromItem(img));
          if (roleRef.current === "GM") {
            void storageProvider.instances
              .getInstance(trackedId, sceneIdRef.current)
              .then((inst) => {
                if (!mounted) return;
                setInstance(inst ?? null);
              });
          }
        }),
      );
      cleanups.push(
        subscribeDbSync((topic) => {
          if (topic === "instances" || topic === "sheets" || topic === "settings") {
            void loadContext();
          }
        }),
      );
    };

    if (OBR.isAvailable) {
      if (OBR.isReady) boot();
      else OBR.onReady(boot);
    } else {
      setLoading(false);
    }

    return () => {
      mounted = false;
      cleanups.forEach((fn) => fn());
    };
  }, []);

  const applyHp = async (mutation: InstanceHpMutation) => {
    if (!item) return;
    if (role === "PLAYER") {
      if (!projection?.visibility.playerCanEdit || !OBR.isAvailable) return;
      await OBR.broadcast.sendMessage(
        BROADCAST_CHANNELS.PLAYER_EDIT,
        { type: "hp-mutation", itemId: item.id, mutation },
        { destination: "REMOTE" },
      );
      return;
    }

    if (!instance) return;
    const updated = mutateInstanceStats(instance, mutation, sheet);
    setInstance(updated);
    await storageProvider.instances.saveInstance(updated);
    const map = new Map<string, CreatureSheet>();
    if (sheet) map.set(sheet.id, sheet);
    await syncInstancesToObrItems([updated], map);
  };

  const toggleCondition = async (conditionId: string) => {
    if (!item || !conditionId) return;
    const activeConds =
      role === "GM" ? instance?.conditions ?? [] : projection?.conditions ?? [];
    const existing = activeConds.find((c) => c.conditionId === conditionId);

    if (role === "PLAYER") {
      if (!projection?.visibility.playerCanEdit || !OBR.isAvailable) return;
      await OBR.broadcast.sendMessage(
        BROADCAST_CHANNELS.PLAYER_EDIT,
        existing
          ? { type: "remove-condition", itemId: item.id, conditionId }
          : { type: "add-condition", itemId: item.id, conditionId },
        { destination: "REMOTE" },
      );
      return;
    }

    if (!instance) return;
    const updated = existing
      ? removeConditionFromInstance(instance, existing.id)
      : addConditionToInstance(
          instance,
          createConditionFromCatalog(conditionId, {
            ruleset: sheet?.ruleset ?? "dnd5e-2014",
          }),
        );
    setInstance(updated);
    await storageProvider.instances.saveInstance(updated);
    const map = new Map<string, CreatureSheet>();
    if (sheet) map.set(sheet.id, sheet);
    await syncInstancesToObrItems([updated], map);
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--sgi-bg)] p-2 text-xs text-[var(--sgi-muted)]">
        Carregando...
      </div>
    );
  }

  if (!item || (!instance && !projection)) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--sgi-bg)] p-2 text-center text-xs text-[var(--sgi-muted)]">
        Token sem vínculo SGI ({sceneId.slice(0, 6)}).
      </div>
    );
  }

  const displayName =
    role === "GM"
      ? instance?.individualName || sheet?.name || item.name
      : projection?.publicName || "Criatura";
  const displayAc =
    role === "GM" ? instance?.armorClass : projection?.armorClass;
  const currentHp =
    role === "GM" ? instance?.currentHp : projection?.currentHp;
  const maxHp = role === "GM" ? instance?.maxHp : projection?.maxHp;
  const tempHp = role === "GM" ? instance?.tempHp : projection?.tempHp;
  const hpPct =
    currentHp !== undefined && maxHp !== undefined
      ? Math.round((currentHp / Math.max(1, maxHp)) * 100)
      : projection?.hpRatio !== undefined
        ? Math.round(projection.hpRatio * 100)
        : null;
  const activeCondIds = new Set(
    (role === "GM"
      ? instance?.conditions.map((c) => c.conditionId)
      : projection?.conditions.map((c) => c.conditionId)) ?? [],
  );

  return (
    <div className="flex h-full flex-col justify-between overflow-hidden bg-[var(--sgi-bg)] p-2 text-xs text-[var(--sgi-text)]">
      {/* Linha 1: Nome, CA, PV, micro barra e Abrir Ficha */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-1.5">
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold text-[var(--sgi-text)]">
              {displayName}
            </div>
            <div className="sgi-num flex items-center gap-2 text-[11px]">
              {displayAc !== undefined && (
                <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--sgi-cobalt)]">
                  <Shield className="h-3 w-3" /> {displayAc}
                </span>
              )}
              <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--sgi-crimson-ink)]">
                <Heart className="h-3 w-3" />
                {currentHp !== undefined && maxHp !== undefined
                  ? `${currentHp}/${maxHp}`
                  : hpPct !== null
                    ? `${hpPct}%`
                    : "—"}
                {tempHp !== undefined && tempHp > 0 && (
                  <span className="ml-0.5 rounded bg-[var(--sgi-cobalt)]/18 px-1 text-[10px] text-[var(--sgi-cobalt)]">
                    +{tempHp}
                  </span>
                )}
              </span>
            </div>
          </div>

          {(role === "GM" ||
            projection?.visibility.publicSummarySheet ||
            projection?.visibility.publicFullSheet) && (
            <button
              type="button"
              onClick={() =>
                void openSheetModal({
                  itemId: item.id,
                  sheetId: instance?.templateId ?? projection?.templateId,
                  mode: "view",
                })
              }
              title="Abrir ficha"
              className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] px-2 py-1 text-[11px] font-semibold text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
            >
              <FileText className="h-3 w-3" /> Ficha
            </button>
          )}
        </div>

        {hpPct !== null && (
          <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--sgi-inset)]">
            <div
              className={cn(
                "h-full transition-all",
                hpPct <= 0
                  ? "bg-[#6B7280]"
                  : hpPct >= 55
                    ? "bg-[var(--sgi-emerald)]"
                    : hpPct >= 25
                      ? "bg-[var(--sgi-amber)]"
                      : "bg-[var(--sgi-crimson)]",
              )}
              style={{ width: `${Math.max(0, Math.min(100, hpPct))}%` }}
            />
          </div>
        )}
      </div>

      {/* Linha 2: Matemática rápida de PV & Temp HP */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const cmd = hpInput.trim();
          if (!cmd) return;
          void applyHp({ type: "command", command: cmd });
          setHpInput("");
        }}
        className="flex items-center gap-1"
      >
        <button
          type="button"
          onClick={() => void applyHp({ type: "damage", amount: 5 })}
          className="sgi-btn-press sgi-num rounded bg-[var(--sgi-crimson)] px-1.5 py-0.5 text-[11px] font-bold text-white hover:bg-[var(--sgi-crimson-hover)]"
        >
          -5
        </button>
        <button
          type="button"
          onClick={() => void applyHp({ type: "damage", amount: 1 })}
          className="sgi-btn-press sgi-num rounded bg-[var(--sgi-crimson)]/85 px-1.5 py-0.5 text-[11px] font-bold text-white hover:bg-[var(--sgi-crimson)]"
        >
          -1
        </button>
        <input
          type="text"
          value={hpInput}
          onChange={(e) => setHpInput(e.target.value)}
          placeholder="-8 / +5"
          className="sgi-num min-w-0 flex-1 rounded border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-center text-[11px] text-[var(--sgi-text)] placeholder:text-[var(--sgi-muted)] focus:border-[var(--sgi-crimson)] focus:outline-none"
        />
        <button
          type="button"
          onClick={() => void applyHp({ type: "heal", amount: 5 })}
          className="sgi-btn-press sgi-num rounded bg-[var(--sgi-emerald)] px-1.5 py-0.5 text-[11px] font-bold text-white hover:opacity-90"
        >
          +5
        </button>
        <button
          type="button"
          onClick={() =>
            void applyHp({ type: "temp-hp", amount: 5, mode: tempHpRule })
          }
          title="Conceder +5 PV Temporários"
          className="sgi-btn-press sgi-num rounded border border-[var(--sgi-cobalt)]/50 bg-[var(--sgi-cobalt)]/18 px-1.5 py-0.5 text-[11px] font-bold text-[var(--sgi-cobalt)] hover:bg-[var(--sgi-cobalt)]/28"
        >
          +5T
        </button>
      </form>

      {/* Linha 3: Condições Rápidas */}
      <div className="flex items-center gap-1">
        {role === "GM" && instance && (
          <button
            type="button"
            onClick={async () => {
              const updated: TokenInstance = {
                ...instance,
                concentratingOn: instance.concentratingOn ? null : "Magia",
                updatedAt: new Date().toISOString(),
              };
              setInstance(updated);
              await storageProvider.instances.saveInstance(updated);
              const map = new Map<string, CreatureSheet>();
              if (sheet) map.set(sheet.id, sheet);
              await syncInstancesToObrItems([updated], map);
            }}
            title="Alternar Concentração"
            className={cn(
              "sgi-btn-press inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold",
              instance.concentratingOn
                ? "bg-[var(--sgi-amber)] text-white"
                : "border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] text-[var(--sgi-muted)] hover:text-[var(--sgi-text)]",
            )}
          >
            <Sparkles className="h-2.5 w-2.5" />
          </button>
        )}

        {QUICK_CONDITIONS.map((qc) => {
          const active = activeCondIds.has(qc.id);
          return (
            <button
              key={qc.id}
              type="button"
              onClick={() => void toggleCondition(qc.id)}
              className={cn(
                "sgi-btn-press rounded px-1.5 py-0.5 text-[10px] font-semibold",
                active
                  ? "bg-[var(--sgi-crimson)] text-white"
                  : "border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)] hover:text-[var(--sgi-text)]",
              )}
            >
              {qc.label}
            </button>
          );
        })}

        <select
          value=""
          onChange={(e) => {
            if (e.target.value) {
              void toggleCondition(e.target.value);
            }
          }}
          aria-label="Mais condições"
          className="min-w-0 flex-1 rounded border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1 py-0.5 text-[10px] text-[var(--sgi-text)] focus:border-[var(--sgi-crimson)] focus:outline-none"
        >
          <option value="">+ Cond.</option>
          {DND5E_CONDITIONS.map((c) => (
            <option key={c.id} value={c.id}>
              {activeCondIds.has(c.id) ? `✓ ${c.name}` : c.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
