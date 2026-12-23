/**
 * O componente do mapa no Início (E-07 7b Bloco 4, D-096, D-108, D-110, D-179).
 * Fica atrás de tudo na tela do Início.
 * Todo import do @maplibre/maplibre-react-native fica neste arquivo.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  type NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  UserLocation,
  type CameraRef,
  type LayerProps,
  type PressEventWithFeatures,
  type ViewStateChangeEvent,
} from "@maplibre/maplibre-react-native";
import { usePositionPermission, usePositionStore } from "../data/PositionProvider";
import { usePlaces } from "../data/PlacesProvider";
import { useSchedule } from "../data/ScheduleProvider";
import { useTestClock } from "../data/TestClockProvider";
import { useNow } from "../data/NowProvider";
import { useToast } from "../data/ToastProvider";
import { useOfflineMap } from "../data/OfflineMapProvider";
import { mapShownForOffer } from "../data/offlineMapController";
import { useStopLocations } from "../data/StopLocationsProvider";
import { useStopIndex } from "../data/StopIndexProvider";
import { useRegistro } from "../data/RegistroProvider";
import { realNow } from "../data/clock";
import { mapLayerSpec } from "../data/mapLayers";
import { waitForPositionFix } from "../data/mapLocate";
import { buildMapPoints, collectStopsWithRecords, optionStopIdsOf } from "../data/mapPoints";
import { type MapTapFeature, resolveMapTap } from "../data/mapTap";
import { type CameraSpot, IDLE_CAMERA, regionSeen, RESTORE_MS, type WalkCamera, walkEnds, walkSettles, walkStarts } from "../data/walkCamera";
import { onWalkFrame } from "../data/walkFrameRequest";
import { walkLayerSpec, type WalkRoute } from "../data/walkRoute";
import {
  canStartMapOpening,
  createMapStarter,
  findCasaPoint,
  MAP_START_PLACES_WAIT_MS,
  MAP_STYLE_DARK,
  MAP_STYLE_LIGHT,
} from "../data/mapStart";
import type { PermissionState } from "../data/devicePosition";
import { getSharedDb } from "../db/sharedDb";
import { readLastMapPosition, writeLastMapPosition } from "../db/appState";
import { t } from "../i18n";
import { DIAG_SCROLL, recordDiagEvent } from "../sheets/diagScroll";
import { useSheets } from "../sheets/SheetsContext";
import { mapTouchPolicy } from "../sheets/mapTouchPolicy";
import { useReduceMotion } from "../sheets/useReduceMotion";
import { elevation, minTouch, radius, space, useTheme } from "../theme";
import { TargetGlyph } from "../ui/Glyphs";
import type { MapOpening } from "@notebus/domain";
import { pressedStyle } from "../ui/pressed";
import { useWalkRoute } from "./useWalkRoute";

/** A faixa vermelha cobre 28 pt no topo (mais safe area). */
const BANNER_BAND = 28;

/** Recuo inferior da câmera para a folha do Início (HomeSheet, 40% da tela conforme D-150 / bloco 5). */
const HOME_SHEET_CAMERA_INSET_RATIO = 0.4;

/** Recuo inferior da câmera para a folha do Ponto (StopSheet, limite de 40% em SMALL_MAX_SHARE). */
const STOP_SHEET_CAMERA_INSET_RATIO = 0.4;

/** O mesmo recuo com a gaveta do Início no médio (50%): a vista "a pé" não fica atrás dela. */
const HOME_SHEET_MEDIUM_INSET_RATIO = 0.5;

/** O que se vê no mapa, lido do evento na hora; `null` se o evento vier incompleto. */
function cameraSpotOf(view: ViewStateChangeEvent | undefined): CameraSpot | null {
  const bounds = view?.bounds;
  if (!bounds || bounds.length !== 4 || !bounds.every(Number.isFinite)) return null;
  return { bounds: [bounds[0], bounds[1], bounds[2], bounds[3]], bearing: view.bearing ?? 0, pitch: view.pitch ?? 0 };
}

export function MapBackdrop() {
  const theme = useTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { state, dispatch, collapseHome } = useSheets();
  const { chosen } = useTestClock();
  const now = useNow();
  const toast = useToast();
  const store = usePositionStore();
  const permission = usePositionPermission();
  const places = usePlaces();
  const schedule = useSchedule();
  const stopLocations = useStopLocations();
  const stopIndex = useStopIndex();
  const { observations } = useRegistro();
  const reduceMotion = useReduceMotion();
  const { setMapVisible } = useOfflineMap();

  const homeSheetInset = Math.round(window.height * HOME_SHEET_CAMERA_INSET_RATIO);
  const stopSheetInset = Math.round(window.height * STOP_SHEET_CAMERA_INSET_RATIO);

  const cameraRef = useRef<CameraRef>(null);
  const [opening, setOpening] = useState<MapOpening | null>(null);
  const [failed, setFailed] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);

  useEffect(() => {
    setMapVisible(mapShownForOffer(failed, opening !== null));
  }, [failed, opening, setMapVisible]);

  const names = useMemo(() => {
    const map = new globalThis.Map<string, string>();
    if (stopIndex.status === "ready") {
      for (const s of stopIndex.stops) {
        map.set(s.id, s.name);
      }
    }
    return map;
  }, [stopIndex]);

  const stopsWithRecords = useMemo(
    () => collectStopsWithRecords(observations),
    [observations],
  );

  const optionStopIds = useMemo(() => {
    if (places.status !== "ready" || schedule.status !== "ready") return undefined;
    return optionStopIdsOf(places.options, schedule.data.patternStopById);
  }, [places.status, places.options, schedule]);

  const topSheet = state.stack[state.stack.length - 1];
  // A folha de um ponto aberta sobre a gaveta Linha não apaga o destaque (D-504).
  const lineSheet = topSheet?.kind === "stop" ? state.stack[state.stack.length - 2] : topSheet;
  const focusLineId = lineSheet?.kind === "lineDetail" ? lineSheet.lineId : null;

  const { focusStopIds, focusLineColor } = useMemo(() => {
    if (!focusLineId || schedule.status !== "ready") {
      return { focusStopIds: null, focusLineColor: null };
    }
    const ids = new Set<string>();
    for (const pat of schedule.data.patterns) {
      if (schedule.data.patternLineId.get(pat.id) !== focusLineId) continue;
      for (const s of pat.stops) {
        ids.add(s.stopId);
      }
    }
    const color = schedule.data.lineInfo.get(focusLineId)?.color ?? null;
    return { focusStopIds: ids, focusLineColor: color };
  }, [focusLineId, schedule]);

  const pointsGeoJSON = useMemo(() => {
    return buildMapPoints({
      locations: stopLocations.stops,
      names,
      stopsWithRecords,
      optionStopIds,
      focusStopIds,
    });
  }, [stopLocations.stops, names, stopsWithRecords, optionStopIds, focusStopIds]);

  const layers = useMemo(
    () => mapLayerSpec(colors, theme.name, focusLineColor),
    [colors, theme.name, focusLineColor],
  );

  const fittedLineRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focusLineId) {
      fittedLineRef.current = null;
      return;
    }
    if (opening === null || !focusStopIds || focusStopIds.size === 0) return;
    if (fittedLineRef.current === focusLineId) return;
    const coords = stopLocations.stops.filter((s) => focusStopIds.has(s.id));
    if (coords.length === 0) return;
    fittedLineRef.current = focusLineId;
    let west = coords[0]!.lon;
    let east = coords[0]!.lon;
    let south = coords[0]!.lat;
    let north = coords[0]!.lat;
    for (const c of coords) {
      if (c.lon < west) west = c.lon;
      if (c.lon > east) east = c.lon;
      if (c.lat < south) south = c.lat;
      if (c.lat > north) north = c.lat;
    }
    if (DIAG_SCROLL) {
      recordDiagEvent(
        `foco enquadra linha=${focusLineId} coords=${coords.length} w=${west.toFixed(4)} s=${south.toFixed(4)} e=${east.toFixed(4)} n=${north.toFixed(4)} bottom=${stopSheetInset} janela=${window.height} camera=${cameraRef.current ? "ok" : "nula"}`,
      );
    }
    cameraRef.current?.fitBounds([west, south, east, north], {
      padding: { bottom: stopSheetInset },
      duration: reduceMotion ? 0 : 600,
    });
  }, [focusLineId, opening, focusStopIds, stopLocations.stops, stopSheetInset, reduceMotion]);

  useEffect(() => {
    if (!DIAG_SCROLL || !focusLineId) return;
    recordDiagEvent(
      `foco linha=${focusLineId} pontos=${focusStopIds ? focusStopIds.size : 0} opening=${opening === null ? "nao" : "sim"} pilha=${state.stack.length} detent=${String(state.detent)}`,
    );
  }, [focusLineId, focusStopIds, opening, state.stack.length, state.detent]);

  const bannerOffset = chosen === null ? 0 : BANNER_BAND;
  const covered = state.stack.length > 1;

  const [placesTimedOut, setPlacesTimedOut] = useState(false);

  useEffect(() => {
    if (places.status === "ready") return;
    const timer = setTimeout(() => {
      setPlacesTimedOut(true);
    }, MAP_START_PLACES_WAIT_MS);
    return () => clearTimeout(timer);
  }, [places.status]);

  const canStart = canStartMapOpening({
    placesStatus: places.status,
    elapsedMs: placesTimedOut ? MAP_START_PLACES_WAIT_MS : 0,
  });

  // Decide uma vez na abertura o centro inicial do mapa
  useEffect(() => {
    if (!canStart || opening !== null) return;
    let alive = true;
    void (async () => {
      const db = getSharedDb();
      const lastMapPosition = db ? await readLastMapPosition(db) : null;
      const home = places.status === "ready" ? findCasaPoint(places.places) : null;

      const starter = createMapStarter({
        permission: store.getPermission(),
        getFix: () => store.getFix(),
        subscribeFix: (listener) => store.subscribe(listener),
        home,
        lastMapPosition,
        nowMs: realNow,
      });

      const decided = await starter.resolve();
      if (alive) {
        setOpening(decided);
      }
    })();

    return () => {
      alive = false;
    };
  }, [canStart, opening, places.status, places.places, store]);

  // Se falhou (sem mapa), tenta de novo só quando volta para a frente ou muda o tema
  useEffect(() => {
    const sub = AppState.addEventListener("change", (appState) => {
      if (appState === "active") setFailed(false);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    setFailed(false);
  }, [theme.name]);

  // A vista "a pé" (D-572, D-577): a reta até o lugar e a câmera que enquadra os dois. Sem ela, nada daqui muda o mapa.
  const walk = useWalkRoute();
  const walkLayers = useMemo(() => walkLayerSpec(colors), [colors]);
  const walkCamera = useRef<WalkCamera>(IDLE_CAMERA);
  const walkFramedRef = useRef<string | null>(null);
  const walkSettleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(walkSettleTimer.current), []);
  // Com a folha de um ponto ou de uma linha aberta, a câmera é dela.
  const mapSheetOpen = topSheet?.kind === "stop" || topSheet?.kind === "lineDetail";
  const homeAtSmall = state.detent === 0;

  const frameWalk = useCallback(
    (route: WalkRoute, bottomRatio: number) => {
      if (DIAG_SCROLL) recordDiagEvent(`a pe enquadra de=${route.source} fundo=${bottomRatio}`);
      const side = minTouch + space.md;
      cameraRef.current?.fitBounds(route.bounds, {
        padding: { top: insets.top + bannerOffset + space.xl, left: side, right: side, bottom: Math.round(window.height * bottomRatio) + space.md },
        duration: reduceMotion ? 0 : 800,
      });
    },
    [insets.top, bannerOffset, window.height, reduceMotion],
  );

  useEffect(() => {
    if (!mapLoaded) {
      walkFramedRef.current = null; // mapa novo: enquadra de novo quando carregar
      return;
    }
    if (walk) {
      if (walkCamera.current.phase !== "walking") walkCamera.current = walkStarts(walkCamera.current);
      // Enquadra ao começar e quando a reta passa a sair de outro lugar; no resto do tempo a câmera é da pessoa.
      const key = `${walk.journeyId} ${walk.source}`;
      if (mapSheetOpen || walkFramedRef.current === key) return;
      walkFramedRef.current = key;
      frameWalk(walk, homeAtSmall ? HOME_SHEET_CAMERA_INSET_RATIO : HOME_SHEET_MEDIUM_INSET_RATIO);
      return;
    }
    if (walkCamera.current.phase !== "walking" || mapSheetOpen || opening === null) return;
    walkFramedRef.current = null;
    walkCamera.current = walkEnds(walkCamera.current);
    clearTimeout(walkSettleTimer.current);
    walkSettleTimer.current = setTimeout(() => {
      walkCamera.current = walkSettles(walkCamera.current);
    }, RESTORE_MS);
    const before = walkCamera.current.before;
    if (DIAG_SCROLL) recordDiagEvent(`a pe terminou volta=${before ? "camera" : "abertura"}`);
    const duration = reduceMotion ? 0 : 800;
    if (before) cameraRef.current?.fitBounds(before.bounds, { bearing: before.bearing, pitch: before.pitch, duration });
    else cameraRef.current?.flyTo({ center: [opening.point.lon, opening.point.lat], zoom: 14, padding: { bottom: homeSheetInset }, duration });
  }, [walk, mapLoaded, mapSheetOpen, homeAtSmall, opening, frameWalk, reduceMotion, homeSheetInset]);

  // Tocar no cartão "A pé" enquadra de novo, com a gaveta já embaixo.
  useEffect(() => {
    if (!walk || !mapLoaded) return;
    return onWalkFrame(() => frameWalk(walk, HOME_SHEET_CAMERA_INSET_RATIO));
  }, [walk, mapLoaded, frameWalk]);

  useEffect(() => {
    if (failed) setMapLoaded(false);
  }, [failed]);

  const lastSavedRef = useRef<number>(0);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const currentZoomRef = useRef<number>(14);

  const handleRegionDidChange = useCallback((e: NativeSyntheticEvent<ViewStateChangeEvent>) => {
    if (typeof e.nativeEvent?.zoom === "number") {
      currentZoomRef.current = e.nativeEvent.zoom;
    }
    const seen = regionSeen(walkCamera.current, cameraSpotOf(e.nativeEvent), e.nativeEvent?.userInteraction === true);
    walkCamera.current = seen.camera;
    if (!seen.save) return; // na vista "a pé" o centro do mapa diria onde a pessoa anda
    const center = e.nativeEvent?.center;
    if (!center || !Array.isArray(center) || center.length < 2) return;
    const [lon, lat] = center;
    const point = { lat, lon };

    const currentNow = now();
    const timeSinceLast = currentNow - lastSavedRef.current;

    if (timeSinceLast >= 1000) {
      lastSavedRef.current = currentNow;
      const db = getSharedDb();
      if (db) void writeLastMapPosition(db, point, currentNow);
    } else {
      if (saveTimerRef.current !== undefined) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        lastSavedRef.current = now();
        const db = getSharedDb();
        if (db) void writeLastMapPosition(db, point, lastSavedRef.current);
      }, 1000 - timeSinceLast);
    }
  }, [now]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== undefined) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Ao tocar no botão "onde estou" (Item 5)
  const handleLocate = useCallback(async () => {
    let currentPerm = store.getPermission();

    if (currentPerm === "undetermined") {
      const permPromise = new Promise<PermissionState>((resolve) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const unsub = store.subscribe(() => {
          const next = store.getPermission();
          if (next !== "undetermined") {
            unsub();
            if (timer) clearTimeout(timer);
            resolve(next);
          }
        });
        timer = setTimeout(() => {
          unsub();
          resolve(store.getPermission());
        }, 10_000);
      });
      store.askOnce();
      currentPerm = await permPromise;
    }

    if (currentPerm === "denied") {
      toast.show({ title: t("map.permission_denied") });
      return;
    }

    if (currentPerm === "granted") {
      let fix = store.getFix();
      if (!fix) {
        fix = await waitForPositionFix({
          getFix: () => store.getFix(),
          subscribeFix: (fn) => store.subscribe(fn),
          warm: () => store.warm(),
        });
      }

      if (!fix) {
        toast.show({ title: t("map.no_fix") });
        void store.warm();
        return;
      }

      cameraRef.current?.flyTo({
        center: [fix.lon, fix.lat],
        zoom: 16,
        padding: { bottom: homeSheetInset },
        duration: reduceMotion ? 0 : 1200,
      });
      void store.warm();
    }
  }, [store, toast, reduceMotion, homeSheetInset]);

  // D-180: toque simples no mapa fora de pontos leva a gaveta ao pequeno no detent médio
  const handleMapPress = useCallback(() => {
    if (state.stack.length === 1 && mapTouchPolicy(state.detent).mapTapCollapses) {
      collapseHome();
    }
  }, [state.stack.length, state.detent, collapseHome]);

  // Ao tocar num ponto no mapa: resolve lado da rua, prioridade das suas ou zoom em grupo denso
  const handleSourcePress = useCallback(
    (e: NativeSyntheticEvent<PressEventWithFeatures>) => {
      // D-180: com a gaveta no médio, qualquer toque num ponto apenas recolhe a gaveta ao pequeno
      const policy = mapTouchPolicy(state.detent);
      if (state.stack.length === 1 && !policy.pointTapOpensSheet) {
        if (policy.mapTapCollapses) {
          collapseHome();
        }
        return;
      }

      const rawFeatures = e.nativeEvent?.features ?? [];
      const tapFeatures: MapTapFeature[] = [];
      const featureById = new globalThis.Map<string, { lat: number; lon: number; name: string }>();
      for (const f of rawFeatures) {
        const id = f.properties?.id;
        if (typeof id !== "string" || !id) continue;
        const coords = (f.geometry as GeoJSON.Point | undefined)?.coordinates;
        if (!coords || coords.length < 2) continue;
        const lon = coords[0];
        const lat = coords[1];
        if (typeof lon !== "number" || typeof lat !== "number") continue;
        const name = typeof f.properties?.name === "string" ? f.properties.name : "";
        const mine = Boolean(f.properties?.mine);
        tapFeatures.push({ id, name, lat, lon, mine });
        featureById.set(id, { lat, lon, name });
      }

      const lngLat = e.nativeEvent?.lngLat;
      const tap =
        Array.isArray(lngLat) && lngLat.length >= 2 && typeof lngLat[0] === "number" && typeof lngLat[1] === "number"
          ? { lat: lngLat[1], lon: lngLat[0] }
          : null;

      const outcome = resolveMapTap(tapFeatures, tap);
      if (outcome.kind === "none") return;

      if (outcome.kind === "zoomIn") {
        cameraRef.current?.flyTo({
          center: [outcome.lon, outcome.lat],
          zoom: Math.min(17, currentZoomRef.current + 2),
          duration: reduceMotion ? 0 : 600,
        });
        return;
      }

      const chosen = featureById.get(outcome.id);
      if (!chosen) return;
      const stopId = outcome.id;
      const { name, lat, lon } = chosen;

      const top = state.stack[state.stack.length - 1];

      // Só age se a pilha é só a folha inicial, ou se a folha do topo é um ponto ou a gaveta Linha (D-504)
      if (state.stack.length > 1 && top?.kind !== "stop" && top?.kind !== "lineDetail") {
        return;
      }

      // Tocar no mesmo ponto cuja folha já está aberta não faz nada
      if (top?.kind === "stop" && top.stopId === stopId) {
        return;
      }

      if (top?.kind === "stop") {
        dispatch({ type: "replace", sheet: { kind: "stop", stopId, name } });
      } else {
        dispatch({ type: "push", sheet: { kind: "stop", stopId, name } });
      }

      cameraRef.current?.flyTo({
        center: [lon, lat],
        padding: { bottom: stopSheetInset },
        duration: reduceMotion ? 0 : 800,
      });
    },
    [state.stack, state.detent, collapseHome, dispatch, reduceMotion, stopSheetInset],
  );

  if (failed || opening === null) {
    return null;
  }

  const mapStyleUrl = theme.name === "dark" ? MAP_STYLE_DARK : MAP_STYLE_LIGHT;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* O mapa fica atrás e fora do VoiceOver (plano: não navegável por toque) */}
      <View
        style={StyleSheet.absoluteFill}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Map
          style={StyleSheet.absoluteFill}
          mapStyle={mapStyleUrl}
          attribution={true}
          attributionPosition={{
            top: insets.top + space.sm + bannerOffset,
            left: space.md,
          }}
          logo={false}
          doubleTapZoom={false}
          onDidFailLoadingMap={() => setFailed(true)}
          onDidFinishLoadingMap={() => setMapLoaded(true)}
          onRegionDidChange={handleRegionDidChange}
          onPress={handleMapPress}
        >
          <Camera
            ref={cameraRef}
            initialViewState={{
              center: [opening.point.lon, opening.point.lat],
              zoom: 14,
              padding: { bottom: homeSheetInset },
            }}
            maxZoom={17}
          />
          <GeoJSONSource
            id="stop-points"
            data={pointsGeoJSON}
            hitbox={{ top: 16, right: 16, bottom: 16, left: 16 }}
            onPress={handleSourcePress}
          >
            {layers.map((layer) => (
              <Layer key={layer.id} {...(layer as LayerProps)} />
            ))}
          </GeoJSONSource>
          {walk ? (
            <GeoJSONSource id="walk-route" data={walk.geojson}>
              {walkLayers.map((layer) => (
                <Layer key={layer.id} {...(layer as unknown as LayerProps)} />
              ))}
            </GeoJSONSource>
          ) : null}
          {permission === "granted" ? <UserLocation /> : null}
        </Map>
      </View>

      {/* Botão 'onde estou' (Item 5), abaixo da engrenagem na mesma coluna */}
      {!covered && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("map.locate.a11y")}
          onPress={handleLocate}
          style={({ pressed }) => [styles.locateButton, {
              top: insets.top + space.sm + bannerOffset + minTouch + space.sm,
              backgroundColor: colors.surface,
              borderColor: colors.divider,
            }, pressedStyle(pressed)]}
        >
          <TargetGlyph color={colors.textSecondary} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  locateButton: {
    position: "absolute",
    right: space.sm,
    width: minTouch,
    height: minTouch,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    ...elevation.card,
  },
});
