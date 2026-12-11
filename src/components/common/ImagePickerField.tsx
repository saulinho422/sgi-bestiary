import { useEffect, useState } from "react";
import { FolderOpen, Image as ImageIcon, Trash2, Upload } from "lucide-react";
import type { ImageReference } from "@/domain/entities/sheet";
import { isSafeImageUrl } from "@/domain/schemas/sheetSchema";
import { isObrAvailable, pickImageFromObrAssets } from "@/integrations/owlbear/obrBridge";
import { resolveMediaAssetUrl } from "@/utils/assetUrls";

export function getImageUrlFromRef(ref: ImageReference | undefined): string | null {
  if (!ref) return null;
  if (typeof ref === "string") return ref;
  return ref.url ?? null;
}

export function getResolvedImageSrcFromRef(ref: ImageReference | undefined): string | null {
  const raw = getImageUrlFromRef(ref);
  if (!raw) return null;
  return resolveMediaAssetUrl(raw);
}

export function ImagePickerField({
  label,
  value,
  searchHint,
  onChange,
}: {
  label: string;
  value: ImageReference | undefined;
  searchHint?: string;
  onChange: (next: ImageReference) => void;
}) {
  const previewUrl = getResolvedImageSrcFromRef(value);
  const urlString = typeof value === "string" ? value : value?.url ?? "";
  const externalDraft = urlString.startsWith("data:") ? "" : urlString;

  const [urlDraft, setUrlDraft] = useState(externalDraft);
  const [focused, setFocused] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!focused) {
      setUrlDraft(externalDraft);
      setErrorMsg(null);
    }
  }, [externalDraft, focused]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg(
        "Arquivo excede 2 MB. Use uma imagem menor, Assets do Owlbear ou URL HTTPS.",
      );
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (isSafeImageUrl(result)) {
        setUrlDraft("");
        onChange({
          url: result,
          name: file.name,
          mime: file.type || "image/png",
        });
      } else {
        setErrorMsg("Formato de imagem inválido ou não suportado.");
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePickObr = async () => {
    setErrorMsg(null);
    const asset = await pickImageFromObrAssets(searchHint);
    if (asset) {
      setUrlDraft(asset.url);
      onChange(asset);
    }
  };

  return (
    <div className="space-y-1.5">
      <label className="block text-[11px] font-semibold text-[var(--sgi-muted)]">
        {label}
      </label>
      <div className="flex items-center gap-2.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)]">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={label}
              className="h-full w-full object-cover"
            />
          ) : (
            <ImageIcon className="h-5 w-5 text-[var(--sgi-muted)] opacity-60" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <input
            type="url"
            value={urlDraft}
            aria-label={label}
            placeholder={
              urlString.startsWith("data:")
                ? "Imagem embutida (ou cole URL HTTPS)"
                : "https://... (CORS habilitado)"
            }
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => {
              const raw = e.target.value;
              const trimmed = raw.trim();
              setUrlDraft(raw);
              if (!trimmed) {
                setErrorMsg(null);
                onChange(null);
                return;
              }
              if (isSafeImageUrl(trimmed)) {
                setErrorMsg(null);
                onChange(trimmed);
              } else {
                setErrorMsg("Informe uma URL http(s) ou caminho relativo válido.");
              }
            }}
            className="w-full rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-inset)] px-2 py-1 text-xs text-[var(--sgi-text)] placeholder:text-[var(--sgi-muted)] focus:border-[var(--sgi-crimson)] focus:outline-none"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {isObrAvailable() && (
              <button
                type="button"
                onClick={handlePickObr}
                className="sgi-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--sgi-amber)]/45 bg-[var(--sgi-amber)]/12 px-2 py-0.5 text-[11px] font-medium text-[var(--sgi-amber)] hover:bg-[var(--sgi-amber)]/20"
              >
                <FolderOpen className="h-3 w-3" />
                Owlbear Assets
              </button>
            )}
            <label className="sgi-btn-press inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--sgi-border-strong)] bg-[var(--sgi-surface-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--sgi-text)] hover:bg-[var(--sgi-inset)]">
              <Upload className="h-3 w-3" />
              Arquivo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
            {previewUrl && (
              <button
                type="button"
                onClick={() => {
                  setUrlDraft("");
                  setErrorMsg(null);
                  onChange(null);
                }}
                className="sgi-btn-press inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[var(--sgi-crimson-ink)] hover:bg-[var(--sgi-crimson)]/12"
              >
                <Trash2 className="h-3 w-3" /> Limpar
              </button>
            )}
          </div>
          {errorMsg && (
            <p
              role="alert"
              className="text-[11px] font-medium text-[var(--sgi-crimson-ink)]"
            >
              {errorMsg}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
