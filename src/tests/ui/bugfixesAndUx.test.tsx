import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DiceRollerBar } from "@/components/common/DiceRollerBar";
import { ImagePickerField } from "@/components/common/ImagePickerField";
import { subscribeRollEvents } from "@/integrations/dice/diceService";
import { CommaListInput } from "@/components/common/UiPrimitives";
import { LibraryPanel } from "@/components/library/LibraryPanel";
import { CreatureStatBlock } from "@/components/sheets/CreatureStatBlock";
import { createEmptySheet } from "@/domain/schemas/sheetSchema";
import { createTokenInstanceFromSheet } from "@/services/instanceService";
import { SEED_SHEETS } from "@/integrations/storage/seedData";
import { storageProvider } from "@/integrations/storage/dexieRepository";
import { useBestiaryStore } from "@/stores/useBestiaryStore";

describe("Correções de bugs e melhorias de UX", () => {
  beforeEach(async () => {
    await storageProvider.instances.deleteInstancesByScene("local-sandbox");
    const encs = await storageProvider.encounters.listEncountersByScene(
      "local-sandbox",
    );
    for (const e of encs) {
      await storageProvider.encounters.deleteEncounter(e.id);
    }
    useBestiaryStore.setState({
      initialized: true,
      sceneId: "local-sandbox",
      role: "GM",
      sheets: SEED_SHEETS,
      instances: [],
      encounters: [],
      activeEncounterId: null,
      rollLog: [],
    });
  });

  it("não duplica Percepção passiva quando senses já contém o termo e sincroniza defaultMode", () => {
    const base = createEmptySheet("monster", "dnd5e-2014");
    const sheet = {
      ...base,
      name: "Vigia Noturno",
      senses: ["Visão no escuro 18 m", "Percepção passiva 10"],
    };

    const { rerender } = render(
      <CreatureStatBlock sheet={sheet} defaultMode="compact" canEdit={false} />,
    );

    const matches = screen.getAllByText(/Percepção passiva 10/i);
    expect(matches).toHaveLength(1);
    expect(screen.queryByText("Descrição")).not.toBeInTheDocument();

    rerender(
      <CreatureStatBlock
        sheet={{ ...sheet, description: "Descrição completa visível" }}
        defaultMode="full"
        canEdit={false}
      />,
    );
    expect(screen.getByText("Descrição completa visível")).toBeInTheDocument();
  });

  it("ImagePickerField permite digitação incremental de URL e mostra erro inline sem window.alert", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    const user = userEvent.setup();

    function Wrapper() {
      const [val, setVal] = useState<string | null>(null);
      return (
        <ImagePickerField
          label="Token Teste"
          value={val}
          onChange={(next) => setVal(typeof next === "string" ? next : next?.url ?? null)}
        />
      );
    }

    render(<Wrapper />);
    const urlInput = screen.getByLabelText("Token Teste") as HTMLInputElement;
    await user.type(urlInput, "https://exemplo.com/goblin.png");
    expect(urlInput.value).toBe("https://exemplo.com/goblin.png");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // Test oversized file rejection via inline alert without window.alert
    const bigFile = new File(
      [new Uint8Array(2 * 1024 * 1024 + 128)],
      "huge.png",
      { type: "image/png" },
    );
    const fileInput = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [bigFile] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/excede 2 MB/i);
    expect(alertSpy).not.toHaveBeenCalled();
    alertSpy.mockRestore();
  });

  it("DiceRollerBar exibe erro inline em fórmula inválida e executa dado rápido com 1 clique", async () => {
    const user = userEvent.setup();
    const unsub = subscribeRollEvents((entry) => {
      useBestiaryStore.setState((s) => ({
        rollLog: [entry, ...s.rollLog],
      }));
    });
    try {
      render(
        <DiceRollerBar
          rollMode="normal"
          onChangeMode={() => {}}
          rollVisibility="public"
          onChangeVisibility={() => {}}
        />,
      );

      const exprInput = screen.getByLabelText("Expressão de dados");
      await user.clear(exprInput);
      await user.type(exprInput, "invalida");
      await user.click(screen.getByRole("button", { name: "Rolar" }));
      expect(screen.getByRole("alert")).toHaveTextContent(/Fórmula inválida/i);

      // Clicar em d20 limpa erro e registra rolagem 1d20
      await user.click(screen.getByRole("button", { name: "d20" }));
      await waitFor(() => {
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        const log = useBestiaryStore.getState().rollLog;
        expect(log.length).toBeGreaterThanOrEqual(1);
        expect(log[0].result.expression).toBe("1d20");
      });
    } finally {
      unsub();
    }
  });

  it("CommaListInput preserva vírgulas e espaços intermediários durante digitação", async () => {
    const user = userEvent.setup();
    function Wrapper() {
      const [items, setItems] = useState<string[]>(["fogo"]);
      return (
        <CommaListInput
          ariaLabel="Resistências teste"
          value={items}
          onChange={setItems}
        />
      );
    }

    render(<Wrapper />);
    const input = screen.getByLabelText("Resistências teste") as HTMLInputElement;
    await user.type(input, ", gelo");
    expect(input.value).toBe("fogo, gelo");
  });

  it("useBestiaryStore limita consumeResource a maxUses e mantém iniciativa ao pausar/recuar turno", async () => {
    const dragonBase = createEmptySheet("monster", "dnd5e-2014");
    const dragon = {
      ...dragonBase,
      id: "test-dragon-clamp",
      name: "Dragão Jovem",
      actions: [
        {
          id: "breath-1",
          name: "Sopro",
          description: "Cone",
          maxUses: 2,
        },
      ],
    };
    const inst = createTokenInstanceFromSheet({
      sheet: dragon,
      boundItemId: "tok-dragon-1",
      sceneId: "local-sandbox",
    });

    await storageProvider.instances.saveInstance(inst);
    useBestiaryStore.setState({
      sheets: [dragon],
      instances: [inst],
    });

    await useBestiaryStore.getState().consumeResource("tok-dragon-1", "breath-1", 5);
    const updatedInst = useBestiaryStore
      .getState()
      .instances.find((i) => i.boundItemId === "tok-dragon-1")!;
    expect(updatedInst.consumedResources["breath-1"]).toBe(2);

    await useBestiaryStore.getState().createEncounter("Teste Pausa", ["tok-dragon-1"]);
    await useBestiaryStore.getState().setInstanceInitiative("tok-dragon-1", 17);
    await useBestiaryStore.getState().startCombat();
    await useBestiaryStore.getState().toggleCombatPaused();

    const pausedEnc = useBestiaryStore.getState().encounters[0];
    expect(pausedEnc.active).toBe(false);
    expect(pausedEnc.participants[0].initiative).toBe(17);

    await useBestiaryStore.getState().toggleCombatPaused();
    await useBestiaryStore.getState().previousTurn();
    expect(useBestiaryStore.getState().encounters[0].active).toBe(true);
  });

  it("LibraryPanel oferece botão Limpar filtros quando busca não encontra resultados", async () => {
    const user = userEvent.setup();
    render(<LibraryPanel rollMode="normal" rollVisibility="public" />);

    const search = screen.getByPlaceholderText(/Buscar nome/i);
    await user.type(search, "criatura-que-nao-existe-xyz");
    expect(
      screen.getByText("Nenhuma ficha encontrada com os filtros atuais."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(screen.getByText("Goblin")).toBeInTheDocument();
  });
});
