import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  HardDriveDownload,
  Upload,
} from "lucide-react";
import {
  exportFullBackupToJson,
  exportSheetsBatchToJson,
  downloadJsonFile,
} from "@/features/import-export/jsonExporter";
import {
  previewJsonImport,
  resolveImportSheets,
  type DuplicateResolution,
  type ImportCommitReport,
  type ImportPreviewResult,
} from "@/features/import-export/jsonImporter";
import { storageProvider } from "@/integrations/storage/dexieRepository";
import { useBestiaryStore } from "@/stores/useBestiaryStore";
import { cn } from "@/utils/cn";
import { Badge } from "../common/UiPrimitives";

const CATEGORY_LABEL_PT: Record<"monster" | "npc" | "character", string> = {
  monster: "Monstro",
  npc: "NPC",
  character: "Personagem",
};

export function ImportExportPanel() {
  const sheets = useBestiaryStore((s) => s.sheets);
  const settings = useBestiaryStore((s) => s.settings);
  const refreshLibrary = useBestiaryStore((s) => s.refreshLibrary);
  const updateSettings = useBestiaryStore((s) => s.updateSettings);
  const showToast = useBestiaryStore((s) => s.showToast);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawJson, setRawJson] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [restoreSettings, setRestoreSettings] = useState(true);
  const [restoreMappings, setRestoreMappings] = useState(true);
  const [report, setReport] = useState<ImportCommitReport | null>(null);
  const [importing, setImporting] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);

  const analyzeText = (text: string) => {
    setParseError(null);
    setReport(null);
    if (!text.trim()) {
      setParseError("Cole ou selecione um arquivo JSON antes de analisar.");
      setPreview(null);
      return;
    }
    try {
      const res = previewJsonImport(text, sheets);
      setPreview(res);
    } catch (err) {
      setPreview(null);
      setParseError(
        err instanceof Error ? err.message : "Erro ao interpretar arquivo JSON.",
      );
    }
  };

  const readJsonFile = async (file: File) => {
    try {
      const text = await file.text();
      setRawJson(text);
      analyzeText(text);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : "Não foi possível ler o arquivo.",
      );
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await readJsonFile(file);
    e.target.value = "";
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await readJsonFile(file);
  };

  const setItemResolution = (index: number, resolution: DuplicateResolution) => {
    setPreview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((it) =>
          it.index === index ? { ...it, resolution } : it,
        ),
      };
    });
  };

  const applyAllDuplicates = (resolution: DuplicateResolution) => {
    setPreview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((it) =>
          it.duplicateOfId ? { ...it, resolution } : it,
        ),
      };
    });
  };

  const handleCommitImport = async () => {
    if (!preview) return;
    setImporting(true);
    try {
      const { sheetsToSave, report: baseReport } = resolveImportSheets(preview.items);
      if (sheetsToSave.length > 0) {
        await storageProvider.library.saveSheetsBulk(sheetsToSave);
      }

      let settingsRestored = false;
      if (restoreSettings && preview.settings) {
        await updateSettings(preview.settings);
        settingsRestored = true;
      }

      let mappingsRestored = 0;
      if (restoreMappings && preview.imageMappings?.length) {
        for (const mapping of preview.imageMappings) {
          if (mapping && typeof mapping.signature === "string" && mapping.templateId) {
            await storageProvider.mappings.saveMapping(mapping);
            mappingsRestored++;
          }
        }
      }

      await refreshLibrary();

      const fullReport: ImportCommitReport = {
        ...baseReport,
        failed: preview.errors.length,
        settingsRestored,
        mappingsRestored,
      };
      setReport(fullReport);
      setPreview(null);
      setRawJson("");
      showToast(
        `Importação concluída: ${baseReport.importedNew + baseReport.replaced + baseReport.copied} ficha(s) salvas.`,
        "success",
      );
    } finally {
      setImporting(false);
    }
  };

  const handleExportBackup = async () => {
    const mappings = await storageProvider.mappings.listMappings();
    const json = exportFullBackupToJson({
      sheets,
      imageMappings: mappings,
      settings,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJsonFile(`sgi-bestiary-backup-${stamp}.json`, json);
    showToast("Backup completo exportado com sucesso.", "success");
  };

  const hasDuplicates = preview?.items.some((i) => Boolean(i.duplicateOfId)) ?? false;

  return (
    <div className="space-y-3 text-xs">
      {/* Seção Exportação */}
      <div className="rounded-lg border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-3">
        <div className="flex items-center gap-1.5 font-bold text-[var(--sgi-text)]">
          <HardDriveDownload className="h-4 w-4 text-[var(--sgi-amber)]" />
          <span>Exportar Biblioteca & Backup</span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-[var(--sgi-muted)]">
          Exporte todas as{" "}
          <span className="sgi-num font-semibold text-[var(--sgi-text)]">
            {sheets.length}
          </span>{" "}
          fichas em formato JSON canônico SGI Bestiary (v1.0.0) com preservação
          integral de atributos, habilidades e mapeamentos.
        </p>

        <div className="mt-2.5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={sheets.length === 0}
            onClick={() => {
              downloadJsonFile(
                `sgi-biblioteca-${sheets.length}-fichas.json`,
                exportSheetsBatchToJson(sheets),
              );
              showToast(`${sheets.length} ficha(s) exportadas.`, "success");
            }}
            className="sgi-btn-press sgi-num inline-flex items-center gap-1.5 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar Biblioteca ({sheets.length})
          </button>

          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="sgi-btn-press inline-flex items-center gap-1.5 rounded-md bg-[#B87C22] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9F6A1A]"
          >
            <FileJson className="h-3.5 w-3.5" />
            Backup Completo (+ Configurações)
          </button>
        </div>
      </div>

      {/* Seção Importação (com Drag & Drop) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!draggingFile) setDraggingFile(true);
        }}
        onDragLeave={() => setDraggingFile(false)}
        onDrop={(e) => void handleDrop(e)}
        className={cn(
          "rounded-lg border p-3 transition-colors",
          draggingFile
            ? "border-[var(--sgi-crimson)] bg-[var(--sgi-surface-elevated)]"
            : "border-[var(--sgi-border)] bg-[var(--sgi-surface)]",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-bold text-[var(--sgi-text)]">
            <Upload className="h-4 w-4 text-[var(--sgi-emerald)]" />
            <span>Importar JSON</span>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
          >
            <Upload className="h-3 w-3" /> Selecionar Arquivo .json
          </button>
        </div>

        <p className="mt-1 text-[11px] leading-relaxed text-[var(--sgi-muted)]">
          Arraste um arquivo <code className="sgi-num">.json</code> ou cole abaixo.
          Aceita ficha única, lista de fichas, pacote de backup SGI ou JSON externo
          de D&amp;D 5e (Open5e / formato tabular). Limite de segurança: 10 MB.
        </p>

        <textarea
          rows={5}
          value={rawJson}
          onChange={(e) => setRawJson(e.target.value)}
          placeholder='Cole aqui o conteúdo JSON (ex: { "name": "Goblin", "armorClass": { "value": 15 }, ... })'
          className="sgi-num mt-2 w-full rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] p-2 text-[11px] text-[var(--sgi-text)] placeholder:text-[var(--sgi-muted)] focus:border-[var(--sgi-crimson)] focus:outline-none"
        />

        <div className="mt-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => analyzeText(rawJson)}
            className="sgi-btn-press rounded-md bg-[var(--sgi-emerald)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            Analisar & Pré-visualizar
          </button>

          {rawJson && (
            <button
              type="button"
              onClick={() => {
                setRawJson("");
                setPreview(null);
                setParseError(null);
              }}
              className="text-[11px] text-[var(--sgi-muted)] underline hover:text-[var(--sgi-text)]"
            >
              Limpar texto
            </button>
          )}
        </div>

        {parseError && (
          <div
            role="alert"
            className="mt-2.5 flex items-start gap-2 rounded-md border border-[var(--sgi-crimson)]/45 bg-[var(--sgi-crimson)]/12 p-2 text-[var(--sgi-crimson-ink)]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}
      </div>

      {/* Pré-visualização antes de confirmar */}
      {preview && (
        <div className="space-y-2.5 rounded-lg border border-[var(--sgi-amber)]/50 bg-[var(--sgi-surface-elevated)] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="sgi-num font-bold text-[var(--sgi-text)]">
              Pré-visualização: {preview.items.length} válida(s)
              {preview.errors.length > 0 && (
                <span className="ml-1.5 text-[var(--sgi-crimson-ink)]">
                  • {preview.errors.length} com erro
                </span>
              )}
            </div>
            <Badge variant="accent">Formato: {preview.format}</Badge>
          </div>

          {hasDuplicates && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-md border border-[var(--sgi-amber)]/40 bg-[var(--sgi-inset)] px-2.5 py-1.5 text-[11px]">
              <span className="font-semibold text-[var(--sgi-amber)]">
                Duplicadas detectadas: aplicar a todas:
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => applyAllDuplicates("copy")}
                  className="sgi-btn-press rounded border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-1.5 py-0.5 text-[var(--sgi-text)] hover:bg-[var(--sgi-surface-elevated)]"
                >
                  Criar Cópia
                </button>
                <button
                  type="button"
                  onClick={() => applyAllDuplicates("replace")}
                  className="sgi-btn-press rounded border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-1.5 py-0.5 text-[var(--sgi-text)] hover:bg-[var(--sgi-surface-elevated)]"
                >
                  Substituir
                </button>
                <button
                  type="button"
                  onClick={() => applyAllDuplicates("skip")}
                  className="sgi-btn-press rounded border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-1.5 py-0.5 text-[var(--sgi-text)] hover:bg-[var(--sgi-surface-elevated)]"
                >
                  Ignorar
                </button>
              </div>
            </div>
          )}

          {preview.items.length > 0 && (
            <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
              {preview.items.map((item) => (
                <div
                  key={`${item.index}-${item.sheet.id}`}
                  className="rounded-md border border-[var(--sgi-border)] bg-[var(--sgi-surface)] p-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate font-semibold text-[var(--sgi-text)]">
                        {item.sheet.name}
                      </span>
                      <Badge variant={item.sheet.kind}>
                        {CATEGORY_LABEL_PT[item.sheet.kind]}
                      </Badge>
                      {item.duplicateOfId ? (
                        <Badge variant="warning">
                          {item.duplicateReason === "id-match"
                            ? "ID existente"
                            : "Nome/Cat. existente"}
                        </Badge>
                      ) : (
                        <Badge variant="success">Nova</Badge>
                      )}
                    </div>

                    {item.duplicateOfId && (
                      <select
                        value={item.resolution}
                        onChange={(e) =>
                          setItemResolution(
                            item.index,
                            e.target.value as DuplicateResolution,
                          )
                        }
                        aria-label={`Resolução para ${item.sheet.name}`}
                        className="rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-1.5 py-0.5 text-[11px] text-[var(--sgi-text)] focus:border-[var(--sgi-crimson)] focus:outline-none"
                      >
                        <option value="copy">Importar como cópia</option>
                        <option value="replace">Substituir existente</option>
                        <option value="skip">Ignorar</option>
                      </select>
                    )}
                  </div>

                  {item.warnings.length > 0 && (
                    <div className="mt-1 text-[10px] text-[var(--sgi-amber)]">
                      {item.warnings.join(" • ")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {preview.errors.length > 0 && (
            <div className="space-y-1 rounded-md border border-[var(--sgi-crimson)]/45 bg-[var(--sgi-crimson)]/10 p-2 text-[11px] text-[var(--sgi-crimson-ink)]">
              <div className="font-semibold">Registros inválidos:</div>
              {preview.errors.map((err) => (
                <div key={err.index}>
                  Registro #{err.index + 1}: {err.reason}
                </div>
              ))}
            </div>
          )}

          {(preview.settings || (preview.imageMappings?.length ?? 0) > 0) && (
            <div className="space-y-1 border-t border-[var(--sgi-border)] pt-2 text-[11px] text-[var(--sgi-text)]">
              {preview.settings && (
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={restoreSettings}
                    onChange={(e) => setRestoreSettings(e.target.checked)}
                    className="accent-[var(--sgi-crimson)]"
                  />
                  <span>Restaurar configurações de interface e HUD deste backup</span>
                </label>
              )}
              {(preview.imageMappings?.length ?? 0) > 0 && (
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={restoreMappings}
                    onChange={(e) => setRestoreMappings(e.target.checked)}
                    className="accent-[var(--sgi-crimson)]"
                  />
                  <span>
                    Restaurar {preview.imageMappings?.length} mapeamento(s) de
                    reconhecimento de imagem
                  </span>
                </label>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="sgi-btn-press rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface)] px-3 py-1 text-xs font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={importing || (preview.items.length === 0 && !preview.settings)}
              onClick={() => void handleCommitImport()}
              className="sgi-btn-press sgi-num rounded-md bg-[var(--sgi-emerald)] px-3 py-1 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {importing
                ? "Importando..."
                : `Confirmar Importação (${preview.items.length})`}
            </button>
          </div>
        </div>
      )}

      {/* Relatório final pós-importação */}
      {report && (
        <div className="rounded-lg border border-[#24875E]/50 bg-[#2FA877]/12 p-3 text-[var(--sgi-text)]">
          <div className="flex items-center gap-1.5 font-bold text-[var(--sgi-emerald)]">
            <CheckCircle2 className="h-4 w-4" />
            <span>Relatório de Importação</span>
          </div>
          <div className="sgi-num mt-1 grid grid-cols-2 gap-1 text-[11px] sm:grid-cols-4">
            <span>Novas: {report.importedNew}</span>
            <span>Substituídas: {report.replaced}</span>
            <span>Cópias: {report.copied}</span>
            <span>Ignoradas: {report.skipped}</span>
          </div>
          {(report.failed > 0 || report.settingsRestored || report.mappingsRestored > 0) && (
            <div className="mt-1 text-[11px] text-[var(--sgi-muted)]">
              {report.failed > 0 && `Falhas: ${report.failed}. `}
              {report.settingsRestored && "Configurações restauradas. "}
              {report.mappingsRestored > 0 &&
                `${report.mappingsRestored} mapeamento(s) restaurado(s).`}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
