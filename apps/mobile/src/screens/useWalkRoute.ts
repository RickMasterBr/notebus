/**
 * A vista "a pé" do mapa do Início (D-572, D-577), ligada aos provedores: `null` fora dela, e aí nada se mede nem se renova.
 * Durante a vista, a posição é relida uma vez por minuto, só com o app aberto e com a permissão que já existe; fica na memória,
 * como a do "onde estou", e não é gravada.
 */
import { useEffect, useMemo } from "react";
import { AppState } from "react-native";
import { realNow } from "../data/clock";
import { useLastFix, usePositionPermission, usePositionStore } from "../data/PositionProvider";
import { useRegistro } from "../data/RegistroProvider";
import { useSchedule } from "../data/ScheduleProvider";
import { useStopLocations } from "../data/StopLocationsProvider";
import { type WalkRoute, walkPlaceOf, walkRoute } from "../data/walkRoute";

const REFRESH_MS = 60_000;

export function useWalkRoute(): WalkRoute | null {
  const { journey, rides, tripCard } = useRegistro();
  const schedule = useSchedule();
  const { stops } = useStopLocations();
  const store = usePositionStore();
  const fix = useLastFix();
  const permission = usePositionPermission();

  const openRide = tripCard !== null || rides.some((r) => r.status === "open");
  const patternStops = schedule.status === "ready" ? schedule.data.patternStopById : null;
  const place = useMemo(() => walkPlaceOf(journey, openRide, (id) => patternStops?.get(id)?.stopId), [journey, openRide, patternStops]);
  const journeyId = place?.journeyId ?? null;
  const since = useMemo(() => (journeyId === null ? 0 : realNow()), [journeyId]);

  useEffect(() => {
    if (journeyId === null) return;
    const refresh = () => {
      if (AppState.currentState === "active") void store.warm();
    };
    refresh();
    const id = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(id);
  }, [journeyId, store]);

  return useMemo(
    () => (place ? walkRoute({ place, fix: permission === "granted" ? fix : null, since, stops }) : null),
    [place, fix, permission, since, stops],
  );
}
