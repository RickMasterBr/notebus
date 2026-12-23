/**
 * A câmera do mapa do Início em volta da vista "a pé" (D-577): guarda na memória o que se via antes, para voltar a isso, e diz
 * quando o centro do mapa pode ser gravado como "última posição do mapa". Durante a vista não pode: o centro diria onde a pessoa
 * anda. Puro. Fora da vista (`idle`) tudo é gravado como sempre.
 */
export interface CameraSpot {
  /** Oeste, sul, leste, norte do que se vê. */
  bounds: [number, number, number, number];
  bearing: number;
  pitch: number;
}

export interface WalkCamera {
  phase: "idle" | "walking" | "restoring";
  /** Em `idle`, a última câmera vista; depois, a de antes da vista. `null` = o mapa ainda não se moveu desde que abriu. */
  before: CameraSpot | null;
}

export const IDLE_CAMERA: WalkCamera = { phase: "idle", before: null };

/** Quanto se espera a câmera voltar (o voo dura 800 ms) antes de o mapa ser o de sempre. */
export const RESTORE_MS = 2_000;

export const walkStarts = (camera: WalkCamera): WalkCamera => ({ phase: "walking", before: camera.before });
export const walkEnds = (camera: WalkCamera): WalkCamera => ({ phase: "restoring", before: camera.before });
/** Passou `RESTORE_MS`; se nesse meio-tempo outra vista começou, ela continua. */
export const walkSettles = (camera: WalkCamera): WalkCamera => (camera.phase === "restoring" ? { phase: "idle", before: camera.before } : camera);

/** O mapa parou numa câmera nova: `save` diz se o centro pode ser gravado. */
export function regionSeen(camera: WalkCamera, spot: CameraSpot | null, byUser: boolean): { camera: WalkCamera; save: boolean } {
  // Voltando, a câmera de antes já está gravada, e um aviso atrasado da vista não pode tomar o lugar dela; o dedo da pessoa pode.
  if (camera.phase === "walking" || (camera.phase === "restoring" && !byUser)) return { camera, save: false };
  return { camera: { phase: "idle", before: spot ?? camera.before }, save: true };
}
