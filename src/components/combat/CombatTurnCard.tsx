import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Dices,
  ExternalLink,
  Flame,
  Plus,
  Shield,
  Sparkles,
  Swords,
  UserMinus,
  X,
} from "lucide-react";
import type { TempHpRuleMode } from "@/domain/entities/settings";
import type { CreatureSheet, FeatureEntry } from "@/domain/entities/sheet";
import type {
  CombatParticipant,
  TokenInstance,
} from "@/domain/entities/tokenInstance";
import { ABILITY_LABELS_PT, formatSigned } from "@/domain/rules/dnd5eRules";
import { performRoll } from "@/integrations/dice/diceService";
import type { InstanceHpMutation } from "@/services/instanceService";
import { useBestiaryStore } from "@/stores/useBestiaryStore";
import { cn } from "@/utils/cn";
import { Badge } from "../common/UiPrimitives";

export interface CombatTurnCardProps {
  instance: TokenInstance;
  sheet?: CreatureSheet;
  participant: CombatParticipant;
  isActiveTurn: boolean;
  isExpanded: boolean;
  hasSameInitAbove: boolean;
  hasSameInitBelow: boolean;
  isSelected: boolean;
  rollMode: "normal" | "advantage" | "disadvantage";
  rollVisibility: "public" | "gm-only";
  tempHpRule: TempHpRuleMode;
  onToggleSelect: () => void;
  onToggleExpand: () => void;
  onSetInitiative: (value: number | null) => void;
  onRollIndividualInitiative: () => void;
  onAdjustTieOrder: (direction: "up" | "down") => void;
  onRemoveFromCombat: () => void;
  onOpenSheet: () => void;
  onHpMutation: (mutation: InstanceHpMutation) => void;
  onConsumeResource: (featureId: string, delta: number) => void;
  onToggleConcentration: () => void;
  onRemoveCondition: (conditionId: string) => void;
  onOpenConditionModal: () => void;
}

const RECHARGE_LABELS_PT: Record<string, string> = {
  "recharge-4-6": "Recarga 4–6",
  "recharge-5-6": "Recarga 5–6",
  "recharge-6": "Recarga 6",
  "short-rest": "Descanso Curto",
  "long-rest": "Descanso Longo",
  "per-day": "Por Dia",
  dawn: "Ao Amanhecer",
  turn: "Por Turno",
};

interface CategorizedFeature {
  feature: FeatureEntry;
  tag?: string;
}

function isAttackFeature(feat: FeatureEntry): boolean {
  return (
    typeof feat.attackBonus === "number" ||
    Boolean(feat.damage && feat.damage.length > 0)
  );
}

export function CombatTurnCard({
  instance,
  sheet,
  participant,
  isActiveTurn,
  isExpanded,
  hasSameInitAbove,
  hasSameInitBelow,
  isSelected,
  rollMode,
  rollVisibility,
  tempHpRule,
  onToggleSelect,
  onToggleExpand,
  onSetInitiative,
  onRollIndividualInitiative,
  onAdjustTieOrder,
  onRemoveFromCombat,
  onOpenSheet,
  onHpMutation,
  onConsumeResource,
  onToggleConcentration,
  onRemoveCondition,
  onOpenConditionModal,
}: CombatTurnCardProps) {
  const showToast = useBestiaryStore((s) => s.showToast);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const [initInput, setInitInput] = useState<string>(
    participant.initiative !== null ? String(participant.initiative) : "",
  );
  const [hpCmd, setHpCmd] = useState("");
  const [expandedFeatureIds, setExpandedFeatureIds] = useState<Set<string>>(
    new Set(),
  );
  const [showAbilities, setShowAbilities] = useState(false);
  const [showSpells, setShowSpells] = useState(false);

  useEffect(() => {
    setInitInput(
      participant.initiative !== null ? String(participant.initiative) : "",
    );
  }, [participant.initiative]);

  useEffect(() => {
    if (isActiveTurn) {
      cardRef.current?.scrollIntoView?.({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [isActiveTurn]);

  const realCategory = sheet?.kind ?? instance.category;
  const isCharacter = realCategory === "character";
  const name = instance.individualName || sheet?.name || "Criatura";

  const statusText =
    instance.currentHp <= 0
      ? "Caído"
      : instance.currentHp <= instance.maxHp * 0.5
        ? "Ferido"
        : "Normal";

  const hpPct = Math.round(
    (instance.currentHp / Math.max(1, instance.maxHp)) * 100,
  );

  const rollExpr = async (label: string, expression: string) => {
    try {
      await performRoll({
        actorName: name,
        label,
        expression,
        mode: rollMode,
        visibility: rollVisibility,
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Erro ao rolar expressão.",
        "error",
      );
    }
  };

  const toggleFeatureDetail = (id: string) => {
    setExpandedFeatureIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const { attackEntries, abilityEntries, spellEntries } = useMemo(() => {
    if (!sheet) {
      return {
        attackEntries: [] as CategorizedFeature[],
        abilityEntries: [] as CategorizedFeature[],
        spellEntries: [] as FeatureEntry[],
      };
    }

    const attacks: CategorizedFeature[] = [];
    const abilities: CategorizedFeature[] = [];
    const seenAbilityIds = new Set<string>();

    const pushAbility = (feature: FeatureEntry, tag?: string) => {
      if (seenAbilityIds.has(feature.id)) return;
      seenAbilityIds.add(feature.id);
      abilities.push({ feature, tag });
    };

    for (const act of sheet.actions) {
      if (isAttackFeature(act)) attacks.push({ feature: act });
      else pushAbility(act, "Ação");
    }
    for (const bon of sheet.bonusActions) {
      if (isAttackFeature(bon)) attacks.push({ feature: bon, tag: "Bônus" });
      else pushAbility(bon, "Bônus");
    }
    for (const rea of sheet.reactions) {
      if (isAttackFeature(rea)) attacks.push({ feature: rea, tag: "Reação" });
      else pushAbility(rea, "Reação");
    }
    for (const leg of sheet.legendaryActions) {
      if (isAttackFeature(leg)) attacks.push({ feature: leg, tag: "Lendária" });
      else pushAbility(leg, "Lendária");
    }
    for (const tr of sheet.traits) pushAbility(tr);
    for (const res of sheet.resources) pushAbility(res, "Recurso");
    for (const myth of sheet.mythicActions) pushAbility(myth, "Mítica");
    for (const lair of sheet.lairActions) pushAbility(lair, "Covil");
    for (const cust of sheet.customFeatures) pushAbility(cust);

    return {
      attackEntries: attacks,
      abilityEntries: abilities,
      spellEntries: sheet.spells ?? [],
    };
  }, [sheet]);

  const handleInitChange = (raw: string) => {
    setInitInput(raw);
    const trimmed = raw.trim();
    if (trimmed === "") {
      onSetInitiative(null);
      return;
    }
    if (trimmed === "-") return;
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && /^-?\d+$/.test(trimmed)) {
      onSetInitiative(Math.trunc(parsed));
    }
  };

  const renderFeatureResourceBadge = (feat: FeatureEntry) => {
    const used = instance.consumedResources[feat.id] ?? 0;
    const maxUses = feat.maxUses ?? null;
    const remaining = maxUses !== null ? Math.max(0, maxUses - used) : null;
    const rechargeText =
      feat.usageFrequency ||
      (feat.rechargeOn ? RECHARGE_LABELS_PT[feat.rechargeOn] : undefined);

    return (
      <div className="flex flex-wrap items-center gap-1">
        {rechargeText && <Badge variant="default">{rechargeText}</Badge>}
        {typeof feat.saveDc === "number" && feat.saveAbility && (
          <Badge variant="accent">
            CD {feat.saveDc} {ABILITY_LABELS_PT[feat.saveAbility].short}
          </Badge>
        )}
        {maxUses !== null && maxUses > 0 && (
          <div className="sgi-num inline-flex items-center gap-1 rounded border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[10px]">
            <span>
              Usos: {remaining}/{maxUses}
            </span>
            <button
              type="button"
              onClick={() => onConsumeResource(feat.id, 1)}
              disabled={remaining === 0}
              className="sgi-btn-press rounded bg-[var(--sgi-surface-elevated)] px-1 font-bold hover:bg-[var(--sgi-border)] disabled:opacity-40"
              title="Gastar 1 uso"
            >
              -
            </button>
            <button
              type="button"
              onClick={() => onConsumeResource(feat.id, -1)}
              disabled={used === 0}
              className="sgi-btn-press rounded bg-[var(--sgi-surface-elevated)] px-1 font-bold hover:bg-[var(--sgi-border)] disabled:opacity-40"
              title="Recuperar 1 uso"
            >
              +
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      ref={cardRef}
      data-testid={`combat-card-${instance.boundItemId}`}
      data-active-turn={isActiveTurn ? "true" : "false"}
      data-expanded={isExpanded ? "true" : "false"}
      className={cn(
        "rounded-lg border p-2.5 transition-colors",
        isActiveTurn
          ? "border-[var(--sgi-amber)]/65 border-l-2 border-l-[var(--sgi-amber)] bg-[var(--sgi-surface-elevated)]"
          : "border-[var(--sgi-border)] bg-[var(--sgi-surface)]",
      )}
    >
      {/* Cabeçalho compacto */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={onToggleSelect}
            aria-label={`Selecionar ${name}`}
            className="accent-[var(--sgi-crimson)]"
          />

          {/* Controle de Iniciativa (PJ manual / Monstro & NPC automático ou manual) */}
          <div className="flex items-center gap-0.5">
            <input
              type="text"
              inputMode="numeric"
              value={initInput}
              placeholder={isCharacter ? "Manual" : "Pend."}
              aria-label={`Iniciativa de ${name}`}
              onChange={(e) => handleInitChange(e.target.value)}
              onBlur={() => {
                if (initInput.trim() === "-" || initInput.trim() === "") {
                  setInitInput(
                    participant.initiative !== null
                      ? String(participant.initiative)
                      : "",
                  );
                }
              }}
              className={cn(
                "sgi-num w-11 rounded-md border px-1 py-0.5 text-center text-[11px] font-semibold focus:border-[var(--sgi-crimson)] focus:outline-none",
                participant.initiative === null
                  ? "border-dashed border-[var(--sgi-amber)]/70 bg-[var(--sgi-amber)]/10 text-[var(--sgi-amber)]"
                  : "border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] text-[var(--sgi-text)]",
              )}
            />
            {!isCharacter && (
              <button
                type="button"
                onClick={onRollIndividualInitiative}
                title={`Rolar iniciativa individual de ${name}`}
                className="sgi-btn-press rounded p-0.5 text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)] hover:text-[var(--sgi-text)]"
              >
                <Dices className="h-3 w-3" />
              </button>
            )}
            {(hasSameInitAbove || hasSameInitBelow) && (
              <div className="flex flex-col leading-none">
                {hasSameInitAbove && (
                  <button
                    type="button"
                    onClick={() => onAdjustTieOrder("up")}
                    title="Subir no empate"
                    className="px-0.5 text-[9px] text-[var(--sgi-amber)] hover:opacity-80"
                  >
                    ▲
                  </button>
                )}
                {hasSameInitBelow && (
                  <button
                    type="button"
                    onClick={() => onAdjustTieOrder("down")}
                    title="Descer no empate"
                    className="px-0.5 text-[9px] text-[var(--sgi-amber)] hover:opacity-80"
                  >
                    ▼
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleExpand}
            className="flex min-w-0 flex-1 items-center gap-1 text-left"
            title={isExpanded ? "Recolher painel tático" : "Expandir painel tático"}
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--sgi-amber)]" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--sgi-muted)]" />
            )}
            <span className="truncate font-semibold text-[var(--sgi-text)]">
              {name}
            </span>
          </button>

          <Badge variant={realCategory}>
            {realCategory === "monster"
              ? "Monstro"
              : realCategory === "npc"
                ? "NPC"
                : "PJ"}
          </Badge>

          {isActiveTurn && <Badge variant="warning">Turno Ativo</Badge>}

          {participant.initiative === null && (
            <span className="hidden text-[10px] italic text-[var(--sgi-amber)] sm:inline">
              Iniciativa pendente
            </span>
          )}

          <Badge
            variant={
              instance.currentHp <= 0
                ? "monster"
                : instance.currentHp <= instance.maxHp * 0.5
                  ? "warning"
                  : "success"
            }
          >
            {statusText}
          </Badge>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="sgi-num inline-flex items-center gap-0.5 text-[11px] font-bold text-[var(--sgi-cobalt)]">
            <Shield className="h-3 w-3" /> {instance.armorClass}
          </span>
          <span className="sgi-num text-[11px] font-bold text-[var(--sgi-text)]">
            {instance.currentHp}/{instance.maxHp}
            {instance.tempHp > 0 && (
              <span className="ml-1 text-[var(--sgi-cobalt)]">+{instance.tempHp}</span>
            )}
          </span>
          <button
            type="button"
            onClick={onRemoveFromCombat}
            title="Remover do combate (mantém token na cena)"
            aria-label={`Remover ${name} do combate`}
            className="sgi-btn-press rounded p-1 text-[var(--sgi-muted)] hover:bg-[var(--sgi-crimson)]/15 hover:text-[var(--sgi-crimson-ink)]"
          >
            <UserMinus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Micro barra de vida */}
      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[var(--sgi-inset)]">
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

      {/* Linha compacta de condições e ajuste rápido de PV */}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={onToggleConcentration}
            title={
              instance.concentratingOn
                ? "Encerrar concentração"
                : "Marcar Concentração"
            }
            className={cn(
              "sgi-btn-press inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold",
              instance.concentratingOn
                ? "bg-[var(--sgi-amber)] text-white"
                : "border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] text-[var(--sgi-muted)] hover:text-[var(--sgi-text)]",
            )}
          >
            <Sparkles className="h-2.5 w-2.5" />
            Conc
          </button>

          {instance.conditions.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onRemoveCondition(c.id)}
              title={`${c.name}${c.remainingRounds ? ` (${c.remainingRounds} rod.)` : ""} — clique para remover`}
              style={{ backgroundColor: c.color }}
              className="sgi-btn-press inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
            >
              <span>
                {c.name}
                {c.remainingRounds ? ` (${c.remainingRounds})` : ""}
              </span>
              <X className="h-2.5 w-2.5" />
            </button>
          ))}

          <button
            type="button"
            onClick={onOpenConditionModal}
            className="sgi-btn-press inline-flex items-center gap-0.5 rounded border border-dashed border-[var(--sgi-border-strong)] px-1.5 py-0.5 text-[10px] text-[var(--sgi-muted)] hover:bg-[var(--sgi-inset)] hover:text-[var(--sgi-text)]"
          >
            <Plus className="h-2.5 w-2.5" /> Condição
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onHpMutation({ type: "damage", amount: 1 })}
            className="sgi-btn-press sgi-num rounded bg-[var(--sgi-crimson)]/85 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-[var(--sgi-crimson)]"
          >
            -1
          </button>
          <button
            type="button"
            onClick={() => onHpMutation({ type: "damage", amount: 5 })}
            className="sgi-btn-press sgi-num rounded bg-[var(--sgi-crimson)] px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-[var(--sgi-crimson-hover)]"
          >
            -5
          </button>
          <button
            type="button"
            onClick={() => onHpMutation({ type: "heal", amount: 5 })}
            className="sgi-btn-press sgi-num rounded bg-[var(--sgi-emerald)] px-1.5 py-0.5 text-[10px] font-bold text-white hover:opacity-90"
          >
            +5
          </button>
        </div>
      </div>

      {/* Painel Tático Expandido (Turno Atual ou Inspeção Manual) */}
      {isExpanded && (
        <div className="mt-2.5 space-y-2 border-t border-[var(--sgi-border)] pt-2">
          {/* Ajuste numérico rápido de PV / PV Temp */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-md border border-[var(--sgi-border)] bg-[var(--sgi-inset)] p-1.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = hpCmd.trim();
                if (!trimmed) return;
                onHpMutation({ type: "command", command: trimmed });
                setHpCmd("");
              }}
              className="flex flex-wrap items-center gap-1"
            >
              <span className="text-[10px] font-semibold text-[var(--sgi-muted)]">
                PV:
              </span>
              <input
                type="text"
                value={hpCmd}
                onChange={(e) => setHpCmd(e.target.value)}
                placeholder="-8 / +5 / 15"
                aria-label={`Ajuste rápido de PV para ${name}`}
                className="sgi-num w-24 rounded border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-1.5 py-0.5 text-[11px] text-[var(--sgi-text)] placeholder:text-[var(--sgi-muted)] focus:border-[var(--sgi-crimson)] focus:outline-none"
              />
              <button
                type="submit"
                className="sgi-btn-press rounded border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] px-2 py-0.5 text-[10px] font-semibold text-[var(--sgi-text)] hover:bg-[var(--sgi-border)]"
              >
                Aplicar
              </button>
            </form>

            <button
              type="button"
              onClick={() =>
                onHpMutation({
                  type: "temp-hp",
                  amount: (instance.tempHp || 0) + 5,
                  mode: tempHpRule,
                })
              }
              className="sgi-btn-press sgi-num rounded bg-[var(--sgi-cobalt)] px-1.5 py-0.5 text-[10px] font-semibold text-white hover:opacity-90"
              title="Conceder +5 PV Temporários"
            >
              +5 Temp
            </button>
          </div>

          {/* Ataques */}
          {attackEntries.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--sgi-crimson-ink)]">
                <Swords className="h-3 w-3" />
                <span>Ataques ({attackEntries.length})</span>
              </div>
              <div className="space-y-1">
                {attackEntries.map(({ feature, tag }) => {
                  const detailOpen = expandedFeatureIds.has(feature.id);
                  return (
                    <div
                      key={feature.id}
                      className="rounded-md border border-[var(--sgi-border)] bg-[var(--sgi-inset)] p-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleFeatureDetail(feature.id)}
                          className="flex min-w-0 flex-1 items-center gap-1 text-left"
                        >
                          <span className="truncate font-semibold text-[var(--sgi-text)]">
                            {feature.name}
                          </span>
                          {tag && <Badge variant="default">{tag}</Badge>}
                          {(feature.range || feature.reach) && (
                            <span className="sgi-num text-[10px] text-[var(--sgi-muted)]">
                              •{" "}
                              {feature.range ?? `${feature.reach} m`}
                            </span>
                          )}
                        </button>

                        <div className="flex flex-wrap items-center gap-1">
                          {typeof feature.attackBonus === "number" && (
                            <button
                              type="button"
                              onClick={() =>
                                void rollExpr(
                                  `${feature.name} (Ataque)`,
                                  `1d20${formatSigned(feature.attackBonus!)}`,
                                )
                              }
                              className="sgi-btn-press sgi-num inline-flex items-center gap-1 rounded bg-[var(--sgi-crimson)] px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-[var(--sgi-crimson-hover)]"
                              title={`Rolar ataque ${formatSigned(feature.attackBonus)}`}
                            >
                              <Swords className="h-2.5 w-2.5" />
                              Atacar {formatSigned(feature.attackBonus)}
                            </button>
                          )}

                          {feature.damage?.map((dmg, dIdx) => (
                            <button
                              key={dIdx}
                              type="button"
                              onClick={() =>
                                void rollExpr(
                                  `${feature.name} (${dmg.type || "dano"})`,
                                  dmg.formula,
                                )
                              }
                              className="sgi-btn-press sgi-num inline-flex items-center gap-1 rounded bg-[#B87C22] px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-[#9F6A1A]"
                              title={`Rolar dano ${dmg.type}`}
                            >
                              <Flame className="h-2.5 w-2.5" />
                              Dano {dmg.formula}
                              {dmg.type ? ` ${dmg.type}` : ""}
                            </button>
                          ))}
                        </div>
                      </div>

                      {renderFeatureResourceBadge(feature)}

                      {detailOpen && feature.description && (
                        <p className="mt-1 whitespace-pre-line text-[11px] leading-snug text-[var(--sgi-muted)]">
                          {feature.description}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Habilidades & Recursos (Colapsável) */}
          {abilityEntries.length > 0 && (
            <div className="rounded-md border border-[var(--sgi-border)] bg-[var(--sgi-inset)]">
              <button
                type="button"
                onClick={() => setShowAbilities((v) => !v)}
                className="flex w-full items-center justify-between px-2 py-1 text-left text-[11px] font-bold text-[var(--sgi-text)]"
              >
                <span>Habilidades & Recursos ({abilityEntries.length})</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 text-[var(--sgi-muted)] transition-transform",
                    showAbilities && "rotate-180",
                  )}
                />
              </button>
              {showAbilities && (
                <div className="space-y-1 border-t border-[var(--sgi-border)] p-1.5">
                  {abilityEntries.map(({ feature, tag }) => {
                    const detailOpen = expandedFeatureIds.has(feature.id);
                    return (
                      <div
                        key={feature.id}
                        className="rounded border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => toggleFeatureDetail(feature.id)}
                            className="flex items-center gap-1 text-left font-semibold text-[var(--sgi-text)]"
                          >
                            <ChevronRight
                              className={cn(
                                "h-3 w-3 shrink-0 transition-transform",
                                detailOpen && "rotate-90",
                              )}
                            />
                            <span>{feature.name}</span>
                            {tag && <Badge variant="default">{tag}</Badge>}
                          </button>
                          {renderFeatureResourceBadge(feature)}
                        </div>
                        {detailOpen && feature.description && (
                          <p className="mt-1 whitespace-pre-line text-[11px] leading-snug text-[var(--sgi-muted)]">
                            {feature.description}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Magias (Colapsável) */}
          {spellEntries.length > 0 && (
            <div className="rounded-md border border-[var(--sgi-border)] bg-[var(--sgi-inset)]">
              <button
                type="button"
                onClick={() => setShowSpells((v) => !v)}
                className="flex w-full items-center justify-between px-2 py-1 text-left text-[11px] font-bold text-[var(--sgi-text)]"
              >
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-[var(--sgi-cobalt)]" />
                  Magias ({spellEntries.length})
                  {sheet?.characterDetails?.spellcasting?.saveDc && (
                    <span className="sgi-num font-normal text-[var(--sgi-muted)]">
                      • CD {sheet.characterDetails.spellcasting.saveDc}
                    </span>
                  )}
                </span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 text-[var(--sgi-muted)] transition-transform",
                    showSpells && "rotate-180",
                  )}
                />
              </button>
              {showSpells && (
                <div className="space-y-1 border-t border-[var(--sgi-border)] p-1.5">
                  {spellEntries.map((sp) => {
                    const detailOpen = expandedFeatureIds.has(sp.id);
                    return (
                      <div
                        key={sp.id}
                        className="rounded border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => toggleFeatureDetail(sp.id)}
                            className="flex flex-wrap items-center gap-1 text-left"
                          >
                            <span className="font-semibold text-[var(--sgi-text)]">
                              {sp.name}
                            </span>
                            {typeof sp.spellLevel === "number" && (
                              <Badge variant="default">
                                {sp.spellLevel === 0 ? "Truque" : `Nív ${sp.spellLevel}`}
                              </Badge>
                            )}
                            {sp.concentration && (
                              <Badge variant="warning">Conc.</Badge>
                            )}
                            {sp.castingTime && (
                              <span className="text-[10px] text-[var(--sgi-muted)]">
                                {sp.castingTime}
                              </span>
                            )}
                          </button>
                          <div className="flex flex-wrap items-center gap-1">
                            {typeof sp.attackBonus === "number" && (
                              <button
                                type="button"
                                onClick={() =>
                                  void rollExpr(
                                    `${sp.name} (Ataque)`,
                                    `1d20${formatSigned(sp.attackBonus!)}`,
                                  )
                                }
                                className="sgi-btn-press sgi-num rounded bg-[var(--sgi-crimson)] px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-[var(--sgi-crimson-hover)]"
                              >
                                Atacar {formatSigned(sp.attackBonus)}
                              </button>
                            )}
                            {sp.damage?.map((dmg, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() =>
                                  void rollExpr(
                                    `${sp.name} (${dmg.type || "dano"})`,
                                    dmg.formula,
                                  )
                                }
                                className="sgi-btn-press sgi-num rounded bg-[#B87C22] px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-[#9F6A1A]"
                              >
                                Dano {dmg.formula}
                              </button>
                            ))}
                          </div>
                        </div>
                        {detailOpen && sp.description && (
                          <p className="mt-1 whitespace-pre-line text-[11px] leading-snug text-[var(--sgi-muted)]">
                            {sp.description}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Rodapé do Card Expandido */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={onOpenSheet}
              className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-2 py-1 text-[11px] font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
            >
              <ExternalLink className="h-3 w-3" /> Abrir ficha completa
            </button>
            <button
              type="button"
              onClick={onRemoveFromCombat}
              className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-crimson)]/40 bg-[var(--sgi-crimson)]/12 px-2 py-1 text-[11px] font-medium text-[var(--sgi-crimson-ink)] hover:bg-[var(--sgi-crimson)]/20"
            >
              <UserMinus className="h-3 w-3" /> Remover do combate
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
