import { useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  FileJson,
  MapPin,
  Settings,
  Swords,
  X,
} from "lucide-react";
import OBR from "@owlbear-rodeo/sdk";
import { getActivePendingSpawnIds } from "@/services/sceneSyncService";
import { useBestiaryStore } from "@/stores/useBestiaryStore";
import { resolveAppPath } from "@/utils/assetUrls";
import { cn } from "@/utils/cn";
import { applyDomTheme, resolveDarkMode } from "@/utils/themeSync";
import { Badge, SkeletonList } from "@/components/common/UiPrimitives";
import { DiceRollerBar } from "@/components/common/DiceRollerBar";
import { LibraryPanel } from "@/components/library/LibraryPanel";
import { SceneTokensPanel } from "@/components/tokens/SceneTokensPanel";
import { CombatPanel } from "@/components/combat/CombatPanel";
import { ImportExportPanel } from "@/components/import-export/ImportExportPanel";
import { SettingsPanel } from "@/components/settings/SettingsPanel";
import { CreatureStatBlock } from "@/components/sheets/CreatureStatBlock";
import { PlayerPublicSheetView } from "@/components/sheets/PlayerPublicSheetView";

export type PrimaryTab =
  | "library"
  | "scene"
  | "combat"
  | "import-export"
  | "settings";

const TABS: Array<{
  id: PrimaryTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "library", label: "Biblioteca", icon: BookOpen },
  { id: "scene", label: "Cena", icon: MapPin },
  { id: "combat", label: "Combate", icon: Swords },
  { id: "import-export", label: "JSON", icon: FileJson },
  { id: "settings", label: "Config.", icon: Settings },
];

export function BestiaryApp({ initialTab = "library" }: { initialTab?: PrimaryTab }) {
  const initialize = useBestiaryStore((s) => s.initialize);
  const initialized = useBestiaryStore((s) => s.initialized);
  const obrConnected = useBestiaryStore((s) => s.obrConnected);
  const sceneReady = useBestiaryStore((s) => s.sceneReady);
  const role = useBestiaryStore((s) => s.role);
  const sheets = useBestiaryStore((s) => s.sheets);
  const instances = useBestiaryStore((s) => s.instances);
  const sceneImages = useBestiaryStore((s) => s.sceneImages);
  const encounters = useBestiaryStore((s) => s.encounters);
  const activeEncounterId = useBestiaryStore((s) => s.activeEncounterId);
  const publicProjections = useBestiaryStore((s) => s.publicProjectionsByItemId);
  const settings = useBestiaryStore((s) => s.settings);
  const toast = useBestiaryStore((s) => s.toast);
  const clearToast = useBestiaryStore((s) => s.clearToast);
  const applyHpMutation = useBestiaryStore((s) => s.applyHpMutation);
  const consumeResource = useBestiaryStore((s) => s.consumeResource);

  const [activeTab, setActiveTab] = useState<PrimaryTab>(initialTab);
  const [rollMode, setRollMode] = useState<"normal" | "advantage" | "disadvantage">("normal");
  const [rollVisibility, setRollVisibility] = useState<"public" | "gm-only">("public");
  const [inlineInspect, setInlineInspect] = useState<{
    sheetId: string;
    itemId: string;
  } | null>(null);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let active = true;
    void initialize().then((fn) => {
      if (active) cleanup = fn;
      else fn();
    });
    return () => {
      active = false;
      cleanup?.();
    };
  }, [initialize]);

  useEffect(() => {
    let unsubTheme: (() => void) | undefined;
    const sync = async () => {
      const dark = await resolveDarkMode(settings.ui.theme);
      applyDomTheme(dark, settings.ui.fontSize);
    };
    void sync();

    if (settings.ui.theme === "auto" && OBR.isAvailable) {
      unsubTheme = OBR.theme.onChange((t) => {
        applyDomTheme(t.mode === "DARK", settings.ui.fontSize);
      });
    }
    return () => {
      unsubTheme?.();
    };
  }, [settings.ui.theme, settings.ui.fontSize]);

  const inspectedSheet = inlineInspect
    ? sheets.find((s) => s.id === inlineInspect.sheetId)
    : undefined;
  const inspectedInstance = inlineInspect
    ? instances.find((i) => i.boundItemId === inlineInspect.itemId)
    : undefined;
  const inspectedProjection = inlineInspect
    ? publicProjections[inlineInspect.itemId]
    : undefined;

  const sceneCount = (() => {
    if (role !== "GM") return Object.keys(publicProjections).length;
    if (obrConnected && sceneReady) {
      const imageIds = new Set(sceneImages.map((img) => img.id));
      const pending = getActivePendingSpawnIds();
      return instances.filter(
        (i) => imageIds.has(i.boundItemId) || pending.has(i.boundItemId),
      ).length;
    }
    return instances.length;
  })();

  const activeEncounter =
    encounters.find((e) => e.id === activeEncounterId) ?? encounters[0] ?? null;
  const validInstanceIds = new Set(instances.map((i) => i.boundItemId));
  const combatCount =
    role === "GM" && activeEncounter
      ? activeEncounter.participants.filter((p) => validInstanceIds.has(p.itemId))
          .length
      : 0;

  return (
    <div
      className={cn(
        "flex h-dvh flex-col overflow-hidden bg-[var(--sgi-bg)] text-[var(--sgi-text)]",
        settings.ui.density === "comfortable" ? "leading-relaxed" : "leading-snug",
      )}
    >
      {/* Cabeçalho Obsidian Grimoire */}
      <header className="shrink-0 border-b border-[var(--sgi-border)] bg-[var(--sgi-surface)] px-2.5 pt-2">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--sgi-crimson)]/40 bg-[var(--sgi-crimson)]">
              <img
                src={resolveAppPath("icon.svg")}
                alt="SGI"
                className="h-4 w-4"
              />
            </div>
            <span className="text-sm font-extrabold tracking-tight text-[var(--sgi-text)]">
              SGI Bestiary
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Badge variant={role === "GM" ? "warning" : "accent"}>
              {role === "GM" ? "Mestre" : "Jogador"}
            </Badge>
            <Badge
              variant={
                obrConnected ? (sceneReady ? "success" : "default") : "default"
              }
            >
              {obrConnected
                ? sceneReady
                  ? "Cena Ativa"
                  : "Sem Cena"
                : "Modo Local"}
            </Badge>
          </div>
        </div>

        {/* Navegação principal segmentada */}
        <nav
          aria-label="Seções principais"
          className="mb-1.5 flex gap-1 overflow-x-auto rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-inset)] p-1"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id && !inlineInspect;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setInlineInspect(null);
                  setActiveTab(tab.id);
                }}
                className={cn(
                  "sgi-btn-press inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors",
                  active
                    ? "bg-[var(--sgi-crimson)] text-white"
                    : "text-[var(--sgi-muted)] hover:bg-[var(--sgi-surface-elevated)] hover:text-[var(--sgi-text)]",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {tab.id === "scene" && sceneCount > 0 && (
                  <span
                    className={cn(
                      "sgi-num rounded-full px-1.5 text-[10px]",
                      active
                        ? "bg-white/20 text-white"
                        : "bg-[var(--sgi-surface-elevated)] text-[var(--sgi-text)]",
                    )}
                  >
                    {sceneCount}
                  </span>
                )}
                {tab.id === "combat" && combatCount > 0 && (
                  <span
                    className={cn(
                      "sgi-num rounded-full px-1.5 text-[10px]",
                      active
                        ? "bg-white/20 text-white"
                        : "bg-[var(--sgi-surface-elevated)] text-[var(--sgi-text)]",
                    )}
                  >
                    {combatCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Notificação discreta (Toast) */}
      {toast && (
        <div
          role="status"
          className={cn(
            "mx-2.5 mt-2 flex shrink-0 items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium",
            toast.variant === "error"
              ? "border-[var(--sgi-crimson)]/50 bg-[var(--sgi-crimson)]/15 text-[var(--sgi-crimson-ink)]"
              : toast.variant === "success"
                ? "border-[#24875E]/50 bg-[#2FA877]/15 text-[var(--sgi-emerald)]"
                : "border-[var(--sgi-amber)]/50 bg-[var(--sgi-amber)]/15 text-[var(--sgi-amber)]",
          )}
        >
          <span className="truncate">{toast.message}</span>
          <button
            type="button"
            onClick={clearToast}
            aria-label="Fechar aviso"
            className="opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Área de conteúdo rolável */}
      <main className="flex-1 overflow-y-auto px-2.5 py-2.5">
        {!initialized ? (
          <SkeletonList rows={5} />
        ) : inlineInspect ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setInlineInspect(null)}
              className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-2.5 py-1 text-xs font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />{" "}
              {activeTab === "combat"
                ? "Voltar para Combate"
                : "Voltar para Cena"}
            </button>
            {role === "GM" && inspectedSheet ? (
              <CreatureStatBlock
                sheet={inspectedSheet}
                instance={inspectedInstance}
                viewerRole="GM"
                defaultMode={settings.ui.defaultSheetMode}
                rollMode={rollMode}
                rollVisibility={rollVisibility}
                canEdit={false}
                onHpCommand={(cmd) =>
                  void applyHpMutation([inlineInspect.itemId], {
                    type: "command",
                    command: cmd,
                  })
                }
                onConsumeResource={(featureId, delta) =>
                  void consumeResource(inlineInspect.itemId, featureId, delta)
                }
              />
            ) : inspectedProjection ? (
              <PlayerPublicSheetView
                projection={inspectedProjection}
                rollMode={rollMode}
              />
            ) : (
              <div className="rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-4 text-center text-xs text-[var(--sgi-muted)]">
                Ficha não disponível para visualização.
              </div>
            )}
          </div>
        ) : (
          <>
            {activeTab === "library" && (
              <LibraryPanel rollMode={rollMode} rollVisibility={rollVisibility} />
            )}
            {activeTab === "scene" && (
              <SceneTokensPanel
                onOpenSheetInline={(sheetId, itemId) =>
                  setInlineInspect({ sheetId, itemId })
                }
                onNavigateToCombat={() => setActiveTab("combat")}
              />
            )}
            {activeTab === "combat" && (
              <CombatPanel
                rollMode={rollMode}
                rollVisibility={rollVisibility}
                onNavigateToScene={() => setActiveTab("scene")}
                onOpenSheetInline={(sheetId, itemId) =>
                  setInlineInspect({ sheetId, itemId })
                }
              />
            )}
            {activeTab === "import-export" && <ImportExportPanel />}
            {activeTab === "settings" && <SettingsPanel />}
          </>
        )}
      </main>

      {/* Barra fixa inferior de rolagem rápida */}
      <footer className="shrink-0">
        <DiceRollerBar
          rollMode={rollMode}
          onChangeMode={setRollMode}
          rollVisibility={rollVisibility}
          onChangeVisibility={setRollVisibility}
        />
      </footer>
    </div>
  );
}
