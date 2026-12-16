// @vitest-environment jsdom
import Alea from "alea";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ADVENTURE_THEMES } from "@/data/adventure-sites";
import { TREASURE_FORMS } from "@/data/magic-item-references";
import { generatedMarkerNote } from "@/data/marker-localization";
import { DEITY_NAMES, FAITH_MOTIFS, TREASURE_EPITHETS } from "@/data/realm-heritage";
import { setGenerationLanguage } from "@/services/generation-language";
import { emptyWorldSpaces, isWorldSpaces, WorldSpaceStore } from "@/services/world-spaces/model";
import { generatedTemplate as gf, generatedText as gt } from "@/utils/generation-text";
import { getAdjective } from "@/utils/languageUtils";
import { type AdministrativeSnapshot, createCampaign, regenerateCampaignNpcs } from "./campaign-generator";
import { generateJapaneseName, generateJapanesePersonName } from "./japanese-names";
import { synchronizeHeritage } from "./realm-heritage";
import { generateRealmName, isDefaultRealmName } from "./realm-name";
import { synchronizeSpaceContent } from "./space-content";
import { generateUnderground } from "./underground";
import { generateUnderwater } from "./underwater";
import { createWorldItem, synchronizeItemLibrary } from "./world-items";

const snapshot: AdministrativeSnapshot = {
  states: [{ id: 1, name: "アルディア王国", government: "Monarchy", x: 10, y: 10 }],
  fiefs: [{ id: 1, stateId: 1, name: "セレリア領", x: 10, y: 10, neighbors: [] }],
  villages: [
    { id: 1, stateId: 1, fiefId: 1, name: "ルミエル", x: 10, y: 10, capital: true, port: true, population: 20 }
  ]
};
const surface = { columns: 32, rows: 24, heights: Array.from({ length: 768 }, (_, i) => (i % 32 < 9 ? 50 : 8)) };
function japanese(names: string[]) {
  expect(names.length).toBeGreaterThan(0);
  for (const name of names) {
    expect(name).toMatch(/[ァ-ヶ一-龯]/);
    expect(name).not.toMatch(/[A-Za-z가-힣]/);
  }
}
afterEach(() => {
  setGenerationLanguage("ko");
  vi.unstubAllGlobals();
});

describe("Japanese proper-name generation", () => {
  it("reproduces varied native names with an independent seeded stream", () => {
    const names = (seed: string) => {
      const random = Alea(seed);
      return Array.from({ length: 100 }, () => generateJapaneseName(random));
    };
    japanese(names("ja"));
    expect(names("ja")).toEqual(names("ja"));
    expect(names("ja")).not.toEqual(names("other"));
    expect(new Set(names("ja")).size).toBeGreaterThan(95);
    japanese(Array.from({ length: 100 }, (_, i) => generateJapanesePersonName(Alea(String(i)))));
    const random = vi.spyOn(Math, "random");
    expect(generateRealmName("realm", "ja")).toBe(generateRealmName("realm", "ja"));
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
    japanese([generateRealmName("realm", "ja")]);
    expect(isDefaultRealmName("新しいファンタジー惑星")).toBe(true);
    expect(isDefaultRealmName("私の世界")).toBe(false);
  });
  it("bypasses Latin namebase and adjective rules for cities, states, rivers and lakes", async () => {
    setGenerationLanguage("ja");
    vi.stubGlobal("pack", { cultures: [] });
    await import("./names-generator");
    const names = window.Names;
    japanese([names.getDefault(), names.getCulture(0), names.getCultureShort(0), names.getBase(12)]);
    expect(names.getState("アルディア", 0)).toBe("アルディア");
    expect(getAdjective("アルディア")).toBe("アルディア");
    await import("./states-generator");
    expect(window.States.getFullName({ name: "アルディア", formName: "Kingdom" } as never)).toBe("アルディア王国");
    expect(window.States.getFullName({ name: "ルミエル", formName: "Republic" } as never)).toBe("ルミエル共和国");
  });
  it("covers item, faith, deity and dungeon naming vocabulary and retains injected user names", () => {
    setGenerationLanguage("ja");
    japanese(
      [
        ...Object.values(TREASURE_FORMS),
        ...TREASURE_EPITHETS,
        ...DEITY_NAMES,
        ...FAITH_MOTIFS.map(m => m.name),
        ...ADVENTURE_THEMES.map(t => t.name)
      ].map(value => gt(value))
    );
    expect(gf("{name}의 보물", "Treasure of {name}", { name: "My custom name" })).toBe("My custom nameの宝物");
    expect(generatedMarkerNote({ name: "アルディア Lighthouse", legend: "" }).name).toBe("アルディア 灯台");
    expect(generatedMarkerNote({ name: "The ルミエル Hot Springs", legend: "" }).name).toBe("ルミエル 温泉");
  });
  it("generates NPCs, treasures, religions and items in Japanese without changing seeded mechanics", () => {
    setGenerationLanguage("en");
    const en = createCampaign(snapshot, "ja-campaign");
    const enItem = createWorldItem("ja", "item:1", "Custom English place");
    setGenerationLanguage("ja");
    const ja = createCampaign(snapshot, "ja-campaign");
    japanese(ja.npcs.flatMap(n => [n.role, n.appearance, n.personality, n.goal, n.secret]));
    japanese([
      ...ja.npcs.map(n => n.name),
      ...ja.units.map(u => u.name),
      ...ja.heritage!.treasures.map(i => i.name),
      ...ja.heritage!.religions.flatMap(r => [r.name, r.deityName])
    ]);
    expect(ja.npcs.map(n => [n.id, n.templateId, n.progression])).toEqual(
      en.npcs.map(n => [n.id, n.templateId, n.progression])
    );
    expect(ja.heritage!.treasures.map(i => [i.id, i.rarity, i.design])).toEqual(
      en.heritage!.treasures.map(i => [i.id, i.rarity, i.design])
    );
    expect(createCampaign(snapshot, "ja-campaign")).toEqual(ja);
    const jaItem = createWorldItem("ja", "item:1", "Custom English place");
    japanese([jaItem.name]);
    expect([jaItem.referenceId, jaItem.rarity, jaItem.category]).toEqual([
      enItem.referenceId,
      enItem.rarity,
      enItem.category
    ]);
  });
  it.each(["underwater", "tunnels", "hollow"] as const)(
    "generates Japanese %s city, resident, faction and item names with identical terrain",
    mode => {
      const generate = () =>
        mode === "underwater"
          ? generateUnderwater(emptyWorldSpaces(), "ja-space", surface)
          : generateUnderground(emptyWorldSpaces(), { seed: "ja-space", chambers: 12, mode, surface });
      setGenerationLanguage("en");
      const en = generate();
      setGenerationLanguage("ja");
      const ja = generate();
      japanese([
        ...ja.sites.map(s => s.name),
        ...ja.factions.map(f => f.name),
        ...ja.links.map(l => l.name),
        ...ja.content!.npcs.map(n => n.name),
        ...ja.content!.items.map(i => i.name)
      ]);
      expect(ja.underwater ?? ja.underground).toEqual(en.underwater ?? en.underground);
      expect(ja.content!.items.map(i => [i.id, i.rarity, i.effects.length])).toEqual(
        en.content!.items.map(i => [i.id, i.rarity, i.effects.length])
      );
      expect(isWorldSpaces(ja)).toBe(true);
    }
  );
  it("retains existing and edited identities when loading, synchronizing and changing language", () => {
    setGenerationLanguage("en");
    const world = createCampaign(snapshot, "preserve");
    synchronizeItemLibrary(world, []);
    const spaces = generateUnderwater(emptyWorldSpaces(), "preserve", surface);
    world.npcs[0].edited = true;
    world.npcs[0].name = "내가 만든 NPC";
    world.itemLibrary!.items[0].edited = true;
    world.itemLibrary!.items[0].name = "Custom sword";
    spaces.content!.npcs[0].name = "Manual sea NPC";
    spaces.content!.npcs[0].edited = true;
    const savedWorld = structuredClone(world),
      savedSpaces = structuredClone(spaces);
    setGenerationLanguage("ja");
    synchronizeHeritage(world, snapshot);
    synchronizeItemLibrary(world, []);
    synchronizeSpaceContent(spaces);
    expect(world).toEqual(savedWorld);
    expect(spaces).toEqual(savedSpaces);
    const store = new WorldSpaceStore();
    store.restore(JSON.parse(JSON.stringify(spaces)));
    expect(store.snapshot()).toEqual(savedSpaces);
    regenerateCampaignNpcs(world, snapshot, new Set(["village:1"]));
    expect(world.npcs.find(n => n.id === savedWorld.npcs[0].id)).toEqual(savedWorld.npcs[0]);
    japanese(world.npcs.filter(n => !n.edited).map(n => n.name));
  });
});
