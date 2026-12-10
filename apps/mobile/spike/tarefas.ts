/**
 * Tarefas de fundo do NoteBus Spike (SPK-10). Definidas no escopo do módulo, antes de registrar a tela:
 * o iOS pode acordar o app fechado só para entregar um ponto ou um evento de região, sem tela nenhuma.
 */
import * as Battery from "expo-battery";
import { File, Paths } from "expo-file-system";
import * as Location from "expo-location";
import { Pedometer } from "expo-sensors";
import * as TaskManager from "expo-task-manager";
import { AppState } from "react-native";
import { ARQUIVO_DO_LOG, type Paragem, atividadesDetectadas, lerParagens, linhaDoLog, regioesMaisProximas } from "./logica";

export const TAREFA_CONTINUO = "spk10-continuo";
export const TAREFA_GEOCERCA = "spk10-geocerca";
export const ARQUIVO_PARAGENS = "spk10-paragens.json";
const ARQUIVO_MODO = "spk10-modo.txt";
const ARQUIVO_REGIOES = "spk10-regioes.txt";

export type Modo = "continuo30" | "continuo150" | "geocerca";

let telaMontada = false;
let ultimoInstante: number | null = null;

export const marcarTelaMontada = (): void => {
  telaMontada = true;
};
export const zerarUltimoInstante = (): void => {
  ultimoInstante = null;
};

export const arquivo = (nome: string): File => new File(Paths.document, nome);
const mensagem = (e: unknown): string => (e instanceof Error ? e.message : String(e));

function lerTexto(nome: string): string | null {
  try {
    const f = arquivo(nome);
    return f.exists ? f.textSync() : null;
  } catch {
    return null;
  }
}

export function escreverTexto(nome: string, texto: string): void {
  const f = arquivo(nome);
  if (!f.exists) f.create();
  f.write(texto);
}

/** Acrescenta uma linha ao log; nunca lança (um erro de gravação não pode derrubar a tarefa). */
export function gravar(registro: object): void {
  try {
    const f = arquivo(ARQUIVO_DO_LOG);
    if (!f.exists) f.create();
    f.write(linhaDoLog(registro), { append: true });
  } catch {
    // sem onde gravar: nada a fazer
  }
}

export const lerModo = (): Modo | "" => (lerTexto(ARQUIVO_MODO) ?? "") as Modo | "";
export const salvarModo = (modo: Modo | ""): void => escreverTexto(ARQUIVO_MODO, modo);

export function paragensSalvas(): Paragem[] | null {
  const texto = lerTexto(ARQUIVO_PARAGENS);
  if (!texto) return null;
  try {
    return lerParagens(texto);
  } catch {
    return null;
  }
}

/** Registra as 20 paragens mais perto do ponto, só se o conjunto mudou; devolve quantas regiões ficaram ativas. */
export async function registrarRegioes(paragens: readonly Paragem[], lat: number, lon: number, motivo: string): Promise<number> {
  const regioes = regioesMaisProximas(paragens, { lat, lon });
  const chave = regioes
    .map((r) => r.identifier)
    .sort()
    .join(",");
  if (chave === lerTexto(ARQUIVO_REGIOES)) return regioes.length;
  await Location.startGeofencingAsync(TAREFA_GEOCERCA, regioes);
  escreverTexto(ARQUIVO_REGIOES, chave);
  gravar({ t: "regioes", motivo, quantas: regioes.length, ids: regioes.map((r) => r.identifier), gravadoEm: Date.now() });
  return regioes.length;
}

export const esquecerRegioes = (): void => escreverTexto(ARQUIVO_REGIOES, "");

/** Estado do app, tela, bateria, atividade e passos desde o registro anterior; cada falha vira um campo `...Erro`. */
async function extras(instante: number): Promise<Record<string, unknown>> {
  const r: Record<string, unknown> = { app: AppState.currentState, tela: telaMontada };
  try {
    r.bateria = await Battery.getBatteryLevelAsync();
  } catch (e) {
    r.bateriaErro = mensagem(e);
  }
  try {
    const a = await Location.getMotionActivityAsync();
    r.atividade = atividadesDetectadas(a.activities);
    r.atividadeEm = a.timestamp;
  } catch (e) {
    r.atividadeErro = mensagem(e);
  }
  if (ultimoInstante === null || instante <= ultimoInstante) {
    r.passosErro = "sem_intervalo";
  } else {
    try {
      r.passos = (await Pedometer.getStepCountAsync(new Date(ultimoInstante), new Date(instante))).steps;
    } catch (e) {
      r.passosErro = mensagem(e);
    }
  }
  ultimoInstante = Math.max(ultimoInstante ?? 0, instante);
  return r;
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TAREFA_CONTINUO, async ({ data, error }) => {
  if (error) {
    gravar({ t: "erro_tarefa", tarefa: TAREFA_CONTINUO, mensagem: error.message, gravadoEm: Date.now() });
    return;
  }
  const modo = lerModo();
  for (const loc of data?.locations ?? []) {
    const ex = await extras(loc.timestamp);
    gravar({
      t: "ponto",
      modo,
      instante: loc.timestamp,
      gravadoEm: Date.now(),
      lat: loc.coords.latitude,
      lon: loc.coords.longitude,
      precisao: loc.coords.accuracy,
      velocidade: loc.coords.speed,
      rumo: loc.coords.heading,
      altitude: loc.coords.altitude,
      ...ex,
    });
  }
});

TaskManager.defineTask<{ eventType: Location.GeofencingEventType; region: Location.LocationRegion }>(
  TAREFA_GEOCERCA,
  async ({ data, error }) => {
    if (error) {
      gravar({ t: "erro_tarefa", tarefa: TAREFA_GEOCERCA, mensagem: error.message, gravadoEm: Date.now() });
      return;
    }
    if (!data?.region) return;
    const { eventType, region } = data;
    const instante = Date.now();
    const paragens = paragensSalvas();
    const ex = await extras(instante);
    gravar({
      t: "regiao",
      modo: "geocerca",
      evento: eventType === Location.GeofencingEventType.Enter ? "entrada" : "saida",
      paragem: region.identifier ?? null,
      nome: paragens?.find((p) => p.id === region.identifier)?.nome ?? null,
      instante,
      gravadoEm: instante,
      ...ex,
    });
    if (eventType === Location.GeofencingEventType.Enter && paragens) {
      try {
        await registrarRegioes(paragens, region.latitude, region.longitude, `entrada ${region.identifier ?? ""}`);
      } catch (e) {
        gravar({ t: "erro_tarefa", tarefa: TAREFA_GEOCERCA, mensagem: mensagem(e), gravadoEm: Date.now() });
      }
    }
  },
);
