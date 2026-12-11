import { EyeOff, Heart, Shield, Sparkles } from "lucide-react";
import type { PublicTokenProjection } from "@/domain/entities/tokenInstance";
import { CREATURE_TYPE_LABELS_PT, SIZE_LABELS_PT } from "@/domain/rules/dnd5eRules";
import { CreatureStatBlock } from "./CreatureStatBlock";
import { Badge } from "../common/UiPrimitives";

const CATEGORY_LABEL_PT: Record<PublicTokenProjection["category"], string> = {
  monster: "Monstro",
  npc: "NPC",
  character: "Personagem",
};

export function PlayerPublicSheetView({
  projection,
  rollMode = "normal",
}: {
  projection: PublicTokenProjection;
  rollMode?: "normal" | "advantage" | "disadvantage";
}) {
  const vis = projection.visibility;

  if (vis.publicFullSheet && projection.fullSheetSnapshot) {
    const fullSheet = projection.fullSheetSnapshot;
    const sanitizedSheet = {
      ...fullSheet,
      notes: {
        public: fullSheet.notes?.public ?? "",
        gm: "",
      },
    };
    return (
      <div className="space-y-2">
        {(projection.armorClass !== undefined ||
          projection.hpRatio !== undefined ||
          projection.conditions.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] px-3 py-1.5 text-xs">
            {projection.armorClass !== undefined && (
              <span className="sgi-num inline-flex items-center gap-1 font-bold text-[var(--sgi-cobalt)]">
                <Shield className="h-3.5 w-3.5" /> CA {projection.armorClass}
              </span>
            )}
            {projection.currentHp !== undefined && projection.maxHp !== undefined ? (
              <span className="sgi-num inline-flex items-center gap-1 font-bold text-[var(--sgi-crimson-ink)]">
                <Heart className="h-3.5 w-3.5" /> {projection.currentHp}/{projection.maxHp}
                {projection.tempHp ? ` (+${projection.tempHp})` : ""}
              </span>
            ) : (
              projection.hpRatio !== undefined && (
                <span className="sgi-num inline-flex items-center gap-1 font-semibold text-[var(--sgi-text)]">
                  <Heart className="h-3.5 w-3.5 text-[var(--sgi-crimson)]" />
                  {Math.round(projection.hpRatio * 100)}%
                </span>
              )
            )}
            {projection.concentrating && (
              <Badge variant="warning">
                <Sparkles className="h-3 w-3" /> Concentrando
              </Badge>
            )}
            {projection.conditions.map((c) => (
              <span
                key={c.id}
                style={{ backgroundColor: c.color }}
                className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
              >
                {c.name}
              </span>
            ))}
          </div>
        )}
        <CreatureStatBlock
          sheet={sanitizedSheet}
          viewerRole="PLAYER"
          defaultMode="full"
          rollMode={rollMode}
          rollVisibility="public"
          canEdit={false}
        />
      </div>
    );
  }

  if (vis.publicSummarySheet && projection.summarySnapshot) {
    const sum = projection.summarySnapshot;
    const sizePt = SIZE_LABELS_PT[sum.size] ?? sum.size;
    const typePt =
      CREATURE_TYPE_LABELS_PT[sum.creatureType.toUpperCase()] ?? sum.creatureType;

    return (
      <div className="space-y-3 rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-3 text-xs">
        <div className="border-b-2 border-[var(--sgi-crimson)]/60 pb-2">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-extrabold tracking-tight text-[var(--sgi-crimson-ink)]">
              {sum.name}
            </h2>
            <Badge variant={projection.category}>
              {CATEGORY_LABEL_PT[projection.category]}
            </Badge>
          </div>
          <div className="text-[11px] italic text-[var(--sgi-muted)]">
            {typePt} {sizePt} • ND/Nível {sum.challengeRating}
          </div>
        </div>

        <div className="flex flex-wrap gap-3 text-[var(--sgi-text)]">
          {projection.armorClass !== undefined && (
            <div className="sgi-num">
              <strong className="text-[var(--sgi-crimson-ink)]">CA:</strong>{" "}
              {projection.armorClass}
            </div>
          )}
          <div>
            <strong className="text-[var(--sgi-crimson-ink)]">Deslocamento:</strong>{" "}
            {sum.speedSummary}
          </div>
          {projection.currentHp !== undefined && projection.maxHp !== undefined ? (
            <div className="sgi-num">
              <strong className="text-[var(--sgi-crimson-ink)]">PV:</strong>{" "}
              {projection.currentHp}/{projection.maxHp}
              {projection.tempHp ? ` (+${projection.tempHp} Temp)` : ""}
            </div>
          ) : projection.hpRatio !== undefined ? (
            <div className="sgi-num">
              <strong className="text-[var(--sgi-crimson-ink)]">Saúde:</strong>{" "}
              {Math.round(projection.hpRatio * 100)}%
            </div>
          ) : null}
        </div>

        {projection.conditions.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {projection.conditions.map((c) => (
              <span
                key={c.id}
                style={{ backgroundColor: c.color }}
                className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
              >
                {c.name}
              </span>
            ))}
          </div>
        )}

        {sum.description && (
          <p className="whitespace-pre-line leading-relaxed text-[var(--sgi-text)]">
            {sum.description}
          </p>
        )}

        {sum.publicNotes && (
          <div className="rounded-md border border-[var(--sgi-border)] bg-[var(--sgi-inset)] p-2">
            <div className="font-semibold text-[var(--sgi-text)]">Notas Públicas</div>
            <p className="mt-0.5 whitespace-pre-line text-[var(--sgi-muted)]">
              {sum.publicNotes}
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-6 text-center text-xs text-[var(--sgi-muted)]">
      <EyeOff className="mx-auto mb-2 h-6 w-6 opacity-60" />
      <div className="font-semibold text-[var(--sgi-text)]">
        Ficha restrita ao Mestre
      </div>
      <p className="mt-1">
        Os detalhes desta criatura não foram liberados para os jogadores.
      </p>
    </div>
  );
}
