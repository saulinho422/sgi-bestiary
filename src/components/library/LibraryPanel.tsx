import { useEffect, useMemo, useState } from "react";
import {
  Copy,
  Download,
  Edit3,
  Eye,
  Heart,
  Maximize2,
  Plus,
  Search,
  Shield,
  Sparkles,
  Star,
  Trash2,
  Users,
} from "lucide-react";
import type { CreatureSheet } from "@/domain/entities/sheet";
import {
  CREATURE_TYPE_LABELS_PT,
  parseCrToNumber,
} from "@/domain/rules/dnd5eRules";
import { createEmptySheet } from "@/domain/schemas/sheetSchema";
import type { Dnd5eRuleset, SheetCategory } from "@/domain/types/rpgSystem";
import {
  downloadJsonFile,
  exportSheetsBatchToJson,
  exportSingleSheetToJson,
  sanitizeSlugFilename,
} from "@/features/import-export/jsonExporter";
import { isObrAvailable, openSheetModal } from "@/integrations/owlbear/obrBridge";
import { useBestiaryStore } from "@/stores/useBestiaryStore";
import { cn } from "@/utils/cn";
import { Badge, ConfirmDialog } from "../common/UiPrimitives";
import { getResolvedImageSrcFromRef } from "../common/ImagePickerField";
import { CreatureStatBlock } from "../sheets/CreatureStatBlock";
import { SheetEditorForm } from "../sheets/SheetEditorForm";

export function LibraryPanel({
  rollMode,
  rollVisibility,
}: {
  rollMode: "normal" | "advantage" | "disadvantage";
  rollVisibility: "public" | "gm-only";
}) {
  const sheets = useBestiaryStore((s) => s.sheets);
  const instances = useBestiaryStore((s) => s.instances);
  const settings = useBestiaryStore((s) => s.settings);
  const role = useBestiaryStore((s) => s.role);
  const saveSheet = useBestiaryStore((s) => s.saveSheet);
  const deleteSheet = useBestiaryStore((s) => s.deleteSheet);
  const duplicateSheet = useBestiaryStore((s) => s.duplicateSheet);
  const toggleFavorite = useBestiaryStore((s) => s.toggleFavorite);
  const spawnCreatures = useBestiaryStore((s) => s.spawnCreatures);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | SheetCategory>("all");
  const [crFilter, setCrFilter] = useState<"all" | "low" | "mid" | "high" | "epic">("all");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sortBy, setSortBy] = useState<"name-asc" | "name-desc" | "cr-asc" | "recent">("name-asc");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [viewingSheetId, setViewingSheetId] = useState<string | null>(null);
  const [editingSheet, setEditingSheet] = useState<CreatureSheet | null>(null);
  const [spawnTarget, setSpawnTarget] = useState<CreatureSheet | null>(null);
  const [spawnCount, setSpawnCount] = useState<number>(1);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    ids: string[];
    label: string;
  } | null>(null);

  // Prune deleted sheet IDs from multi-selection
  useEffect(() => {
    const validIds = new Set(sheets.map((s) => s.id));
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [sheets]);

  useEffect(() => {
    if (!spawnTarget) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setSpawnTarget(null);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [spawnTarget]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    categoryFilter !== "all" ||
    crFilter !== "all" ||
    onlyFavorites;

  const clearAllFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setCrFilter("all");
    setOnlyFavorites(false);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sheets.filter((s) => {
      if (categoryFilter !== "all" && s.kind !== categoryFilter) return false;
      if (onlyFavorites && !s.favorite) return false;

      if (crFilter !== "all") {
        const cr =
          s.kind === "character"
            ? s.characterDetails?.level ?? 1
            : parseCrToNumber(s.challengeRating);
        if (crFilter === "low" && cr > 1) return false;
        if (crFilter === "mid" && (cr <= 1 || cr > 4)) return false;
        if (crFilter === "high" && (cr <= 4 || cr > 10)) return false;
        if (crFilter === "epic" && cr <= 10) return false;
      }

      if (q) {
        const hay = [
          s.name,
          s.alias ?? "",
          s.creatureType,
          s.subtype ?? "",
          ...s.tags,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "name-asc") return a.name.localeCompare(b.name, "pt-BR");
      if (sortBy === "name-desc") return b.name.localeCompare(a.name, "pt-BR");
      if (sortBy === "cr-asc") {
        const ca =
          a.kind === "character"
            ? a.characterDetails?.level ?? 1
            : parseCrToNumber(a.challengeRating);
        const cb =
          b.kind === "character"
            ? b.characterDetails?.level ?? 1
            : parseCrToNumber(b.challengeRating);
        return ca - cb;
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [sheets, search, categoryFilter, crFilter, onlyFavorites, sortBy]);

  const viewingSheet = viewingSheetId
    ? sheets.find((s) => s.id === viewingSheetId) ?? null
    : null;

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCreateNew = (
    kind: SheetCategory,
    ruleset: Dnd5eRuleset = "dnd5e-2014",
  ) => {
    setEditingSheet(createEmptySheet(kind, ruleset));
  };

  let content: React.ReactNode;

  if (editingSheet) {
    const hasActive = instances.some((i) => i.templateId === editingSheet.id);
    content = (
      <SheetEditorForm
        initialSheet={editingSheet}
        hasActiveInstances={hasActive}
        onSave={async (updated, syncMode) => {
          await saveSheet(updated, syncMode);
          setEditingSheet(null);
          setViewingSheetId(updated.id);
        }}
        onCancel={() => setEditingSheet(null)}
      />
    );
  } else if (viewingSheet) {
    content = (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setViewingSheetId(null)}
            className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-2.5 py-1 text-xs font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
          >
            ← Voltar à Biblioteca
          </button>
          <div className="flex items-center gap-1.5">
            {isObrAvailable() && (
              <button
                type="button"
                onClick={() =>
                  void openSheetModal({ sheetId: viewingSheet.id, mode: "view" })
                }
                className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-2 py-1 text-xs font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Janela Maior
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSpawnTarget(viewingSheet);
                setSpawnCount(1);
              }}
              className="sgi-btn-press inline-flex items-center gap-1 rounded-md bg-[var(--sgi-crimson)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[var(--sgi-crimson-hover)]"
            >
              <Users className="h-3.5 w-3.5" />
              Invocar
            </button>
          </div>
        </div>
        <CreatureStatBlock
          sheet={viewingSheet}
          viewerRole={role}
          defaultMode={settings.ui.defaultSheetMode}
          rollMode={rollMode}
          rollVisibility={rollVisibility}
          canEdit={role === "GM"}
          onEdit={() => setEditingSheet(viewingSheet)}
        />
      </div>
    );
  } else {
    content = (
      <div className="space-y-2.5 text-xs">
        {/* Barra de criação & busca */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="relative min-w-[170px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sgi-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nome, tipo, tag..."
              className="w-full rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] py-1 pl-7 pr-2 text-xs text-[var(--sgi-text)] placeholder:text-[var(--sgi-muted)] focus:border-[var(--sgi-crimson)] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleCreateNew("monster")}
              className="sgi-btn-press inline-flex items-center gap-1 rounded-md bg-[var(--sgi-crimson)] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[var(--sgi-crimson-hover)]"
              title="Novo Monstro"
            >
              <Plus className="h-3 w-3" /> Monstro
            </button>
            <button
              type="button"
              onClick={() => handleCreateNew("npc")}
              className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-amber)]/50 bg-[var(--sgi-amber)]/14 px-2 py-1 text-[11px] font-semibold text-[var(--sgi-amber)] hover:bg-[var(--sgi-amber)]/22"
              title="Novo NPC"
            >
              <Plus className="h-3 w-3" /> NPC
            </button>
            <button
              type="button"
              onClick={() => handleCreateNew("character")}
              className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-cobalt)]/50 bg-[var(--sgi-cobalt)]/14 px-2 py-1 text-[11px] font-semibold text-[var(--sgi-cobalt)] hover:bg-[var(--sgi-cobalt)]/22"
              title="Novo Personagem"
            >
              <Plus className="h-3 w-3" /> PJ
            </button>
          </div>
        </div>

        {/* Filtros & Ordenação */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-inset)] p-0.5">
              {(
                [
                  ["all", "Todos"],
                  ["monster", "Monstros"],
                  ["npc", "NPCs"],
                  ["character", "PJs"],
                ] as const
              ).map(([cat, label]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={cn(
                    "sgi-btn-press rounded-md px-2 py-0.5 text-[11px] font-semibold",
                    categoryFilter === cat
                      ? "bg-[var(--sgi-surface-elevated)] text-[var(--sgi-text)]"
                      : "text-[var(--sgi-muted)] hover:text-[var(--sgi-text)]",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setOnlyFavorites((f) => !f)}
              title="Filtrar favoritos"
              className={cn(
                "sgi-btn-press inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px]",
                onlyFavorites
                  ? "border-[var(--sgi-amber)]/50 bg-[var(--sgi-amber)]/15 text-[var(--sgi-amber)]"
                  : "border-[var(--sgi-border)] bg-[var(--sgi-inset)] text-[var(--sgi-muted)] hover:text-[var(--sgi-text)]",
              )}
            >
              <Star className={cn("h-3 w-3", onlyFavorites && "fill-current")} />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <select
              value={crFilter}
              onChange={(e) => setCrFilter(e.target.value as typeof crFilter)}
              aria-label="Filtrar por ND ou Nível"
              className="rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px] text-[var(--sgi-text)] focus:border-[var(--sgi-crimson)] focus:outline-none"
            >
              <option value="all">ND/Nível: Todos</option>
              <option value="low">ND/Nível 0–1</option>
              <option value="mid">ND/Nível 2–4</option>
              <option value="high">ND/Nível 5–10</option>
              <option value="epic">ND/Nível 11+</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Ordenar fichas"
              className="rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px] text-[var(--sgi-text)] focus:border-[var(--sgi-crimson)] focus:outline-none"
            >
              <option value="name-asc">A → Z</option>
              <option value="name-desc">Z → A</option>
              <option value="cr-asc">Menor ND/Nível</option>
              <option value="recent">Mais recentes</option>
            </select>
          </div>
        </div>

        {/* Barra de seleção múltipla */}
        {selectedIds.size > 0 && (
          <div className="flex items-center justify-between rounded-lg border border-[var(--sgi-amber)]/45 bg-[var(--sgi-surface-elevated)] px-2.5 py-1.5">
            <span className="sgi-num font-semibold text-[var(--sgi-amber)]">
              {selectedIds.size} selecionada(s)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const batch = sheets.filter((s) => selectedIds.has(s.id));
                  downloadJsonFile(
                    `sgi-lote-${batch.length}.json`,
                    exportSheetsBatchToJson(batch),
                  );
                }}
                className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
              >
                <Download className="h-3 w-3" /> Exportar Lote
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfirmDeleteTarget({
                    ids: Array.from(selectedIds),
                    label: `${selectedIds.size} fichas selecionadas`,
                  })
                }
                className="sgi-btn-press inline-flex items-center gap-1 rounded-md bg-[var(--sgi-crimson)] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[var(--sgi-crimson-hover)]"
              >
                <Trash2 className="h-3 w-3" /> Excluir
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-[11px] text-[var(--sgi-muted)] underline hover:text-[var(--sgi-text)]"
              >
                Limpar
              </button>
            </div>
          </div>
        )}

        {/* Lista densa e legível */}
        <div className="space-y-1.5">
          {filtered.length === 0 ? (
            <div className="space-y-2 rounded-xl border border-dashed border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)]/60 p-6 text-center text-[var(--sgi-muted)]">
              <p>Nenhuma ficha encontrada com os filtros atuais.</p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] px-3 py-1 text-[11px] font-semibold text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          ) : (
            filtered.map((sheet) => {
              const thumb =
                getResolvedImageSrcFromRef(sheet.tokenImage) ??
                getResolvedImageSrcFromRef(sheet.portrait);
              const typePt =
                CREATURE_TYPE_LABELS_PT[sheet.creatureType.toUpperCase()] ??
                sheet.creatureType;

              return (
                <div
                  key={sheet.id}
                  className="group flex items-center gap-2 rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] px-2.5 py-2 transition-colors hover:border-[var(--sgi-crimson)]/60 hover:bg-[var(--sgi-surface-elevated)]"
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.has(sheet.id)}
                    onChange={() => toggleSelection(sheet.id)}
                    aria-label={`Selecionar ${sheet.name}`}
                    className="shrink-0 accent-[var(--sgi-crimson)]"
                  />

                  <div
                    onClick={() => setViewingSheetId(sheet.id)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)]">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={sheet.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Sparkles className="h-4 w-4 text-[var(--sgi-muted)] opacity-60" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-[var(--sgi-text)]">
                          {sheet.name}
                        </span>
                        <Badge variant={sheet.kind}>
                          {sheet.kind === "monster"
                            ? "Monstro"
                            : sheet.kind === "npc"
                              ? "NPC"
                              : "PJ"}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--sgi-muted)]">
                        <span className="truncate">{typePt}</span>
                        <span>•</span>
                        <span className="sgi-num">
                          {sheet.kind === "character"
                            ? `Nv ${sheet.characterDetails?.level ?? 1}`
                            : `ND ${sheet.challengeRating}`}
                        </span>
                        <span className="sgi-num inline-flex items-center gap-0.5 font-semibold text-[var(--sgi-cobalt)]">
                          <Shield className="h-3 w-3" /> {sheet.armorClass.value}
                        </span>
                        <span className="sgi-num inline-flex items-center gap-0.5 font-semibold text-[var(--sgi-crimson-ink)]">
                          <Heart className="h-3 w-3" /> {sheet.hitPoints.maximum}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Ações rápidas */}
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => void toggleFavorite(sheet.id)}
                      title={sheet.favorite ? "Remover favorito" : "Favoritar"}
                      className="sgi-btn-press rounded p-1 hover:bg-[var(--sgi-inset)]"
                    >
                      <Star
                        className={cn(
                          "h-3.5 w-3.5",
                          sheet.favorite
                            ? "fill-[var(--sgi-amber)] text-[var(--sgi-amber)]"
                            : "text-[var(--sgi-muted)]",
                        )}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewingSheetId(sheet.id)}
                      title="Visualizar ficha"
                      className="sgi-btn-press rounded p-1 text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)] hover:text-[var(--sgi-text)]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingSheet(sheet)}
                      title="Editar ficha"
                      className="sgi-btn-press rounded p-1 text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)] hover:text-[var(--sgi-text)]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSpawnTarget(sheet);
                        setSpawnCount(1);
                      }}
                      title="Invocar no mapa"
                      className="sgi-btn-press inline-flex items-center gap-0.5 rounded-md bg-[var(--sgi-crimson)] px-1.5 py-1 text-[11px] font-semibold text-white hover:bg-[var(--sgi-crimson-hover)]"
                    >
                      <Users className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void duplicateSheet(sheet.id)}
                      title="Duplicar ficha"
                      className="sgi-btn-press rounded p-1 text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)] hover:text-[var(--sgi-text)]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadJsonFile(
                          `${sanitizeSlugFilename(sheet.name)}.json`,
                          exportSingleSheetToJson(sheet),
                        )
                      }
                      title="Exportar JSON"
                      className="sgi-btn-press rounded p-1 text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)] hover:text-[var(--sgi-text)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!settings.ui.confirmDelete) {
                          void deleteSheet(sheet.id);
                        } else {
                          setConfirmDeleteTarget({
                            ids: [sheet.id],
                            label: `"${sheet.name}"`,
                          });
                        }
                      }}
                      title="Excluir ficha"
                      className="sgi-btn-press rounded p-1 text-[var(--sgi-crimson-ink)] hover:bg-[var(--sgi-crimson)]/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      {content}

      {/* Modal rápido de Invocação em Lote (disponível em todas as visualizações) */}
      {spawnTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSpawnTarget(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090B0E]/75 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-xs rounded-xl border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] p-4">
            <h3 className="text-sm font-bold text-[var(--sgi-text)]">
              Invocar {spawnTarget.name}
            </h3>
            <p className="mt-1 text-[11px] text-[var(--sgi-muted)]">
              Cada cópia receberá uma instância independente de PV, CA e condições.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {[1, 2, 3, 4, 5, 8].map((qty) => (
                <button
                  key={qty}
                  type="button"
                  onClick={() => setSpawnCount(qty)}
                  className={cn(
                    "sgi-btn-press sgi-num rounded-md border px-2.5 py-1 text-xs font-semibold",
                    spawnCount === qty
                      ? "border-[var(--sgi-crimson)] bg-[var(--sgi-crimson)] text-white"
                      : "border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] text-[var(--sgi-text)] hover:bg-[var(--sgi-surface)]",
                  )}
                >
                  {qty}×
                </button>
              ))}
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <label className="text-xs font-medium text-[var(--sgi-text)]">
                Quantidade:
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={spawnCount}
                onChange={(e) =>
                  setSpawnCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                }
                className="sgi-num w-20 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-2 py-1 text-xs text-[var(--sgi-text)] focus:border-[var(--sgi-crimson)] focus:outline-none"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSpawnTarget(null)}
                className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-3 py-1 text-xs font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = spawnTarget;
                  setSpawnTarget(null);
                  await spawnCreatures(target, spawnCount);
                }}
                className="sgi-btn-press sgi-num rounded-md bg-[var(--sgi-crimson)] px-3 py-1 text-xs font-semibold text-white hover:bg-[var(--sgi-crimson-hover)]"
              >
                Invocar {spawnCount}×
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteTarget)}
        title="Confirmar exclusão"
        message={`Deseja excluir permanentemente ${confirmDeleteTarget?.label ?? ""}? Instâncias já vinculadas na cena não quebram, mas perderão a ficha-base associada.`}
        confirmLabel="Excluir"
        onCancel={() => setConfirmDeleteTarget(null)}
        onConfirm={async () => {
          if (!confirmDeleteTarget) return;
          for (const id of confirmDeleteTarget.ids) {
            await deleteSheet(id);
          }
          setSelectedIds(new Set());
          setConfirmDeleteTarget(null);
        }}
      />
    </>
  );
}
