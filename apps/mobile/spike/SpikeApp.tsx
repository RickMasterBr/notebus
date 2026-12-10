/**
 * Tela única do NoteBus Spike (SPK-10): três modos de rastreio, Parar, Carregar paragens e Exportar log.
 * Descartável: vive só na branch `spike/spk10` (D-487) e nunca entra na `main`.
 */
import * as Battery from "expo-battery";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as Location from "expo-location";
import { Pedometer } from "expo-sensors";
import { useCallback, useEffect, useState } from "react";
import { AppState, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { ARQUIVO_DO_LOG, lerParagens } from "./logica";
import {
  ARQUIVO_PARAGENS,
  type Modo,
  TAREFA_CONTINUO,
  TAREFA_GEOCERCA,
  arquivo,
  escreverTexto,
  esquecerRegioes,
  gravar,
  lerModo,
  marcarTelaMontada,
  paragensSalvas,
  registrarRegioes,
  salvarModo,
  zerarUltimoInstante,
} from "./tarefas";

const NOME_DO_MODO: Record<Modo, string> = {
  continuo30: "Contínuo 30 m",
  continuo150: "Contínuo 150 m",
  geocerca: "Geocerca",
};

type Estado = {
  modo: Modo | "";
  continuoAtivo: boolean;
  geocercaAtiva: boolean;
  paragens: number;
  bateria: string;
  linhas: number;
  ultima: string;
  permissoes: string;
};

const mensagem = (e: unknown): string => (e instanceof Error ? e.message : String(e));

async function lerEstado(): Promise<Estado> {
  let linhas = 0;
  let ultima = "";
  try {
    const f = arquivo(ARQUIVO_DO_LOG);
    if (f.exists) {
      const texto = f.textSync().trimEnd();
      const todas = texto ? texto.split("\n") : [];
      linhas = todas.length;
      ultima = (todas[todas.length - 1] ?? "").slice(0, 160);
    }
  } catch (e) {
    ultima = `erro ao ler o log: ${mensagem(e)}`;
  }
  let bateria = "?";
  try {
    bateria = `${Math.round((await Battery.getBatteryLevelAsync()) * 100)}%`;
  } catch {
    // sem bateria no simulador
  }
  const fg = await Location.getForegroundPermissionsAsync();
  const bg = await Location.getBackgroundPermissionsAsync();
  return {
    modo: lerModo(),
    continuoAtivo: await Location.hasStartedLocationUpdatesAsync(TAREFA_CONTINUO).catch(() => false),
    geocercaAtiva: await Location.hasStartedGeofencingAsync(TAREFA_GEOCERCA).catch(() => false),
    paragens: paragensSalvas()?.length ?? 0,
    bateria,
    linhas,
    ultima,
    permissoes: `primeiro plano: ${fg.status} · sempre: ${bg.status}`,
  };
}

async function pararTudo(): Promise<void> {
  if (await Location.hasStartedLocationUpdatesAsync(TAREFA_CONTINUO).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(TAREFA_CONTINUO);
  }
  if (await Location.hasStartedGeofencingAsync(TAREFA_GEOCERCA).catch(() => false)) {
    await Location.stopGeofencingAsync(TAREFA_GEOCERCA);
  }
  esquecerRegioes();
}

/** Pede as permissões na ordem do roteiro (0.3 e 0.4) e devolve o que o iOS respondeu. */
async function pedirPermissoes(): Promise<Record<string, unknown>> {
  const r: Record<string, unknown> = {};
  r.primeiroPlano = (await Location.requestForegroundPermissionsAsync()).status;
  r.sempre = (await Location.requestBackgroundPermissionsAsync()).status;
  try {
    r.passosPermissao = (await Pedometer.requestPermissionsAsync()).status;
    r.passosDisponivel = await Pedometer.isAvailableAsync();
  } catch (e) {
    r.passosErro = mensagem(e);
  }
  try {
    await Location.getMotionActivityAsync();
    r.atividade = "ok";
  } catch (e) {
    r.atividadeErro = mensagem(e);
  }
  return r;
}

export default function SpikeApp() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const atualizar = useCallback(() => {
    lerEstado()
      .then(setEstado)
      .catch((e) => setAviso(`erro ao ler o estado: ${mensagem(e)}`));
  }, []);

  useEffect(() => {
    marcarTelaMontada();
    gravar({ t: "tela_aberta", app: AppState.currentState, gravadoEm: Date.now() });
    atualizar();
    const id = setInterval(atualizar, 5000);
    const sub = AppState.addEventListener("change", (s) => {
      gravar({ t: "app_estado", app: s, gravadoEm: Date.now() });
      if (s === "active") atualizar();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [atualizar]);

  const agir = useCallback(
    async (acao: () => Promise<string>) => {
      if (ocupado) return;
      setOcupado(true);
      try {
        setAviso(await acao());
      } catch (e) {
        setAviso(`erro: ${mensagem(e)}`);
        gravar({ t: "erro_tela", mensagem: mensagem(e), gravadoEm: Date.now() });
      } finally {
        setOcupado(false);
        atualizar();
      }
    },
    [ocupado, atualizar],
  );

  const iniciar = (modo: Modo) =>
    agir(async () => {
      await pararTudo();
      const permissoes = await pedirPermissoes();
      if (permissoes.primeiroPlano !== "granted") return "sem permissão de localização: nada foi iniciado";
      zerarUltimoInstante();
      if (modo === "geocerca") {
        const paragens = paragensSalvas();
        if (!paragens) return "carregue as paragens antes da Geocerca";
        const aqui = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        salvarModo(modo);
        gravar({ t: "inicio", modo, gravadoEm: Date.now(), lat: aqui.coords.latitude, lon: aqui.coords.longitude, ...permissoes });
        const n = await registrarRegioes(paragens, aqui.coords.latitude, aqui.coords.longitude, "inicio");
        return `Geocerca ligada: ${n} regiões perto de você`;
      }
      salvarModo(modo);
      gravar({ t: "inicio", modo, gravadoEm: Date.now(), ...permissoes });
      await Location.startLocationUpdatesAsync(TAREFA_CONTINUO, {
        accuracy: Location.Accuracy.BestForNavigation,
        distanceInterval: modo === "continuo30" ? 30 : 150,
        activityType: Location.ActivityType.OtherNavigation,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
      });
      return `${NOME_DO_MODO[modo]} ligado`;
    });

  const parar = () =>
    agir(async () => {
      const modo = lerModo();
      await pararTudo();
      salvarModo("");
      gravar({ t: "parada", modo, gravadoEm: Date.now() });
      return "parado";
    });

  const carregarParagens = () =>
    agir(async () => {
      const r = await DocumentPicker.getDocumentAsync({ type: "application/json", copyToCacheDirectory: true });
      const asset = r.assets?.[0];
      if (r.canceled || !asset) return "nenhum arquivo escolhido";
      const texto = await new File(asset.uri).text();
      const paragens = lerParagens(texto);
      escreverTexto(ARQUIVO_PARAGENS, texto);
      esquecerRegioes();
      gravar({ t: "paragens", quantas: paragens.length, gravadoEm: Date.now() });
      return `${paragens.length} paragens carregadas`;
    });

  const exportar = () =>
    agir(async () => {
      const f = arquivo(ARQUIVO_DO_LOG);
      if (!f.exists) return "o log está vazio";
      await Share.share({ url: f.uri });
      return "log exportado";
    });

  const ativo = estado?.modo ? NOME_DO_MODO[estado.modo] : "nenhum";
  const botoes: [string, () => void][] = [
    ["Contínuo 30 m", () => iniciar("continuo30")],
    ["Contínuo 150 m", () => iniciar("continuo150")],
    ["Geocerca", () => iniciar("geocerca")],
    ["Parar", parar],
    ["Carregar paragens", carregarParagens],
    ["Exportar log", exportar],
  ];

  return (
    <ScrollView contentContainerStyle={estilos.tela}>
      <Text style={estilos.titulo}>NoteBus Spike</Text>
      <Text style={estilos.linha}>Modo: {ativo}</Text>
      <Text style={estilos.linha}>
        Tarefas: contínuo {estado?.continuoAtivo ? "ligado" : "desligado"} · geocerca {estado?.geocercaAtiva ? "ligada" : "desligada"}
      </Text>
      <Text style={estilos.linha}>Paragens carregadas: {estado?.paragens ?? 0}</Text>
      <Text style={estilos.linha}>Bateria: {estado?.bateria ?? "?"}</Text>
      <Text style={estilos.linha}>Linhas no log: {estado?.linhas ?? 0}</Text>
      <Text style={estilos.linha}>Permissões: {estado?.permissoes ?? "?"}</Text>
      <Text style={estilos.pequeno}>Último registro: {estado?.ultima || "nenhum"}</Text>
      <Text style={estilos.pequeno}>Build: {process.env.EXPO_PUBLIC_BUILD_SHA ?? "N/D"}</Text>
      {botoes.map(([rotulo, acao]) => (
        <Pressable
          key={rotulo}
          accessibilityRole="button"
          disabled={ocupado}
          onPress={acao}
          style={({ pressed }) => [estilos.botao, (pressed || ocupado) && estilos.botaoApertado]}
        >
          <Text style={estilos.botaoTexto}>{rotulo}</Text>
        </Pressable>
      ))}
      <View style={estilos.aviso}>
        <Text style={estilos.linha}>{aviso}</Text>
      </View>
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  tela: { padding: 20, paddingTop: 64, gap: 8 },
  titulo: { fontSize: 24, fontWeight: "700", marginBottom: 8 },
  linha: { fontSize: 16 },
  pequeno: { fontSize: 12, color: "#555" },
  botao: { backgroundColor: "#1E5AA8", borderRadius: 10, paddingVertical: 14, alignItems: "center", marginTop: 8 },
  botaoApertado: { opacity: 0.5 },
  botaoTexto: { color: "#FFFFFF", fontSize: 17, fontWeight: "600" },
  aviso: { marginTop: 12, minHeight: 40 },
});
