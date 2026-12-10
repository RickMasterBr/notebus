/**
 * Entrada do NoteBus Spike (SPK-10, só na build `variante: spike`; o `ios.yml` troca o `main` do `package.json`).
 * As tarefas de fundo vêm antes da tela: o iOS pode abrir o app fechado só para entregar um evento.
 */
import "./tarefas";
import { registerRootComponent } from "expo";
import SpikeApp from "./SpikeApp";

registerRootComponent(SpikeApp);
