/**
 * A pé × em veículo (R-02). Puro: porta do `travelMode.ts` do Fable (13/11/2026), com os números em `detectionConfig.ts`.
 * Três regras: (1) uma janela só é classificada depois de acumular deslocamento ou tempo; (2) veículo mede-se pelo progresso no
 * traçado, a pé mede-se pelo deslocamento no plano; (3) com pedômetro os passos decidem; sem ele, só velocidade alta prova
 * veículo e a caminhada fica "provável" (pergunta, nunca grava nem apaga).
 */
import { DETECTION_CONFIG, type TravelModeConfig } from "./detectionConfig.ts";

export type TravelState = "unknown" | "vehicle" | "foot" | "foot_probable";
export interface TravelSample { atS: number; progress: number; xy: { x: number; y: number } | null; /** passos desde o ponto anterior; `null` sem pedômetro */ steps: number | null }
export interface TravelMemory {
  state: TravelState;
  anchor: { atS: number; progress: number; xy: { x: number; y: number } | null } | null;
  steps: number; haveSteps: boolean;
  vehicleM: number; footM: number; footSteps: number; weakFootM: number;
  vehicleOnsetS: number | null; vehicleOnsetProgress: number | null; footOnsetS: number | null;
}
export const initialTravelMemory = (): TravelMemory => ({ state: "unknown", anchor: null, steps: 0, haveSteps: true, vehicleM: 0, footM: 0, footSteps: 0, weakFootM: 0, vehicleOnsetS: null, vehicleOnsetProgress: null, footOnsetS: null });

type Kind = "veh" | "foot" | "weak_foot" | "none";
function windowKind(dd: number, moved: number, dt: number, steps: number | null, c: TravelModeConfig): Kind {
  const v = dt > 0 ? dd / dt : 0, vp = dt > 0 ? moved / dt : 0;
  if (steps !== null) {
    const cad = steps / dt;
    if (cad >= c.cadFoot && Math.max(v, vp) < c.vFootMax && (moved >= c.footMinM || steps >= c.footMinSteps)) return "foot";
    if (cad < c.cadStill && dd >= c.winMinM) return "veh";
    if (dd >= c.fastMinM && v >= c.vFast && cad < c.cadFoot) return "veh";
    return "none";
  }
  if (dd >= c.fastMinM && v >= c.vFast) return "veh";
  const m = Math.max(dd, moved);
  if (m >= c.winMinM && c.walkLo <= m / dt && m / dt <= c.walkHi) return "weak_foot";
  return "none";
}

/** Devolve a memória nova depois de um ponto. Não muta a entrada. */
export function feedTravelMode(mem: TravelMemory, s: TravelSample, c: TravelModeConfig = DETECTION_CONFIG.travel): TravelMemory {
  if (mem.anchor === null) return { ...mem, anchor: { atS: s.atS, progress: s.progress, xy: s.xy }, steps: 0, haveSteps: true };
  const haveSteps = mem.haveSteps && s.steps !== null;
  const steps = mem.steps + (s.steps ?? 0);
  const a = mem.anchor, dt = s.atS - a.atS, dd = Math.max(0, s.progress - a.progress);
  const moved = s.xy && a.xy ? Math.hypot(s.xy.x - a.xy.x, s.xy.y - a.xy.y) : dd;
  const open: TravelMemory = { ...mem, steps, haveSteps };
  const need = haveSteps ? c.winMinM : c.fastMinM;
  if (Math.max(dd, moved) < need && dt < c.winMaxS) return open;
  if (haveSteps && dt > 0 && c.cadStill <= steps / dt && steps / dt < c.cadFoot && dd < c.fastMinM && dt < c.openMaxS) return open;
  const k = windowKind(dd, moved, dt, haveSteps ? steps : null, c);
  if (k === "none" && !haveSteps && Math.max(dd, moved) < c.fastMinM && Math.max(dd, moved) >= c.winMinM && dt < c.openMaxS) return open;
  const next: TravelMemory = { ...open, anchor: { atS: s.atS, progress: s.progress, xy: s.xy }, steps: 0, haveSteps: true };
  if (k === "veh") {
    if (mem.vehicleM === 0) { next.vehicleOnsetS = a.atS; next.vehicleOnsetProgress = a.progress; }
    next.vehicleM = mem.vehicleM + dd; next.footM = 0; next.footSteps = 0; next.weakFootM = 0; next.footOnsetS = null;
    if (next.vehicleM >= c.vehicleConfirmM) next.state = "vehicle";
  } else if (k === "foot") {
    if (mem.footM === 0 && mem.footSteps === 0) next.footOnsetS = a.atS;
    next.footM = mem.footM + Math.max(dd, moved); next.footSteps = mem.footSteps + steps; next.vehicleM = 0; next.vehicleOnsetS = null; next.vehicleOnsetProgress = null;
    if (next.footM >= c.footConfirmM || next.footSteps >= c.footConfirmSteps) next.state = "foot";
  } else if (k === "weak_foot") {
    if (mem.weakFootM === 0) next.footOnsetS = a.atS;
    next.weakFootM = mem.weakFootM + Math.max(dd, moved);
    if (next.weakFootM >= c.footWeakM) next.state = "foot_probable";
  }
  return next;
}
