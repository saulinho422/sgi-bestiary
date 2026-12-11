import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Dices,
  Eye,
  EyeOff,
  Flame,
  Heart,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  SkipBack,
  SkipForward,
  Swords,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import type { ConditionDurationUnit } from "@/domain/entities/tokenInstance";
import {
  DND5E_CONDITIONS,
  createConditionFromCatalog,
  createCustomCondition,
} from "@/domain/rules/conditionsCatalog";
import { isObrAvailable, openSheetModal } from "@/integrations/owlbear/obrBridge";
import { sortEncounterParticipants } from "@/services/combatService";
import { useBestiaryStore } from "@/stores/useBestiaryStore";
import { cn } from "@/utils/cn";
import { Badge, ConfirmDialog } from "../common/UiPrimitives";
import { CombatTurnCard } from "./CombatTurnCard";

export function CombatPanel({
  rollMode = "normal",
  rollVisibility = "public",
  onNavigateToScene,
  onOpenSheetInline,
}: {
  rollMode?: "normal" | "advantage" | "disadvantage";
  rollVisibility?: "public" | "gm-only";
  onNavigateToScene?: () => void;
  onOpenSheetInline?: (sheetId: string, itemId: string) => void;
}) {
  const role = useBestiaryStore((s) => s.role);
  const sheets = useBestiaryStore((s) => s.sheets);
  const instances = useBestiaryStore((s) => s.instances);
  const encounters = useBestiaryStore((s) => s.encounters);
  const activeEncounterId = useBestiaryStore((s) => s.activeEncounterId);
  const initiative = useBestiaryStore((s) => s.initiative);
  const publicProjections = useBestiaryStore((s) => s.publicProjectionsByItemId);
  const settings = useBestiaryStore((s) => s.settings);

  const createEncounter = useBestiaryStore((s) => s.createEncounter);
  const selectEncounter = useBestiaryStore((s) => s.selectEncounter);
  const renameEncounter = useBestiaryStore((s) => s.renameEncounter);
  const deleteEncounter = useBestiaryStore((s) => s.deleteEncounter);
  const addParticipantsToCombat = useBestiaryStore(
    (s) => s.addParticipantsToCombat,
  );
  const removeParticipantsFromCombat = useBestiaryStore(
    (s) => s.removeParticipantsFromCombat,
  );
  const adjustParticipantOrder = useBestiaryStore(
    (s) => s.adjustParticipantOrder,
  );
  const applyHpMutation = useBestiaryStore((s) => s.applyHpMutation);
  const applyCondition = useBestiaryStore((s) => s.applyCondition);
  const removeCondition = useBestiaryStore((s) => s.removeCondition);
  const updateVisibility = useBestiaryStore((s) => s.updateVisibility);
  const setConcentrating = useBestiaryStore((s) => s.setConcentrating);
  const consumeResource = useBestiaryStore((s) => s.consumeResource);
  const setInstanceInitiative = useBestiaryStore((s) => s.setInstanceInitiative);
  const rollAllInitiatives = useBestiaryStore((s) => s.rollAllInitiatives);
  const startCombat = useBestiaryStore((s) => s.startCombat);
  const toggleCombatPaused = useBestiaryStore((s) => s.toggleCombatPaused);
  const nextTurn = useBestiaryStore((s) => s.nextTurn);
  const previousTurn = useBestiaryStore((s) => s.previousTurn);
  const resetInitiative = useBestiaryStore((s) => s.resetInitiative);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [massValue, setMassValue] = useState<string>("5");
  const [conditionTargetIds, setConditionTargetIds] = useState<string[] | null>(
    null,
  );
  const [selectedConditionId, setSelectedConditionId] = useState("poisoned");
  const [customCondName, setCustomCondName] = useState("");
  const [durationUnit, setDurationUnit] =
    useState<ConditionDurationUnit>("indefinite");
  const [durationRounds, setDurationRounds] = useState<number>(3);
  const [manualExpandOverrides, setManualExpandOverrides] = useState<
    Record<string, boolean>
  >({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSelection, setPickerSelection] = useState<Set<string>>(new Set());
  const [editingEncounterName, setEditingEncounterName] = useState(false);
  const [encounterNameDraft, setEncounterNameDraft] = useState("");
  const [confirmResetInit, setConfirmResetInit] = useState(false);
  const [confirmDeleteEncounterId, setConfirmDeleteEncounterId] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!pickerOpen && !conditionTargetIds) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setPickerOpen(false);
        setConditionTargetIds(null);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [pickerOpen, conditionTargetIds]);

  const sheetsById = useMemo(
    () => new Map(sheets.map((s) => [s.id, s])),
    [sheets],
  );
  const instancesByItemId = useMemo(
    () => new Map(instances.map((i) => [i.boundItemId, i])),
    [instances],
  );

  const activeEncounter = useMemo(() => {
    if (encounters.length === 0) return null;
    if (activeEncounterId) {
      return encounters.find((e) => e.id === activeEncounterId) ?? encounters[0];
    }
    return encounters[0];
  }, [encounters, activeEncounterId]);

  const sortedParticipants = useMemo(() => {
    if (!activeEncounter) return [];
    const ordered = sortEncounterParticipants(
      activeEncounter.participants,
      instancesByItemId,
      sheetsById,
    );
    return ordered.filter((p) => instancesByItemId.has(p.itemId));
  }, [activeEncounter, instancesByItemId, sheetsById]);

  const participantItemIds = useMemo(
    () => new Set(sortedParticipants.map((p) => p.itemId)),
    [sortedParticipants],
  );

  useEffect(() => {
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (participantItemIds.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [participantItemIds]);

  useEffect(() => {
    setManualExpandOverrides({});
  }, [
    activeEncounter?.id,
    activeEncounter?.active,
    activeEncounter?.activeParticipantItemId,
    activeEncounter?.round,
  ]);

  const availableToAdd = useMemo(
    () => instances.filter((inst) => !participantItemIds.has(inst.boundItemId)),
    [instances, participantItemIds],
  );

  const activeTurnItemId =
    activeEncounter?.active && activeEncounter.activeParticipantItemId
      ? activeEncounter.activeParticipantItemId
      : null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const targetIds = Array.from(selectedIds);
  const parsedMass = Math.max(0, parseInt(massValue, 10) || 0);

  if (role !== "GM") {
    return (
      <div className="space-y-2.5 text-xs">
        {initiative.order.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] px-3 py-2">
              <div className="flex items-center gap-1.5 font-bold text-[var(--sgi-text)]">
                <Swords className="h-3.5 w-3.5 text-[var(--sgi-amber)]" />
                <span>Ordem de Iniciativa</span>
              </div>
              <Badge variant={initiative.active ? "warning" : "default"} className="sgi-num">
                {initiative.active ? `Rodada ${initiative.round}` : "Pausado"}
              </Badge>
            </div>

            <div className="space-y-1.5">
              {initiative.order.map((entry, idx) => {
                const proj = publicProjections[entry.itemId];
                const isTurn = initiative.active && idx === initiative.turnIndex;
                const displayName =
                  proj && proj.visibility.publicName
                    ? proj.publicName || "Criatura"
                    : "Criatura Desconhecida";
                const pct =
                  proj?.hpRatio !== undefined
                    ? Math.round(proj.hpRatio * 100)
                    : null;

                return (
                  <div
                    key={entry.itemId}
                    className={cn(
                      "rounded-lg border p-2.5 transition-colors",
                      isTurn
                        ? "border-[var(--sgi-amber)]/65 border-l-2 border-l-[var(--sgi-amber)] bg-[var(--sgi-surface-elevated)]"
                        : "border-[var(--sgi-border)] bg-[var(--sgi-surface)]",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="sgi-num inline-flex h-5 min-w-[26px] items-center justify-center rounded border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1 text-[11px] font-bold text-[var(--sgi-text)]">
                          {entry.initiative}
                        </span>
                        <span className="truncate font-semibold text-[var(--sgi-text)]">
                          {displayName}
                        </span>
                        {isTurn && <Badge variant="warning">Turno Ativo</Badge>}
                      </div>
                      <div className="sgi-num flex items-center gap-2 text-[11px]">
                        {proj?.armorClass !== undefined && (
                          <span className="inline-flex items-center gap-0.5 font-bold text-[var(--sgi-cobalt)]">
                            <Shield className="h-3 w-3" /> {proj.armorClass}
                          </span>
                        )}
                        {proj?.currentHp !== undefined && proj?.maxHp !== undefined ? (
                          <span className="font-bold text-[var(--sgi-text)]">
                            {proj.currentHp}/{proj.maxHp}
                          </span>
                        ) : pct !== null ? (
                          <span className="font-semibold text-[var(--sgi-muted)]">
                            {pct}%
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {pct !== null && (
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[var(--sgi-inset)]">
                        <div
                          className={cn(
                            "h-full transition-all",
                            pct <= 0
                              ? "bg-[#6B7280]"
                              : pct >= 55
                                ? "bg-[var(--sgi-emerald)]"
                                : pct >= 25
                                  ? "bg-[var(--sgi-amber)]"
                                  : "bg-[var(--sgi-crimson)]",
                          )}
                          style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                        />
                      </div>
                    )}

                    {proj && proj.conditions.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {proj.conditions.map((c) => (
                          <span
                            key={c.id}
                            style={{ backgroundColor: c.color }}
                            className="rounded px-1.5 py-0.5 text-[9px] font-bold text-white"
                          >
                            {c.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-5 text-center text-[var(--sgi-muted)]">
            Nenhum combate em andamento no momento. Use a aba{" "}
            <strong className="text-[var(--sgi-text)]">Cena</strong> para acompanhar os
            tokens visíveis.
          </div>
        )}
      </div>
    );
  }

  const commitEncounterRename = async () => {
    if (!activeEncounter) return;
    const trimmed = encounterNameDraft.trim();
    setEditingEncounterName(false);
    if (trimmed && trimmed !== activeEncounter.name) {
      await renameEncounter(activeEncounter.id, trimmed);
    }
  };

  return (
    <div className="space-y-2.5 text-xs">
      {/* Cabeçalho Turnos & Iniciativa + Seleção de Encontro */}
      <div className="space-y-2 rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 font-bold text-[var(--sgi-text)]">
            <Swords className="h-3.5 w-3.5 text-[var(--sgi-amber)]" />
            <span>Turnos & Iniciativa</span>
            {activeEncounter?.active && (
              <Badge variant="warning" className="sgi-num">
                Rodada {activeEncounter.round}
              </Badge>
            )}
            {!activeEncounter?.active && activeEncounter?.activeParticipantItemId && (
              <Badge variant="default" className="sgi-num">
                Pausado • R{activeEncounter.round}
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => void rollAllInitiatives({ rerollExisting: false })}
              disabled={sortedParticipants.length === 0}
              title="Rolar iniciativa para monstros e NPCs sem iniciativa definida"
              className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] px-2 py-0.5 text-[11px] font-semibold text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)] disabled:opacity-40"
            >
              <Dices className="h-3 w-3 text-[var(--sgi-amber)]" /> Rolar
            </button>
            <button
              type="button"
              onClick={() => void rollAllInitiatives({ rerollExisting: true })}
              disabled={sortedParticipants.length === 0}
              title="Rerolar iniciativa de todos os monstros e NPCs do combate"
              className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--sgi-muted)] hover:text-[var(--sgi-text)] disabled:opacity-40"
            >
              <RefreshCw className="h-3 w-3" /> Rerolar
            </button>

            {!activeEncounter?.active ? (
              <button
                type="button"
                onClick={() =>
                  activeEncounter?.activeParticipantItemId
                    ? void toggleCombatPaused()
                    : void startCombat()
                }
                disabled={sortedParticipants.length === 0}
                className="sgi-btn-press inline-flex items-center gap-1 rounded-md bg-[var(--sgi-emerald)] px-2 py-0.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-40"
              >
                <Play className="h-3 w-3" />
                {activeEncounter?.activeParticipantItemId ? "Retomar" : "Iniciar"}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void previousTurn()}
                  disabled={sortedParticipants.length === 0}
                  title="Voltar ao turno anterior"
                  className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-surface-elevated)] disabled:opacity-40"
                >
                  <SkipBack className="h-3 w-3" /> Anterior
                </button>
                <button
                  type="button"
                  onClick={() => void toggleCombatPaused()}
                  disabled={sortedParticipants.length === 0}
                  title="Pausar combate preservando iniciativas"
                  className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--sgi-muted)] hover:text-[var(--sgi-text)] disabled:opacity-40"
                >
                  <Pause className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => void nextTurn()}
                  disabled={sortedParticipants.length === 0}
                  className="sgi-btn-press inline-flex items-center gap-1 rounded-md bg-[#B87C22] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#9F6A1A] disabled:opacity-40"
                >
                  <SkipForward className="h-3 w-3" /> Próximo
                </button>
              </>
            )}

            {sortedParticipants.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmResetInit(true)}
                title="Zerar iniciativas deste combate"
                className="sgi-btn-press rounded p-1 text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)] hover:text-[var(--sgi-text)]"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* Seletor de encontros múltiplos & inclusão direta */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--sgi-border)] pt-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {activeEncounter && editingEncounterName ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  autoFocus
                  aria-label="Nome do encontro"
                  value={encounterNameDraft}
                  onChange={(e) => setEncounterNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void commitEncounterRename();
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      setEditingEncounterName(false);
                    }
                  }}
                  className="w-36 rounded border border-[var(--sgi-crimson)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px] text-[var(--sgi-text)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void commitEncounterRename()}
                  title="Salvar nome do encontro"
                  className="rounded p-0.5 text-[var(--sgi-emerald)] hover:bg-[var(--sgi-emerald)]/15"
                >
                  <Check className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingEncounterName(false)}
                  title="Cancelar"
                  className="rounded p-0.5 text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <>
                {encounters.length > 0 && (
                  <select
                    value={activeEncounter?.id ?? ""}
                    onChange={(e) => void selectEncounter(e.target.value)}
                    aria-label="Selecionar encontro"
                    className="rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--sgi-text)] focus:border-[var(--sgi-crimson)] focus:outline-none"
                  >
                    {encounters.map((enc) => (
                      <option key={enc.id} value={enc.id}>
                        {enc.name} ({enc.participants.length})
                      </option>
                    ))}
                  </select>
                )}
                {activeEncounter && (
                  <button
                    type="button"
                    onClick={() => {
                      setEncounterNameDraft(activeEncounter.name);
                      setEditingEncounterName(true);
                    }}
                    title="Renomear encontro"
                    className="rounded p-1 text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)] hover:text-[var(--sgi-text)]"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => void createEncounter()}
              title="Criar novo encontro vazio para outro mapa da cena"
              className="sgi-btn-press inline-flex items-center gap-0.5 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-surface-elevated)]"
            >
              <Plus className="h-3 w-3" /> Novo combate
            </button>
            {activeEncounter && encounters.length > 1 && (
              <button
                type="button"
                onClick={() => setConfirmDeleteEncounterId(activeEncounter.id)}
                title="Excluir este encontro (mantém tokens na cena)"
                className="sgi-btn-press rounded p-1 text-[var(--sgi-crimson-ink)] hover:bg-[var(--sgi-crimson)]/15"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setPickerSelection(new Set());
              setPickerOpen(true);
            }}
            className="sgi-btn-press inline-flex items-center gap-1 rounded-md bg-[var(--sgi-crimson)] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[var(--sgi-crimson-hover)]"
          >
            <UserPlus className="h-3 w-3" /> Adicionar participantes
          </button>
        </div>
      </div>

      {/* Painel de Ações em Massa (apenas quando há participantes no combate) */}
      {sortedParticipants.length > 0 && (
        <div className="rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.size === sortedParticipants.length
                      ? new Set()
                      : new Set(sortedParticipants.map((p) => p.itemId)),
                  )
                }
                className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-2 py-0.5 text-[11px] font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-surface-elevated)]"
              >
                {selectedIds.size === sortedParticipants.length &&
                sortedParticipants.length > 0
                  ? "Desmarcar"
                  : "Todos"}
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    new Set(
                      sortedParticipants
                        .filter((p) => {
                          const inst = instancesByItemId.get(p.itemId);
                          return inst?.category === "monster";
                        })
                        .map((p) => p.itemId),
                    ),
                  )
                }
                className="sgi-btn-press rounded-md border border-[var(--sgi-crimson)]/45 bg-[var(--sgi-crimson)]/12 px-2 py-0.5 text-[11px] font-medium text-[var(--sgi-crimson-ink)] hover:bg-[var(--sgi-crimson)]/20"
              >
                Inimigos
              </button>
              <span className="sgi-num text-[11px] font-semibold text-[var(--sgi-amber)]">
                {selectedIds.size} alvo(s)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <input
                type="number"
                min={0}
                value={massValue}
                onChange={(e) => setMassValue(e.target.value)}
                aria-label="Valor em massa"
                className="sgi-num w-14 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-center text-[var(--sgi-text)] focus:border-[var(--sgi-crimson)] focus:outline-none"
              />
              <button
                type="button"
                disabled={targetIds.length === 0 || parsedMass <= 0}
                onClick={() =>
                  void applyHpMutation(targetIds, {
                    type: "damage",
                    amount: parsedMass,
                  })
                }
                className="sgi-btn-press inline-flex items-center gap-0.5 rounded-md bg-[var(--sgi-crimson)] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[var(--sgi-crimson-hover)] disabled:opacity-40"
                title="Aplicar dano aos selecionados"
              >
                <Flame className="h-3 w-3" /> Dano
              </button>
              <button
                type="button"
                disabled={targetIds.length === 0 || parsedMass <= 0}
                onClick={() =>
                  void applyHpMutation(targetIds, {
                    type: "heal",
                    amount: parsedMass,
                  })
                }
                className="sgi-btn-press inline-flex items-center gap-0.5 rounded-md bg-[var(--sgi-emerald)] px-2 py-0.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-40"
                title="Curar selecionados"
              >
                <Heart className="h-3 w-3" /> Cura
              </button>
              <button
                type="button"
                disabled={targetIds.length === 0}
                onClick={() =>
                  void applyHpMutation(targetIds, {
                    type: "temp-hp",
                    amount: parsedMass,
                    mode: settings.ui.tempHpRule,
                  })
                }
                className="sgi-btn-press rounded-md border border-[var(--sgi-cobalt)]/45 bg-[var(--sgi-cobalt)]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--sgi-cobalt)] hover:bg-[var(--sgi-cobalt)]/25 disabled:opacity-40"
                title="Definir PV Temporários"
              >
                +Temp
              </button>
              <button
                type="button"
                disabled={targetIds.length === 0}
                onClick={() => setConditionTargetIds(targetIds)}
                className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] px-2 py-0.5 text-[11px] font-semibold text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)] disabled:opacity-40"
                title="Aplicar condição em massa"
              >
                +Condição
              </button>
              <button
                type="button"
                disabled={targetIds.length === 0}
                onClick={() =>
                  void applyHpMutation(targetIds, { type: "restore" })
                }
                className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px] text-[var(--sgi-muted)] hover:text-[var(--sgi-text)] disabled:opacity-40"
                title="Restaurar PV"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={targetIds.length === 0}
                onClick={() =>
                  void updateVisibility(targetIds, {
                    publicExactHp: false,
                    publicArmorClass: false,
                  })
                }
                className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px] text-[var(--sgi-muted)] hover:text-[var(--sgi-text)] disabled:opacity-40"
                title="Ocultar PV exatos e CA dos selecionados"
              >
                <EyeOff className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={targetIds.length === 0}
                onClick={() =>
                  void updateVisibility(targetIds, {
                    publicExactHp: true,
                    publicArmorClass: true,
                  })
                }
                className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px] text-[var(--sgi-muted)] hover:text-[var(--sgi-text)] disabled:opacity-40"
                title="Revelar PV exatos e CA dos selecionados"
              >
                <Eye className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lista de Participantes do Combate Ativo (ou Estado Vazio Explícito) */}
      {sortedParticipants.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)]/60 p-6 text-center text-[var(--sgi-muted)]">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)]">
            <Swords className="h-5 w-5 text-[var(--sgi-crimson-ink)]" />
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-[var(--sgi-text)]">
              Nenhum participante adicionado ao combate.
            </p>
            <p className="text-[11px]">
              Selecione criaturas na aba Cena para iniciar um encontro.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {instances.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPickerSelection(new Set());
                  setPickerOpen(true);
                }}
                className="sgi-btn-press inline-flex items-center gap-1 rounded-md bg-[var(--sgi-crimson)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--sgi-crimson-hover)]"
              >
                <UserPlus className="h-3.5 w-3.5" /> + Adicionar participantes
              </button>
            )}
            {onNavigateToScene && (
              <button
                type="button"
                onClick={onNavigateToScene}
                className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
              >
                Ir para Cena
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          {sortedParticipants.map((participant, idx) => {
            const inst = instancesByItemId.get(participant.itemId);
            if (!inst) return null;
            const sheet = sheetsById.get(inst.templateId);
            const isActiveTurn = activeTurnItemId === participant.itemId;
            const defaultExpanded = isActiveTurn;
            const isExpanded =
              manualExpandOverrides[participant.itemId] ?? defaultExpanded;

            const prevP = idx > 0 ? sortedParticipants[idx - 1] : undefined;
            const nextP =
              idx < sortedParticipants.length - 1
                ? sortedParticipants[idx + 1]
                : undefined;

            const hasSameInitAbove =
              participant.initiative !== null &&
              prevP?.initiative === participant.initiative;
            const hasSameInitBelow =
              participant.initiative !== null &&
              nextP?.initiative === participant.initiative;

            return (
              <CombatTurnCard
                key={participant.itemId}
                instance={inst}
                sheet={sheet}
                participant={participant}
                isActiveTurn={isActiveTurn}
                isExpanded={isExpanded}
                hasSameInitAbove={hasSameInitAbove}
                hasSameInitBelow={hasSameInitBelow}
                isSelected={selectedIds.has(participant.itemId)}
                rollMode={rollMode}
                rollVisibility={rollVisibility}
                tempHpRule={settings.ui.tempHpRule}
                onToggleSelect={() => toggleSelect(participant.itemId)}
                onToggleExpand={() =>
                  setManualExpandOverrides((prev) => ({
                    ...prev,
                    [participant.itemId]: !isExpanded,
                  }))
                }
                onSetInitiative={(val) =>
                  void setInstanceInitiative(participant.itemId, val)
                }
                onRollIndividualInitiative={() =>
                  void rollAllInitiatives({
                    rerollExisting: true,
                    onlyItemIds: [participant.itemId],
                  })
                }
                onAdjustTieOrder={(dir) =>
                  void adjustParticipantOrder(participant.itemId, dir)
                }
                onRemoveFromCombat={() =>
                  void removeParticipantsFromCombat([participant.itemId])
                }
                onOpenSheet={() => {
                  if (isObrAvailable()) {
                    void openSheetModal({
                      itemId: inst.boundItemId,
                      sheetId: inst.templateId,
                      mode: "view",
                    });
                  } else if (onOpenSheetInline) {
                    onOpenSheetInline(inst.templateId, inst.boundItemId);
                  }
                }}
                onHpMutation={(mutation) =>
                  void applyHpMutation([participant.itemId], mutation)
                }
                onConsumeResource={(featureId, delta) =>
                  void consumeResource(participant.itemId, featureId, delta)
                }
                onToggleConcentration={() =>
                  void setConcentrating(
                    participant.itemId,
                    inst.concentratingOn ? null : "Magia",
                  )
                }
                onRemoveCondition={(conditionId) =>
                  void removeCondition([participant.itemId], conditionId)
                }
                onOpenConditionModal={() =>
                  setConditionTargetIds([participant.itemId])
                }
              />
            );
          })}
        </div>
      )}

      {/* Dialog: Adicionar Participantes da Cena ao Combate */}
      {pickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPickerOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090B0E]/75 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-sm rounded-xl border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] p-4">
            <h3 className="text-sm font-bold text-[var(--sgi-text)]">
              Adicionar participantes ao combate
            </h3>
            <p className="mt-1 text-[11px] text-[var(--sgi-muted)]">
              Escolha quais criaturas da cena entrarão neste encontro.
            </p>

            {availableToAdd.length === 0 ? (
              <div className="mt-3 rounded-lg border border-dashed border-[var(--sgi-border-strong)] p-3 text-center text-[11px] text-[var(--sgi-muted)]">
                Todas as criaturas vinculadas da cena já estão neste combate (ou não há criaturas na cena).
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setPickerSelection(
                        pickerSelection.size === availableToAdd.length
                          ? new Set()
                          : new Set(availableToAdd.map((i) => i.boundItemId)),
                      )
                    }
                    className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-2 py-0.5 font-medium text-[var(--sgi-text)]"
                  >
                    {pickerSelection.size === availableToAdd.length
                      ? "Desmarcar todos"
                      : "Selecionar todos"}
                  </button>
                  <span className="sgi-num font-semibold text-[var(--sgi-amber)]">
                    {pickerSelection.size} selecionada(s)
                  </span>
                </div>

                <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
                  {availableToAdd.map((inst) => {
                    const sheet = sheetsById.get(inst.templateId);
                    const label = inst.individualName || sheet?.name || "Criatura";
                    return (
                      <label
                        key={inst.boundItemId}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-[var(--sgi-border)] bg-[var(--sgi-surface)] px-2.5 py-1.5 hover:bg-[var(--sgi-inset)]"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <input
                            type="checkbox"
                            checked={pickerSelection.has(inst.boundItemId)}
                            onChange={() =>
                              setPickerSelection((prev) => {
                                const next = new Set(prev);
                                if (next.has(inst.boundItemId)) {
                                  next.delete(inst.boundItemId);
                                } else {
                                  next.add(inst.boundItemId);
                                }
                                return next;
                              })
                            }
                            className="accent-[var(--sgi-crimson)]"
                          />
                          <span className="truncate font-medium text-[var(--sgi-text)]">
                            {label}
                          </span>
                        </div>
                        <span className="sgi-num text-[10px] text-[var(--sgi-muted)]">
                          PV {inst.currentHp}/{inst.maxHp}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-3 py-1 text-xs font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={pickerSelection.size === 0}
                onClick={async () => {
                  const ids = Array.from(pickerSelection);
                  setPickerOpen(false);
                  await addParticipantsToCombat(ids);
                }}
                className="sgi-btn-press sgi-num rounded-md bg-[var(--sgi-crimson)] px-3 py-1 text-xs font-semibold text-white hover:bg-[var(--sgi-crimson-hover)] disabled:opacity-40"
              >
                Adicionar ({pickerSelection.size})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dialog de Aplicação de Condições */}
      {conditionTargetIds && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setConditionTargetIds(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090B0E]/75 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-sm rounded-xl border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] p-4">
            <h3 className="text-sm font-bold text-[var(--sgi-text)]">
              Aplicar Condição ({conditionTargetIds.length} alvo(s))
            </h3>

            <div className="mt-2.5 space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--sgi-muted)]">
                  Condição do Catálogo D&D 5e
                </label>
                <select
                  value={selectedConditionId}
                  onChange={(e) => setSelectedConditionId(e.target.value)}
                  className="w-full rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-2 py-1 text-xs text-[var(--sgi-text)] focus:border-[var(--sgi-crimson)] focus:outline-none"
                >
                  {DND5E_CONDITIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.code}] {c.name}
                    </option>
                  ))}
                  <option value="__custom__">+ Condição Personalizada...</option>
                </select>
              </div>

              {selectedConditionId === "__custom__" ? (
                <input
                  type="text"
                  value={customCondName}
                  onChange={(e) => setCustomCondName(e.target.value)}
                  placeholder="Nome da condição personalizada (ex: Marcado)"
                  className="w-full rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-2 py-1 text-xs text-[var(--sgi-text)] focus:border-[var(--sgi-crimson)] focus:outline-none"
                />
              ) : (
                <p className="rounded-md border border-[var(--sgi-border)] bg-[var(--sgi-inset)] p-2 text-[11px] leading-relaxed text-[var(--sgi-muted)]">
                  {DND5E_CONDITIONS.find((c) => c.id === selectedConditionId)
                    ?.description2014}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-0.5 block text-[11px] font-medium text-[var(--sgi-muted)]">
                    Duração
                  </label>
                  <select
                    value={durationUnit}
                    onChange={(e) =>
                      setDurationUnit(e.target.value as ConditionDurationUnit)
                    }
                    className="w-full rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-2 py-1 text-xs text-[var(--sgi-text)] focus:border-[var(--sgi-crimson)] focus:outline-none"
                  >
                    <option value="indefinite">Remoção manual</option>
                    <option value="rounds">Rodadas</option>
                    <option value="minutes">1 minuto</option>
                    <option value="until-next-turn">Até próximo turno</option>
                    <option value="until-end-of-turn">Até fim do turno</option>
                    <option value="concentration">Concentração</option>
                  </select>
                </div>
                {durationUnit === "rounds" && (
                  <div>
                    <label className="mb-0.5 block text-[11px] font-medium text-[var(--sgi-muted)]">
                      Nº Rodadas
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={durationRounds}
                      onChange={(e) =>
                        setDurationRounds(
                          Math.max(1, Number(e.target.value) || 1),
                        )
                      }
                      className="sgi-num w-full rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-2 py-1 text-xs text-[var(--sgi-text)] focus:border-[var(--sgi-crimson)] focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConditionTargetIds(null)}
                className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-3 py-1 text-xs font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const targets = conditionTargetIds;
                  const cond =
                    selectedConditionId === "__custom__"
                      ? createCustomCondition({
                          name: customCondName || "Personalizada",
                          durationUnit,
                          duration:
                            durationUnit === "rounds" ? durationRounds : null,
                        })
                      : createConditionFromCatalog(selectedConditionId, {
                          durationUnit,
                          duration:
                            durationUnit === "rounds" ? durationRounds : null,
                        });
                  setConditionTargetIds(null);
                  setCustomCondName("");
                  await applyCondition(targets, cond);
                }}
                className="sgi-btn-press rounded-md bg-[var(--sgi-crimson)] px-3 py-1 text-xs font-semibold text-white hover:bg-[var(--sgi-crimson-hover)]"
              >
                Aplicar
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmResetInit}
        title="Zerar iniciativas?"
        message="Todas as iniciativas deste combate serão limpas e os turnos serão reiniciados. Os PV e condições das criaturas permanecem intactos."
        confirmLabel="Zerar iniciativas"
        onConfirm={() => {
          setConfirmResetInit(false);
          void resetInitiative();
        }}
        onCancel={() => setConfirmResetInit(false)}
      />

      <ConfirmDialog
        open={confirmDeleteEncounterId !== null}
        title="Excluir encontro?"
        message="Este combate será removido da lista de encontros. Os tokens continuarão na cena."
        confirmLabel="Excluir combate"
        onConfirm={() => {
          const id = confirmDeleteEncounterId;
          setConfirmDeleteEncounterId(null);
          if (id) void deleteEncounter(id);
        }}
        onCancel={() => setConfirmDeleteEncounterId(null)}
      />
    </div>
  );
}
