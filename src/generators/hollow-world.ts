import Alea from "alea";
import { HOLLOW_REFERENCE_DEPTH } from "@/data/underground";
import { getGenerationLanguage } from "@/services/generation-language";
import type { UndergroundCell } from "@/types/underground";
import type { SpaceSite, SpaceSiteKind, WorldSpacesData } from "@/types/world-spaces";
import { generatedTemplate as gf, generatedText as gt } from "@/utils/generation-text";
import { inverseSurface, undergroundRoute } from "./inverse-surface";
import { spaceCityName, synchronizeSpaceContent } from "./space-content";
import type { UndergroundEntrance, UndergroundOptions } from "./underground";
import { prepareUndergroundWorld } from "./underground-world-data";

/** Gates at 85° N/S only when that polar region is actually present on the surface map. */
export function hollowPolarEntrances(bounds?: { north: number; south: number }): UndergroundEntrance[] {
  if (
    !bounds ||
    !Number.isFinite(bounds.north) ||
    !Number.isFinite(bounds.south) ||
    bounds.north > 90 ||
    bounds.south < -90 ||
    bounds.north <= bounds.south
  )
    return [];
  return [
    { name: "북극권 관문", latitude: 85 },
    { name: "남극권 관문", latitude: -85 }
  ]
    .filter(p => p.latitude <= bounds.north && p.latitude >= bounds.south)
    .map(p => ({ name: gt(p.name), x: 0.5, y: (bounds.north - p.latitude) / (bounds.north - bounds.south) }));
}

/** A single continuous inner landscape, not a stack of disconnected cave floors. */
export function generateHollowWorld(
  existing: WorldSpacesData,
  options: UndergroundOptions,
  entrances: UndergroundEntrance[]
): WorldSpacesData {
  if (!options.surface) throw new Error("공동 세계 생성에는 현재 지상 지형이 필요합니다.");
  const illumination = options.illumination || "luminous",
    entranceStyle = options.entranceStyle || "settlements";
  if (!["luminous", "dark"].includes(illumination) || !["settlements", "polar"].includes(entranceStyle))
    throw new Error("공동 세계의 광원과 출입구 설정을 확인하세요.");
  const candidates = entranceStyle === "polar" ? hollowPolarEntrances(options.latitudeBounds) : entrances;
  if (entranceStyle === "polar" && !candidates.length)
    throw new Error("현재 지상 지도에는 북위 85도 또는 남위 85도의 극지권이 포함되어 있지 않습니다.");
  const columns = 128,
    rows = 80,
    elevations = inverseSurface(options.surface, columns, rows);
  const rng = Alea(`${options.seed.trim()}:hollow-world`),
    phase = rng() * Math.PI * 2;
  const cells: UndergroundCell[] = elevations.map((height, i) =>
    height < 0
      ? 2
      : height > 1800
        ? 4
        : Math.sin((i % columns) * 0.085 + phase) * Math.cos(Math.floor(i / columns) * 0.11) > 0.15
          ? 5
          : 1
  );
  const { data, prefix, generation } = prepareUndergroundWorld(existing, "hollow");
  const point = (i: number) => ({ x: ((i % columns) + 0.5) / columns, y: (Math.floor(i / columns) + 0.5) / rows });
  const cell = (p: { x: number; y: number }) =>
    Math.min(rows - 1, Math.max(0, Math.floor(p.y * rows))) * columns +
    Math.min(columns - 1, Math.max(0, Math.floor(p.x * columns)));
  const add = (suffix: string, kind: SpaceSiteKind, i: number, name: string, factionId?: string): SpaceSite => {
    const population = kind === "city" ? 3000 + Math.floor(rng() * 60) * 100 : 0;
    const p = point(i),
      old = data.sites.find(
        s =>
          s.origin === "underground" &&
          s.edited &&
          s.id.endsWith(`:hollow:${suffix}`) &&
          (kind === "gateway" || (s.x === p.x && s.y === p.y))
      );
    if (old) return old;
    const site: SpaceSite = {
      id: `${prefix}hollow:${suffix}`,
      kind,
      space: "underground",
      name: gt(name),
      ...p,
      depth: HOLLOW_REFERENCE_DEPTH,
      radius: kind === "territory" ? 0.085 : 0.03,
      terrain: cells[i] === 2 ? "lake" : cells[i] === 4 ? "rock" : "plain",
      population,
      residents: kind === "city" ? gt("내부 세계 거주민") : "",
      notes: "",
      origin: "underground",
      edited: false,
      ...(factionId ? { factionId } : {})
    };
    data.sites.push(site);
    return site;
  };
  const allDry = cells.map((_, i) => i).filter(i => [1, 4, 5].includes(cells[i]));
  const interior = allDry.filter(
    i =>
      i % columns >= 5 &&
      i % columns < columns - 7 &&
      Math.floor(i / columns) >= 4 &&
      Math.floor(i / columns) < rows - 4
  );
  const dry = (interior.length >= Math.round(options.chambers / 3) ? interior : allDry).filter(
    i => entranceStyle !== "polar" || candidates.every(p => Math.hypot(point(i).x - p.x, point(i).y - p.y) >= 0.03)
  );
  const centers: number[] = [],
    settlements: SpaceSite[] = [];
  for (let n = 0; n < Math.round(options.chambers / 3) && centers.length < dry.length; n++) {
    let selected = -1,
      best = -Infinity;
    for (const i of dry) {
      if (centers.includes(i)) continue;
      const separation = centers.length
        ? Math.min(
            ...centers.map(c =>
              Math.hypot(
                ((i % columns) - (c % columns)) / columns,
                (Math.floor(i / columns) - Math.floor(c / columns)) / rows
              )
            )
          )
        : 0;
      const score = separation * 8 + (cells[i] === 1 ? 0.35 : 0) + rng() * 0.08;
      if (score > best) {
        best = score;
        selected = i;
      }
    }
    if (selected < 0) break;
    centers.push(selected);
    const faction = `ug-faction:${Math.min(2, Math.floor(((selected % columns) / columns) * 3))}`;
    const city = add(
      `city:${n}`,
      "city",
      selected,
      gf("내부 거주지 {number}", "Inner settlement {number}", { number: n + 1 }),
      faction
    );
    if (getGenerationLanguage() === "ja") city.name = spaceCityName(`${options.seed}:hollow:${n}`, "underground");
    settlements.push(city);
    add(
      `territory:${n}`,
      "territory",
      selected,
      gf("{name} 영역", "{name} Territory", { name: city.name }),
      city.factionId
    );
  }
  const connect = (a: SpaceSite, b: SpaceSite) => {
    const route = undergroundRoute(columns, rows, cell(a), cell(b), i =>
      cells[i] === 2 ? 12 : cells[i] === 4 ? 3 : cells[i] === 5 ? 2 : 1
    );
    if (route.length < 2) return;
    const transport = route.some(i => cells[i] === 2) ? "water" : "land",
      path = route.map(point);
    path[0] = { x: a.x, y: a.y };
    path[path.length - 1] = { x: b.x, y: b.y };
    data.links.push({
      id: `${prefix}hollow:route:${data.links.length}`,
      name: gt(transport === "water" ? "내부 육로·내해 항로" : "내부 육로"),
      from: a.id,
      to: b.id,
      origin: "underground",
      transport,
      path
    });
  };
  const reached = new Set<number>();
  if (settlements.length) reached.add(0);
  while (reached.size < settlements.length) {
    let a = 0,
      b = 0,
      best = Infinity;
    for (const i of reached)
      for (let j = 0; j < settlements.length; j++) {
        if (reached.has(j)) continue;
        const d = Math.hypot(settlements[i].x - settlements[j].x, settlements[i].y - settlements[j].y);
        if (d < best) {
          a = i;
          b = j;
          best = d;
        }
      }
    connect(settlements[a], settlements[b]);
    reached.add(b);
  }
  const chosen: UndergroundEntrance[] = [];
  const cities = [...entrances, ...data.sites.filter(s => s.kind === "city" && s.space !== "underwater")].filter(
    p => Number.isFinite(p.x) && Number.isFinite(p.y)
  );
  const gatewayRng = Alea(`${options.seed.trim()}:hollow-gateways`);
  for (const source of candidates) {
    if (
      !Number.isFinite(source.x) ||
      !Number.isFinite(source.y) ||
      source.x < 0 ||
      source.x > 1 ||
      source.y < 0 ||
      source.y > 1
    )
      continue;
    let entry: UndergroundEntrance | undefined;
    let best = Infinity;
    // Select a separate geographic site, never an icon offset from a settlement.
    // Polar gates keep their latitude; ordinary gates prefer nearby surface land.
    const positions =
      entranceStyle === "polar"
        ? [source, ...Array.from({ length: columns }, (_, x) => ({ x: (x + 0.5) / columns, y: source.y }))]
        : cells.map((_, i) => point(i));
    for (const p of positions) {
      const distance = Math.hypot(p.x - source.x, p.y - source.y);
      if (distance > 0.18 || p.x < 0.04 || p.x > 0.96) continue;
      if (entranceStyle !== "polar" && (p.y < 0.04 || p.y > 0.96)) continue;
      if (cities.some(c => Math.hypot(c.x - p.x, c.y - p.y) < 0.03)) continue;
      if (chosen.some(e => Math.hypot(e.x - p.x, e.y - p.y) < 0.14)) continue;
      const score =
        entranceStyle === "polar"
          ? distance
          : Math.abs(distance - 0.055) + (cells[cell(p)] === 2 ? 0 : 0.07) + gatewayRng() * 0.002;
      if (score < best) {
        best = score;
        entry = { ...p, name: source.name };
      }
    }
    if (!entry) continue;
    chosen.push(entry);
    if (chosen.length === 4) break;
  }
  for (const [n, entry] of chosen.entries()) {
    const i = cell(entry),
      below = add(
        `entry:${n}`,
        "gateway",
        i,
        entranceStyle === "polar"
          ? gf("{name} · 내부 출구", "{name} · Inner exit", { name: entry.name })
          : cells[i] === 2
            ? "내해 관문"
            : "내부 세계 관문"
      );
    if (!below.edited) {
      below.x = entry.x;
      below.y = entry.y;
    }
    // Use the same world coordinate on both sides; a sea exit is explicitly a gateway, not a city.
    let above = data.sites.find(s => s.origin === "underground" && s.edited && s.id.endsWith(`:hollow:surface:${n}`));
    if (!above) {
      above = {
        ...below,
        id: `${prefix}hollow:surface:${n}`,
        space: "surface",
        depth: 0,
        name: gf("{name} 공동세계 출입구", "{name} Hollow-world gateway", { name: entry.name.slice(0, 75) }),
        x: entry.x,
        y: entry.y,
        edited: false
      };
      data.sites.push(above);
    }
    data.links.push({
      id: `${prefix}hollow:entry-link:${n}`,
      name: gt("지상·공동세계 통로"),
      from: above.id,
      to: below.id,
      origin: "underground"
    });
    if (settlements.length)
      connect(
        below,
        settlements.reduce((a, b) =>
          Math.hypot(a.x - below.x, a.y - below.y) < Math.hypot(b.x - below.x, b.y - below.y) ? a : b
        )
      );
  }
  for (const [code, name] of [
    [2, "내해"],
    [4, "내부 산지"],
    [5, "내부 숲"]
  ] as const) {
    const places = cells.map((c, i) => (c === code ? i : -1)).filter(i => i >= 0);
    if (places.length) add(`landmark:${code}`, "terrain", places[Math.floor(rng() * places.length)], name);
  }
  data.underground = {
    version: 1,
    seed: options.seed.trim(),
    generation,
    activeLevel: "upper",
    columns,
    rows,
    chambers: options.chambers,
    mode: "hollow",
    surfaceInverted: true,
    illumination,
    entranceStyle,
    levels: [{ id: "upper", cells, elevations }]
  };
  data.activeSpace = "underground";
  synchronizeSpaceContent(data);
  return data;
}
