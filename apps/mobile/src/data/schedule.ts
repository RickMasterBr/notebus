/**
 * Horários em memória (E-02 bloco 3c): tudo o que o domínio precisa para dizer "o próximo ônibus" num ponto,
 * lido do banco **uma vez**, na abertura do app (como a lista de pontos da busca). São centenas de viagens, não milhões.
 * Tudo passa por `selectLive`. Só leitura: nenhuma coluna ou tabela nova. O calendário leva o escopo e a repetição de cada
 * feriado e o interruptor dos municipais (E-08); as gravações do bloco 1 pedem nova leitura (`useScheduleReload`).
 */
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { DOMAIN_CONFIG, buildPatternTrack, clampMargin } from "@notebus/domain";
import type { CalendarData, DayTypeCode, DomainConfig, PatternData, PatternTrack, ScheduleData, TripData } from "@notebus/domain";
import { INCLUDE_MUNICIPAL_KEY, MARGIN_KEY } from "../db/preferences";
import { selectLive } from "../db/query";
import { familyOfOfficialKey } from "./continuity";
import {
  dateOverride, dayType, holiday, line, pattern, patternShape, patternStop, patternStopDist, season, setting, stop, stopTime, timetable, trip, tripDate, tripDayType,
} from "../db/schema";

type AnyDb = BaseSQLiteDatabase<"sync" | "async", any, any>;

export interface LineInfo {
  code: string;
  color: string;
  source?: "user" | "official" | "official_edited";
}

export interface ScheduleSnapshot {
  /** Margem do "esteja no ponto às" em minutos (D-019), lida do `setting` junto com os horários; ausente = padrão. */
  margin?: number;
  calendar: CalendarData;
  schedule: ScheduleData;
  patterns: PatternData[];
  /** Todas as viagens não apagadas, com os horários por posição (`TripData` do domínio). */
  trips: TripData[];
  /** Linha de cada percurso (código e cor do selo). */
  patternLine: Map<string, LineInfo>;
  /** Id da linha de cada percurso (o registro guarda `line_id`; o casamento do domínio compara por ele). */
  patternLineId: Map<string, string>;
  /** Código e cor de cada linha, pelo id (texto do toast e selo do cartão "Em viagem"). */
  lineInfo: Map<string, LineInfo>;
  /** Id do `pattern_stop` de cada posição, na chave `"<percurso>:<posição>"` (a dedução grava `pattern_stop_id`). */
  patternStopIds: Map<string, string>;
  /** O caminho de volta: `pattern_stop_id` → percurso, posição e ponto (para ler a dedução gravada). */
  patternStopById: Map<string, { patternId: string; position: number; stopId: string }>;
  stopNames: Map<string, string>;
  /** Vigência dos quadros de cada percurso (id → `validFrom`/`validTo`); ausente = sem dado, vale o percurso guardado. */
  patternQuadros?: Map<string, { validFrom: string; validTo: string | null }[]>;
  /** Traçado de cada percurso com a distância acumulada (D-493), na escala de `stopDistances`; percurso sem traçado não aparece. */
  patternTracks?: Map<string, PatternTrack>;
}

/** Chave de `ScheduleSnapshot.patternStopIds`. */
export const patternStopKey = (patternId: string, position: number) => `${patternId}:${position}`;

const DAY_TYPE_CODES: readonly string[] = ["weekday", "saturday", "sunday_holiday"];

/** O `DomainConfig` com a margem do usuário; `undefined` (sem margem no snapshot) deixa o padrão do domínio. */
export function configWithMargin(margin: number | undefined): DomainConfig | undefined {
  return margin === undefined ? undefined : { ...DOMAIN_CONFIG, marginMinutes: margin };
}

export async function loadSchedule(db: AnyDb): Promise<ScheduleSnapshot> {
  const [dayTypes, holidays, overrides, seasons, timetables, trips, tripDays, tripDates, stopTimes, patternStops, patterns, lines, stops, settings, patternDists, shapes] =
    await Promise.all([
      selectLive(db, dayType),
      selectLive(db, holiday),
      selectLive(db, dateOverride),
      selectLive(db, season),
      selectLive(db, timetable),
      selectLive(db, trip),
      selectLive(db, tripDayType),
      selectLive(db, tripDate),
      selectLive(db, stopTime),
      selectLive(db, patternStop),
      selectLive(db, pattern),
      selectLive(db, line),
      selectLive(db, stop),
      selectLive(db, setting),
      selectLive(db, patternStopDist),
      selectLive(db, patternShape),
    ]);

  const codeOf = new Map<string, DayTypeCode>();
  for (const d of dayTypes) if (DAY_TYPE_CODES.includes(d.code)) codeOf.set(d.id, d.code as DayTypeCode);

  const dayTypesByTrip = new Map<string, DayTypeCode[]>();
  for (const link of tripDays) {
    const code = codeOf.get(link.dayTypeId);
    if (code) dayTypesByTrip.set(link.tripId, [...(dayTypesByTrip.get(link.tripId) ?? []), code]);
  }

  const datesByTrip = new Map<string, { notOn: string[]; alsoOn: string[] }>();
  for (const d of tripDates) {
    const entry = datesByTrip.get(d.tripId) ?? { notOn: [], alsoOn: [] };
    (d.kind === "not_on" ? entry.notOn : entry.alsoOn).push(d.date);
    datesByTrip.set(d.tripId, entry);
  }

  const positionOf =new Map(patternStops.map((p) => [p.id, p.position]));
  const patternOfTimetable = new Map(timetables.map((t) => [t.id, t.patternId]));
  const timesByTrip = new Map<string, TripData["stopTimes"]>();
  for (const st of stopTimes) {
    const position = positionOf.get(st.patternStopId);
    if (position === undefined) continue; // horário de uma posição apagada: não conta
    const list = timesByTrip.get(st.tripId) ?? [];
    list.push({ position, serviceMinute: st.serviceMinute, origin: st.origin });
    timesByTrip.set(st.tripId, list);
  }

  // Distância por posição, só de percurso com todas as paragens medidas (ideia 310).
  const distOf = new Map(patternDists.map((d) => [d.patternStopId, d.distM]));
  const distancesByPattern = new Map<string, Record<number, number>>();
  const incomplete = new Set<string>();
  for (const ps of patternStops) {
    const m = distOf.get(ps.id);
    if (m === undefined) {
      incomplete.add(ps.patternId);
      distancesByPattern.delete(ps.patternId);
    } else if (!incomplete.has(ps.patternId)) {
      const rec = distancesByPattern.get(ps.patternId) ?? {};
      rec[ps.position] = m;
      distancesByPattern.set(ps.patternId, rec);
    }
  }

  // Traçado na escala das paragens: termina na distância da última (sem distâncias, fica a soma crua dos vértices).
  const patternTracks = new Map<string, PatternTrack>();
  for (const s of shapes) {
    const dists = distancesByPattern.get(s.patternId);
    patternTracks.set(s.patternId, buildPatternTrack(s.points, dists && Math.max(...Object.values(dists))));
  }

  const tripData: TripData[] = [];
  for (const t of trips) {
    const patternId = patternOfTimetable.get(t.timetableId);
    if (patternId === undefined) continue;
    const stopDistances = distancesByPattern.get(patternId);
    tripData.push({
      id: t.id,
      patternId,
      firstPosition: t.firstPosition,
      lastPosition: t.lastPosition,
      stopTimes: timesByTrip.get(t.id) ?? [],
      ...(stopDistances ? { stopDistances } : {}),
    });
  }

  const patternQuadros = new Map<string, { validFrom: string; validTo: string | null }[]>();
  for (const t of timetables) {
    patternQuadros.set(t.patternId, [...(patternQuadros.get(t.patternId) ?? []), { validFrom: t.validFrom, validTo: t.validTo }]);
  }

  const stopsByPattern = new Map<string, PatternData["stops"]>();
  for (const ps of patternStops) {
    const list = stopsByPattern.get(ps.patternId) ?? [];
    list.push({ position: ps.position, stopId: ps.stopId, isTimepoint: ps.isTimepoint });
    stopsByPattern.set(ps.patternId, list);
  }

  const lineById = new Map(
    lines.map((l) => [l.id, { code: l.code, color: l.color, ...(l.source !== "official" ? { source: l.source } : {}) }]),
  );
  const patternLine = new Map<string, LineInfo>();
  const patternLineId = new Map<string, string>();
  for (const p of patterns) {
    const info = lineById.get(p.lineId);
    if (info) {
      patternLine.set(p.id, info);
      patternLineId.set(p.id, p.lineId);
    }
  }

  return {
    margin: clampMargin(settings.find((r) => r.key === MARGIN_KEY)?.value),
    calendar: {
      overrides: overrides.flatMap((o) => {
        const code = codeOf.get(o.dayTypeId);
        return code ? [{ date: o.date, dayType: code }] : [];
      }),
      holidays: holidays.map((h) => ({
        date: h.date,
        name: h.name,
        ...(h.scope === "municipal" || h.scope === "manual" ? { scope: h.scope } : {}),
        recurring: h.recurring,
      })),
      includeMunicipal: settings.find((r) => r.key === INCLUDE_MUNICIPAL_KEY)?.value !== false,
    },
    schedule: {
      trips: trips.map((t) => {
        const dates = datesByTrip.get(t.id);
        return {
          id: t.id,
          timetableId: t.timetableId,
          dayTypes: dayTypesByTrip.get(t.id) ?? [],
          seasonId: t.seasonId,
          deletedAt: t.deletedAt,
          // Só a chave que tem datas: viagem sem exceção fica idêntica à de antes.
          ...(dates?.notOn.length ? { notOn: dates.notOn } : {}),
          ...(dates?.alsoOn.length ? { alsoOn: dates.alsoOn } : {}),
        };
      }),
      timetables: timetables.map((t) => ({ id: t.id, validFrom: t.validFrom, validTo: t.validTo })),
      seasons: seasons.map((s) => ({ id: s.id, startMd: s.startMd, endMd: s.endMd, mode: s.mode })),
    },
    patterns: patterns.map((p) => {
      const family = familyOfOfficialKey(p.officialKey);
      return { id: p.id, ...(family !== undefined ? { family } : {}), stops: stopsByPattern.get(p.id) ?? [] };
    }),
    patternQuadros,
    patternTracks,
    trips: tripData,
    patternLine,
    patternLineId,
    lineInfo: lineById,
    patternStopIds: new Map(patternStops.map((ps) => [patternStopKey(ps.patternId, ps.position), ps.id])),
    patternStopById: new Map(patternStops.map((ps) => [ps.id, { patternId: ps.patternId, position: ps.position, stopId: ps.stopId }])),
    stopNames: new Map(stops.map((s) => [s.id, s.name])),
  };
}
