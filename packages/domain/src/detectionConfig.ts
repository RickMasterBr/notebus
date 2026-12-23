/**
 * Todos os números da detecção automática da viagem (ADR-0006, E4-2), num lugar só. Vêm da simulação do Fable (13/11/2026),
 * não de medida na rua: **a calibrar** com o placar do modo observando. Nenhuma função da detecção tem número solto.
 */
export interface TravelModeConfig {
  /** Uma janela só é julgada com este deslocamento (com passos) ou este tempo. */
  winMinM: number; winMaxS: number;
  /** Janela duvidosa pode esperar até isto para acumular mais deslocamento. */
  openMaxS: number;
  /** Passos por segundo: a partir de `cadFoot` é a pé; abaixo de `cadStill`, parado ou sentado. */
  cadFoot: number; cadStill: number; footMinSteps: number; footMinM: number; vFootMax: number;
  /** Velocidade (m/s) e base mínima (m) que provam veículo sem passos; faixa de caminhada sem passos. */
  vFast: number; fastMinM: number; walkLo: number; walkHi: number;
  /** Quanto seguido confirma cada modo. */
  vehicleConfirmM: number; footConfirmM: number; footConfirmSteps: number; footWeakM: number;
}
export interface ProjectionConfig {
  backM: number;      // quanto a janela olha para trás do progresso anterior
  tolM: number;       // "quase tão perto quanto o melhor"
  passGapM: number;   // salto de progresso que separa duas passagens pela mesma rua
  maxSpeedMs: number; // teto de velocidade do veículo, para a janela à frente
  /** Janela à frente: folga sobre a velocidade; e o teto pelo deslocamento (mínimo, vezes o andado, folga). */
  speedSlackM: number; minWindowM: number; movedFactor: number; movedSlackM: number;
}
export interface GateConfig {
  nearStopM: number; nearStopMaxAgeMs: number;
  /** No traçado: `lateralMin` dos últimos `lateralOf` pontos a até `lateralMaxM` dele. */
  lateralMaxM: number; lateralMin: number; lateralOf: number;
  paceMinM: number; maxMeanSpeedMs: number;
  /** Folga da janela da viagem: antes do "não antes de" e depois do "até". */
  tripEarlyMs: number; tripLateMs: number;
}
export interface TrackerConfig {
  /** Ponto com precisão pior que isto não entra em conta nenhuma. */
  maxAccuracyM: number;
  /** Chegou à paragem: ponto a até isto dela. */
  reachStopM: number;
  /** Saiu do percurso: `leftRoutePoints` pontos seguidos a mais de `leftRouteM` do traçado. */
  leftRouteM: number; leftRoutePoints: number;
  /** Paragem cruzada num intervalo maior que isto entre dois pontos fica sem hora (o app não inventa). */
  maxGapMs: number;
  /** Sem ponto por mais que isto, ou fora do percurso por mais que `offRouteMaxMs`, a hipótese acaba sem evento. */
  maxSilenceMs: number; offRouteMaxMs: number;
  /** Já começou a andar em veículo mas ainda não se confirmou (fila): espera até isto longe da paragem, em vez de `nearStopMaxAgeMs`. */
  slowBoardMaxMs: number;
  /** Paragem a até isto do embarque não conta como passagem. */
  boardGuardM: number;
  /** A viagem se consolida com tantas paragens cruzadas ou tantos metros. */
  consolidateStops: number; consolidateM: number;
  /** A descida só ganha paragem se houver uma a até isto de onde os passos começaram. */
  alightMaxM: number;
}
export interface DetectionConfig { travel: Readonly<TravelModeConfig>; projection: Readonly<ProjectionConfig>; gates: Readonly<GateConfig>; tracker: Readonly<TrackerConfig> }

// a calibrar (todos)
export const DETECTION_CONFIG: Readonly<DetectionConfig> = Object.freeze({
  travel: Object.freeze({
    winMinM: 40, winMaxS: 45, openMaxS: 90,
    cadFoot: 1.0, cadStill: 0.25, footMinSteps: 25, footMinM: 10, vFootMax: 6.5,
    vFast: 5.5, fastMinM: 100, walkLo: 0.6, walkHi: 2.4,
    vehicleConfirmM: 200, footConfirmM: 100, footConfirmSteps: 60, footWeakM: 250,
  }),
  projection: Object.freeze({ backM: 60, tolM: 25, passGapM: 150, maxSpeedMs: 11, speedSlackM: 150, minWindowM: 450, movedFactor: 4, movedSlackM: 200 }),
  gates: Object.freeze({ nearStopM: 80, nearStopMaxAgeMs: 10 * 60_000, lateralMaxM: 50, lateralMin: 2, lateralOf: 3, paceMinM: 600, maxMeanSpeedMs: 14, tripEarlyMs: 2 * 60_000, tripLateMs: 15 * 60_000 }),
  tracker: Object.freeze({
    maxAccuracyM: 50, reachStopM: 60, leftRouteM: 60, leftRoutePoints: 2, maxGapMs: 3 * 60_000, maxSilenceMs: 30 * 60_000, offRouteMaxMs: 10 * 60_000, slowBoardMaxMs: 20 * 60_000, boardGuardM: 30,
    consolidateStops: 2, consolidateM: 600, alightMaxM: 150,
  }),
});
