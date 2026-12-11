import { useEffect, useState } from "react";
import {
  Dices,
  Download,
  Edit3,
  EyeOff,
  Flame,
  Heart,
  Shield,
  Swords,
  Zap,
} from "lucide-react";
import type { CreatureSheet, FeatureEntry } from "@/domain/entities/sheet";
import type { TokenInstance } from "@/domain/entities/tokenInstance";
import {
  ABILITY_KEYS,
  ABILITY_LABELS_PT,
  CREATURE_TYPE_LABELS_PT,
  DND5E_SKILLS,
  SIZE_LABELS_PT,
  formatSigned,
  getAbilityModifier,
  getInitiativeModifier,
  getPassivePerception,
  getRulesetNotes,
  getSavingThrowModifier,
  getSkillModifier,
} from "@/domain/rules/dnd5eRules";
import { formatSpeedSummary } from "@/domain/rules/visibilityProjection";
import { performRoll } from "@/integrations/dice/diceService";
import {
  downloadJsonFile,
  exportSingleSheetToJson,
  sanitizeSlugFilename,
} from "@/features/import-export/jsonExporter";
import { useBestiaryStore } from "@/stores/useBestiaryStore";
import { cn } from "@/utils/cn";
import { Badge, CollapsibleSection } from "../common/UiPrimitives";
import { getResolvedImageSrcFromRef } from "../common/ImagePickerField";

export function CreatureStatBlock({
  sheet,
  instance,
  viewerRole = "GM",
  defaultMode = "compact",
  rollMode = "normal",
  rollVisibility = "public",
  canEdit = true,
  onEdit,
  onConsumeResource,
  onHpCommand,
}: {
  sheet: CreatureSheet;
  instance?: TokenInstance;
  viewerRole?: "GM" | "PLAYER";
  defaultMode?: "compact" | "full";
  rollMode?: "normal" | "advantage" | "disadvantage";
  rollVisibility?: "public" | "gm-only";
  canEdit?: boolean;
  onEdit?: () => void;
  onConsumeResource?: (featureId: string, delta: number) => void;
  onHpCommand?: (cmd: string) => void;
}) {
  const [mode, setMode] = useState<"compact" | "full">(defaultMode);
  const [hpCmd, setHpCmd] = useState("");
  const showToast = useBestiaryStore((s) => s.showToast);

  useEffect(() => {
    setMode(defaultMode);
  }, [defaultMode, sheet.id]);

  const actorName = instance?.individualName || sheet.name;
  const portraitUrl =
    getResolvedImageSrcFromRef(sheet.portrait) ??
    getResolvedImageSrcFromRef(sheet.tokenImage);

  const rollExpr = async (label: string, expression: string) => {
    try {
      await performRoll({
        actorName,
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

  const sizeLabel = SIZE_LABELS_PT[sheet.size] ?? sheet.size;
  const typeLabel =
    CREATURE_TYPE_LABELS_PT[sheet.creatureType.toUpperCase()] ??
    sheet.creatureType;
  const passivePerc = getPassivePerception(sheet);
  const hasExplicitPassivePerception = sheet.senses.some(
    (s) =>
      /percep[çc][aã]o\s+passiva/i.test(s) ||
      /passive\s+perception/i.test(s),
  );
  const initMod = getInitiativeModifier(sheet);
  const effectiveAc = instance ? instance.armorClass : sheet.armorClass.value;
  const effectiveMaxHp = instance ? instance.maxHp : sheet.hitPoints.maximum;
  const effectiveCurrentHp = instance
    ? instance.currentHp
    : sheet.hitPoints.current ?? sheet.hitPoints.maximum;
  const effectiveTempHp = instance
    ? instance.tempHp
    : sheet.hitPoints.temporary ?? 0;

  const proficientSaves = ABILITY_KEYS.filter((k) =>
    sheet.savingThrows.some(
      (s) => s.ability === k && (s.proficient || (s.bonus ?? 0) !== 0),
    ),
  );

  const proficientSkills = DND5E_SKILLS.filter((sk) =>
    sheet.skills.some(
      (e) =>
        e.id === sk.id &&
        (e.proficient || e.expertise || e.halfProficiency || (e.bonus ?? 0) !== 0),
    ),
  );

  const renderFeatureBlock = (
    title: string,
    list: FeatureEntry[],
    icon?: React.ReactNode,
  ) => {
    if (list.length === 0) return null;
    return (
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 border-b border-[var(--sgi-crimson)]/45 pb-0.5 text-[11px] font-bold uppercase tracking-[0.07em] text-[var(--sgi-crimson-ink)]">
          {icon}
          <span>{title}</span>
        </div>
        <div className="space-y-1.5">
          {list.map((feat) => {
            const used = instance?.consumedResources[feat.id] ?? 0;
            const maxUses = feat.maxUses ?? null;
            const remaining =
              maxUses !== null ? Math.max(0, maxUses - used) : null;

            return (
              <div
                key={feat.id}
                className="rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-[var(--sgi-text)]">
                      {feat.name}
                    </span>
                    {feat.usageFrequency && (
                      <Badge variant="default">{feat.usageFrequency}</Badge>
                    )}
                    {feat.concentration && (
                      <Badge variant="warning">Concentração</Badge>
                    )}
                    {typeof feat.saveDc === "number" && feat.saveAbility && (
                      <Badge variant="accent">
                        CD {feat.saveDc} {ABILITY_LABELS_PT[feat.saveAbility].short}
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {maxUses !== null && maxUses > 0 && (
                      <div className="sgi-num flex items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px]">
                        <span>
                          Usos: {remaining}/{maxUses}
                        </span>
                        {onConsumeResource && (
                          <>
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
                          </>
                        )}
                      </div>
                    )}

                    {typeof feat.attackBonus === "number" && (
                      <button
                        type="button"
                        onClick={() =>
                          rollExpr(
                            `${feat.name} (Ataque)`,
                            `1d20${formatSigned(feat.attackBonus!)}`,
                          )
                        }
                        className="sgi-btn-press sgi-num inline-flex items-center gap-1 rounded-md bg-[var(--sgi-crimson)] px-1.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[var(--sgi-crimson-hover)]"
                        title="Rolar jogada de ataque"
                      >
                        <Swords className="h-3 w-3" />
                        {formatSigned(feat.attackBonus)}
                      </button>
                    )}

                    {feat.damage?.map((dmg, dIdx) => (
                      <button
                        key={dIdx}
                        type="button"
                        onClick={() =>
                          rollExpr(
                            `${feat.name} (${dmg.type || "dano"})`,
                            dmg.formula,
                          )
                        }
                        className="sgi-btn-press sgi-num inline-flex items-center gap-1 rounded-md bg-[#B87C22] px-1.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#9F6A1A]"
                        title={`Rolar dano ${dmg.type}`}
                      >
                        <Flame className="h-3 w-3" />
                        {dmg.formula}
                      </button>
                    ))}
                  </div>
                </div>

                {feat.description && (
                  <p className="mt-1 whitespace-pre-line text-[12px] leading-snug text-[var(--sgi-text)] opacity-90">
                    {feat.description}
                  </p>
                )}

                {feat.extraRules && (
                  <p className="mt-1 text-[11px] italic text-[var(--sgi-muted)]">
                    {feat.extraRules}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3 text-[var(--sgi-text)]">
      {/* Cabeçalho estilo Stat Block */}
      <div className="flex flex-wrap items-start justify-between gap-2.5 border-b-2 border-[var(--sgi-crimson)]/65 pb-2.5">
        <div className="flex items-start gap-2.5">
          {portraitUrl && (
            <img
              src={portraitUrl}
              alt={actorName}
              className="h-13 w-13 shrink-0 rounded-lg border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] object-cover"
            />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-lg font-extrabold tracking-tight text-[var(--sgi-crimson-ink)]">
                {actorName}
              </h2>
              <Badge variant={sheet.kind}>
                {sheet.kind === "monster"
                  ? "Monstro"
                  : sheet.kind === "npc"
                    ? "NPC"
                    : "Personagem"}
              </Badge>
              <Badge variant="default" className="sgi-num">
                {sheet.ruleset === "dnd5e-2024" ? "2024" : "2014"}
              </Badge>
            </div>
            {sheet.alias && (
              <div className="text-xs italic text-[var(--sgi-muted)]">
                {sheet.alias}
              </div>
            )}
            <div className="text-xs italic text-[var(--sgi-muted)]">
              {typeLabel} {sizeLabel}
              {sheet.subtype ? ` (${sheet.subtype})` : ""}, {sheet.alignment}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] p-0.5">
            <button
              type="button"
              onClick={() => setMode("compact")}
              className={cn(
                "sgi-btn-press rounded px-2 py-0.5 text-[11px] font-semibold",
                mode === "compact"
                  ? "bg-[var(--sgi-surface-elevated)] text-[var(--sgi-text)]"
                  : "text-[var(--sgi-muted)] hover:text-[var(--sgi-text)]",
              )}
            >
              Compacto
            </button>
            <button
              type="button"
              onClick={() => setMode("full")}
              className={cn(
                "sgi-btn-press rounded px-2 py-0.5 text-[11px] font-semibold",
                mode === "full"
                  ? "bg-[var(--sgi-surface-elevated)] text-[var(--sgi-text)]"
                  : "text-[var(--sgi-muted)] hover:text-[var(--sgi-text)]",
              )}
            >
              Completo
            </button>
          </div>

          {canEdit && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Editar
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              downloadJsonFile(
                `${sanitizeSlugFilename(sheet.name)}.json`,
                exportSingleSheetToJson(sheet),
              )
            }
            title="Exportar ficha JSON"
            className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] px-2 py-1 text-xs font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </button>
        </div>
      </div>

      {/* Controles rápidos de instância (quando vinculada a token) */}
      {instance && onHpCommand && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--sgi-amber)]/35 bg-[var(--sgi-surface-elevated)] p-2">
          <div className="sgi-num flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1 font-bold text-[var(--sgi-crimson-ink)]">
              <Heart className="h-3.5 w-3.5" />
              {effectiveCurrentHp}/{effectiveMaxHp}
            </span>
            {effectiveTempHp > 0 && (
              <span className="rounded bg-[var(--sgi-cobalt)]/15 px-1.5 py-0.5 font-semibold text-[var(--sgi-cobalt)]">
                +{effectiveTempHp} Temp
              </span>
            )}
            <span className="inline-flex items-center gap-1 font-bold text-[var(--sgi-cobalt)]">
              <Shield className="h-3.5 w-3.5" />
              CA {effectiveAc}
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!hpCmd.trim()) return;
              onHpCommand(hpCmd.trim());
              setHpCmd("");
            }}
            className="flex items-center gap-1"
          >
            <button
              type="button"
              onClick={() => onHpCommand("-5")}
              className="sgi-btn-press sgi-num rounded bg-[var(--sgi-crimson)] px-1.5 py-0.5 text-[11px] font-bold text-white hover:bg-[var(--sgi-crimson-hover)]"
            >
              -5
            </button>
            <button
              type="button"
              onClick={() => onHpCommand("-1")}
              className="sgi-btn-press sgi-num rounded bg-[var(--sgi-crimson)]/85 px-1.5 py-0.5 text-[11px] font-bold text-white hover:bg-[var(--sgi-crimson)]"
            >
              -1
            </button>
            <input
              type="text"
              value={hpCmd}
              onChange={(e) => setHpCmd(e.target.value)}
              placeholder="-8 / +5 / 15"
              className="sgi-num w-24 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-xs text-[var(--sgi-text)] placeholder:text-[var(--sgi-muted)] focus:border-[var(--sgi-crimson)] focus:outline-none"
            />
            <button
              type="submit"
              className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
            >
              Aplicar
            </button>
            <button
              type="button"
              onClick={() => onHpCommand("+5")}
              className="sgi-btn-press sgi-num rounded bg-[var(--sgi-emerald)] px-1.5 py-0.5 text-[11px] font-bold text-white hover:opacity-90"
            >
              +5
            </button>
          </form>
        </div>
      )}

      {/* Bloco 2: CA, PV, Deslocamento, Iniciativa */}
      <div className="grid grid-cols-1 gap-1.5 rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-2.5 text-xs sm:grid-cols-2">
        <div>
          <span className="font-bold text-[var(--sgi-crimson-ink)]">
            Classe de Armadura:{" "}
          </span>
          <span className="sgi-num font-semibold">{effectiveAc}</span>
          {sheet.armorClass.description && (
            <span className="text-[var(--sgi-muted)]">
              {" "}
              ({sheet.armorClass.description})
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-[var(--sgi-crimson-ink)]">
            Pontos de Vida:{" "}
          </span>
          <span className="sgi-num font-semibold">{effectiveMaxHp}</span>
          {sheet.hitPoints.formula && (
            <button
              type="button"
              onClick={() => rollExpr("Dados de Vida", sheet.hitPoints.formula)}
              className="sgi-btn-press sgi-num inline-flex items-center gap-1 rounded border border-[var(--sgi-border)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px] text-[var(--sgi-text)] hover:border-[var(--sgi-border-strong)]"
              title="Rolar fórmula de PV"
            >
              <Dices className="h-3 w-3 text-[var(--sgi-amber)]" />({sheet.hitPoints.formula})
            </button>
          )}
        </div>
        <div>
          <span className="font-bold text-[var(--sgi-crimson-ink)]">
            Deslocamento:{" "}
          </span>
          <span>{formatSpeedSummary(sheet)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-bold text-[var(--sgi-crimson-ink)]">
            Iniciativa:{" "}
          </span>
          <button
            type="button"
            onClick={() =>
              rollExpr("Iniciativa", `1d20${formatSigned(initMod)}`)
            }
            className="sgi-btn-press sgi-num inline-flex items-center gap-1 rounded border border-[var(--sgi-border)] bg-[var(--sgi-inset)] px-1.5 py-0.5 font-semibold hover:border-[var(--sgi-amber)]"
            title="Rolar Iniciativa"
          >
            <Zap className="h-3 w-3 text-[var(--sgi-amber)]" />
            {formatSigned(initMod)}
          </button>
          <span className="sgi-num text-[var(--sgi-muted)]">
            • Prof: +{sheet.proficiencyBonus}
          </span>
        </div>
      </div>

      {/* Bloco 3: Seis Atributos Clicáveis */}
      <div className="grid grid-cols-6 gap-1.5">
        {ABILITY_KEYS.map((key) => {
          const score = sheet.abilities[key];
          const mod = getAbilityModifier(
            score,
            sheet.abilityModifiersOverride?.[key],
          );
          return (
            <button
              key={key}
              type="button"
              onClick={() =>
                rollExpr(
                  `Teste de ${ABILITY_LABELS_PT[key].full}`,
                  `1d20${formatSigned(mod)}`,
                )
              }
              title={`Rolar teste de ${ABILITY_LABELS_PT[key].full}`}
              className="sgi-btn-press flex flex-col items-center rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] px-1 py-1.5 text-center transition hover:border-[var(--sgi-crimson)] hover:bg-[var(--sgi-surface-elevated)]"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--sgi-crimson-ink)]">
                {ABILITY_LABELS_PT[key].short}
              </span>
              <span className="sgi-num text-sm font-extrabold text-[var(--sgi-text)]">
                {formatSigned(mod)}
              </span>
              <span className="sgi-num text-[11px] text-[var(--sgi-muted)]">
                ({score})
              </span>
            </button>
          );
        })}
      </div>

      {/* Bloco 4 & 5: Resistências, Perícias, Sentidos, Idiomas, ND */}
      <div className="space-y-1.5 rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-2.5 text-xs">
        {proficientSaves.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-[var(--sgi-crimson-ink)]">
              Testes de Resistência:
            </span>
            {proficientSaves.map((ab) => {
              const mod = getSavingThrowModifier(sheet, ab);
              return (
                <button
                  key={ab}
                  type="button"
                  onClick={() =>
                    rollExpr(
                      `Resistência de ${ABILITY_LABELS_PT[ab].full}`,
                      `1d20${formatSigned(mod)}`,
                    )
                  }
                  className="sgi-btn-press sgi-num rounded border border-[var(--sgi-border)] bg-[var(--sgi-inset)] px-1.5 py-0.5 font-medium hover:border-[var(--sgi-amber)]"
                >
                  {ABILITY_LABELS_PT[ab].short} {formatSigned(mod)}
                </button>
              );
            })}
          </div>
        )}

        {proficientSkills.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-[var(--sgi-crimson-ink)]">
              Perícias:
            </span>
            {proficientSkills.map((sk) => {
              const mod = getSkillModifier(sheet, sk.id);
              return (
                <button
                  key={sk.id}
                  type="button"
                  onClick={() =>
                    rollExpr(sk.label, `1d20${formatSigned(mod)}`)
                  }
                  className="sgi-btn-press sgi-num rounded border border-[var(--sgi-border)] bg-[var(--sgi-inset)] px-1.5 py-0.5 font-medium hover:border-[var(--sgi-amber)]"
                >
                  {sk.label} {formatSigned(mod)}
                </button>
              );
            })}
          </div>
        )}

        {mode === "full" && (
          <>
            {sheet.damageVulnerabilities.length > 0 && (
              <div>
                <strong className="text-[var(--sgi-crimson-ink)]">
                  Vulnerabilidades:{" "}
                </strong>
                {sheet.damageVulnerabilities.join(", ")}
              </div>
            )}
            {sheet.damageResistances.length > 0 && (
              <div>
                <strong className="text-[var(--sgi-crimson-ink)]">
                  Resistências a Dano:{" "}
                </strong>
                {sheet.damageResistances.join(", ")}
              </div>
            )}
            {sheet.damageImmunities.length > 0 && (
              <div>
                <strong className="text-[var(--sgi-crimson-ink)]">
                  Imunidades a Dano:{" "}
                </strong>
                {sheet.damageImmunities.join(", ")}
              </div>
            )}
            {sheet.conditionImmunities.length > 0 && (
              <div>
                <strong className="text-[var(--sgi-crimson-ink)]">
                  Imunidades a Condições:{" "}
                </strong>
                {sheet.conditionImmunities.join(", ")}
              </div>
            )}
          </>
        )}

        <div>
          <strong className="text-[var(--sgi-crimson-ink)]">Sentidos: </strong>
          {sheet.senses.length > 0 ? sheet.senses.join(", ") : ""}
          {!hasExplicitPassivePerception && (
            <>
              {sheet.senses.length > 0 ? ", " : ""}
              Percepção passiva {passivePerc}
            </>
          )}
        </div>

        <div className="flex flex-wrap justify-between gap-2">
          <div>
            <strong className="text-[var(--sgi-crimson-ink)]">Idiomas: </strong>
            {sheet.languages.length > 0 ? sheet.languages.join(", ") : "—"}
          </div>
          <div className="sgi-num">
            <strong className="font-sans text-[var(--sgi-crimson-ink)]">
              {sheet.kind === "character" ? "Nível: " : "ND: "}
            </strong>
            {sheet.kind === "character"
              ? sheet.characterDetails?.level ?? 1
              : `${sheet.challengeRating} (${sheet.experiencePoints} XP)`}
          </div>
        </div>
      </div>

      {/* Blocos 6–10: Características, Ações, Bônus, Reações, Lendárias, Míticas */}
      {renderFeatureBlock("Características Especiais", sheet.traits)}
      {renderFeatureBlock("Ações", sheet.actions, <Swords className="h-3.5 w-3.5" />)}
      {renderFeatureBlock("Ações Bônus", sheet.bonusActions)}
      {renderFeatureBlock("Reações", sheet.reactions)}
      {renderFeatureBlock(
        `Ações Lendárias${sheet.legendaryActionCount ? ` (${sheet.legendaryActionCount}/rodada)` : ""}`,
        sheet.legendaryActions,
      )}
      {mode === "full" && (
        <>
          {renderFeatureBlock("Ações de Covil", sheet.lairActions)}
          {renderFeatureBlock("Habilidades Míticas", sheet.mythicActions)}
          {renderFeatureBlock("Magias", sheet.spells)}
          {renderFeatureBlock("Recursos & Cargas", sheet.resources)}
          {renderFeatureBlock("Equipamentos", sheet.equipment)}
          {renderFeatureBlock("Habilidades Personalizadas", sheet.customFeatures)}
        </>
      )}

      {/* Bloco Personagem Completo (quando aplicável em modo completo) */}
      {mode === "full" && sheet.characterDetails && (
        <CollapsibleSection
          title="Detalhes de Personagem & Inventário"
          defaultOpen={sheet.kind === "character"}
        >
          <div className="space-y-2 text-xs">
            <div className="flex flex-wrap gap-3">
              <span>
                <strong>{sheet.ruleset === "dnd5e-2024" ? "Espécie" : "Raça"}:</strong>{" "}
                {sheet.characterDetails.species || "—"}
              </span>
              <span>
                <strong>Antecedente:</strong>{" "}
                {sheet.characterDetails.background || "—"}
              </span>
              <span>
                <strong>Classes:</strong>{" "}
                {sheet.characterDetails.classes
                  .map((c) => `${c.name}${c.subclass ? ` (${c.subclass})` : ""} ${c.level}`)
                  .join(" / ") || "—"}
              </span>
            </div>

            <div className="sgi-num flex flex-wrap gap-2.5 text-[11px] text-[var(--sgi-muted)]">
              <span>PC: {sheet.characterDetails.currency.cp}</span>
              <span>PP: {sheet.characterDetails.currency.sp}</span>
              <span>PE: {sheet.characterDetails.currency.ep}</span>
              <span>PO: {sheet.characterDetails.currency.gp}</span>
              <span>PL: {sheet.characterDetails.currency.pp}</span>
            </div>

            {sheet.characterDetails.inventory.length > 0 && (
              <div className="space-y-1">
                <div className="font-semibold">Inventário</div>
                <ul className="list-inside list-disc space-y-0.5 text-[var(--sgi-muted)]">
                  {sheet.characterDetails.inventory.map((it) => (
                    <li key={it.id}>
                      {it.quantity}× {it.name}
                      {it.equipped ? " [Equipado]" : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </CollapsibleSection>
      )}

      {/* Bloco 11: Notas e Regras do Conjunto */}
      {mode === "full" && (
        <div className="space-y-2 text-xs">
          {sheet.description && (
            <div className="rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-2.5">
              <div className="mb-1 font-semibold text-[var(--sgi-text)]">
                Descrição
              </div>
              <p className="whitespace-pre-line text-[var(--sgi-muted)]">
                {sheet.description}
              </p>
            </div>
          )}

          {sheet.notes.public && (
            <div className="rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-2.5">
              <div className="mb-1 font-semibold text-[var(--sgi-text)]">
                Notas Públicas
              </div>
              <p className="whitespace-pre-line text-[var(--sgi-muted)]">
                {sheet.notes.public}
              </p>
            </div>
          )}

          {viewerRole === "GM" && sheet.notes.gm && (
            <div className="rounded-lg border border-[var(--sgi-amber)]/45 border-l-4 border-l-[var(--sgi-amber)] bg-[var(--sgi-surface)] p-2.5">
              <div className="mb-1 flex items-center gap-1 font-semibold text-[var(--sgi-amber)]">
                <EyeOff className="h-3.5 w-3.5" /> Notas Privadas do Mestre
              </div>
              <p className="whitespace-pre-line text-[var(--sgi-text)] opacity-90">
                {sheet.notes.gm}
              </p>
            </div>
          )}

          <CollapsibleSection
            title={`Diferenças do conjunto de regras (${sheet.ruleset})`}
            defaultOpen={false}
          >
            <ul className="list-inside list-disc space-y-1 text-[11px] text-[var(--sgi-muted)]">
              {getRulesetNotes(sheet.ruleset).map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </CollapsibleSection>
        </div>
      )}
    </div>
  );
}
