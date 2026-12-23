/**
 * A fotografia do plano, tirada no "Vou neste" (E4-3, D-564): tudo o que a frase, o cartão, a Régua e os prazos leem até a
 * Jornada acabar. Não muda durante a Jornada, nem se a rede for reimportada. Horas em instante (epoch ms), já no minuto
 * mostrado, para não errar depois da meia-noite. Puro: sem banco e sem relógio.
 */
import { baseTimeAt, displayCenter, expectedTime, lisbonInstants, walkTimes, type BusCandidate, type GotoInput } from "@notebus/domain";
import { patternStopKey, type ScheduleSnapshot } from "./schedule";

export interface JourneyPlanStop {
  patternStopId: string;
  stopId: string;
  name: string;
  position: number;
}

export interface JourneyPlan {
  version: 1;
  originPlaceId: string;
  destinationPlaceId: string;
  destinationName: string;
  /** Vazios quando o lugar não tem posição no mapa. */
  destinationLat: number | null;
  destinationLon: number | null;
  optionId: string;
  lineId: string;
  lineCode: string;
  patternId: string;
  tripId: string;
  serviceDate: string;
  board: JourneyPlanStop;
  alight: JourneyPlanStop;
  /** Minutos a pé até o ponto (o maior da faixa, o mesmo do "sair às"); `null` = sem tempo cadastrado. */
  walkToStopMin: number | null;
  /** Minutos a pé da descida ao lugar (o meio da faixa, o mesmo do "chega ~"); `null` = sem tempo cadastrado. */
  walkToPlaceMin: number | null;
  leaveAt: number;
  beAtStop: number;
  /** A hora da tabela no ponto. */
  scheduledAt: number;
  /** "não antes de" ≤ "costuma" ≤ "até". */
  early: number;
  usual: number;
  until: number;
  arriveAt: number;
  arriveUntil: number;
  /** `false` = sem registro nenhum que sirva: as horas são "pela tabela". */
  fromRecords: boolean;
}

/** O lugar de origem ou de destino, como está em `place`. */
export interface PlanPlace {
  id: string;
  name: string;
  lat: number | null;
  lon: number | null;
}

/** Minuto de serviço em instante. Na hora que não existe (mudança para o verão), a hora seguinte. */
function instantOf(serviceDate: string, minute: number): number {
  return (lisbonInstants(serviceDate, minute)[0] ?? lisbonInstants(serviceDate, minute + 60)[0])!;
}

/** Monta a fotografia de um ônibus de "Ir para X"; `null` se o percurso, a viagem ou a opção já não existem. */
export function planFromCandidate(card: BusCandidate, input: GotoInput, schedule: ScheduleSnapshot, origin: PlanPlace, destination: PlanPlace): JourneyPlan | null {
  const option = input.busOptions.find((o) => o.id === card.optionId);
  const trip = input.trips.find((t) => t.id === card.tripId);
  const line = schedule.patternLine.get(card.patternId);
  const lineId = schedule.patternLineId.get(card.patternId);
  if (!option || !trip || !line || !lineId) return null;
  const stopAt = (position: number): JourneyPlanStop | null => {
    const stop = option.pattern.stops.find((s) => s.position === position);
    const patternStopId = schedule.patternStopIds.get(patternStopKey(card.patternId, position));
    return stop && patternStopId ? { patternStopId, stopId: stop.stopId, name: schedule.stopNames.get(stop.stopId) ?? "", position } : null;
  };
  const board = stopAt(option.boardPosition);
  const alight = stopAt(option.alightPosition);
  const base = baseTimeAt(trip, option.boardPosition);
  if (!board || !alight || !base) return null;
  // A mesma conta de `busCandidates` no embarque: as três horas da Régua têm de sair dos mesmos registros do "sair às".
  const expected = expectedTime(base, input.records, {
    target: { tripId: trip.id, patternId: trip.patternId, family: option.pattern.family, position: board.position, stopId: board.stopId, dayType: input.dayType, validFrom: input.validFrom(trip.id) },
    now: input.now,
    config: input.config,
  });
  const at = (minute: number) => instantOf(input.serviceDate, minute);
  const known = (min: number, max: number | null) => min > 0 || (max ?? 0) > 0;
  return {
    version: 1,
    originPlaceId: origin.id,
    destinationPlaceId: destination.id,
    destinationName: destination.name,
    destinationLat: destination.lat,
    destinationLon: destination.lon,
    optionId: card.optionId,
    lineId,
    lineCode: line.code,
    patternId: card.patternId,
    tripId: card.tripId,
    serviceDate: input.serviceDate,
    board,
    alight,
    walkToStopMin: known(option.walkToBoard.min, option.walkToBoard.max) ? walkTimes(option.walkToBoard).leave : null,
    walkToPlaceMin: known(option.walkAfterAlight.min, option.walkAfterAlight.max) ? walkTimes(option.walkAfterAlight).mid : null,
    leaveAt: at(card.leaveAt),
    beAtStop: at(card.beAtStop),
    scheduledAt: at(displayCenter(base.minute)),
    early: at(displayCenter(expected.rangeStart)),
    usual: at(displayCenter(expected.center)),
    until: at(displayCenter(expected.rangeEnd)),
    arriveAt: at(card.arriveAt),
    arriveUntil: at(card.until),
    fromRecords: expected.confidence !== "estimated",
  };
}

/** Lê a fotografia gravada; texto estranho ou de outra versão vale `null` (a Jornada segue como se não tivesse plano). */
export function parsePlan(text: string | null): JourneyPlan | null {
  if (text === null) return null;
  try {
    const plan = JSON.parse(text) as JourneyPlan;
    return plan?.version === 1 && Number.isFinite(plan.until) && typeof plan.alight?.position === "number" ? plan : null;
  } catch {
    return null;
  }
}
