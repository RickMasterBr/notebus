// Aceite do contrato v1-e4-d5 (ideia 510): na tela Roteiro, responder um passo não faz a lista voltar ao topo.
// Escrito pela coordenação; o worker não o altera. Dados inventados (D-091).
// Simula o que o aparelho faz: uma lista que sai da árvore e volta nasce no topo.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { t } from "../i18n";
import { RoteiroModal } from "./RoteiroModal";

const rt = vi.hoisted(() => {
  const slots: any[] = [];
  const state = { cursor: 0, dirty: false, pending: [] as Array<() => void> };
  const changed = (a?: unknown[], b?: unknown[]) => !a || !b || a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]));
  const effect = (fn: () => void | (() => void), deps?: unknown[]) => {
    const i = state.cursor++;
    if (slots[i] && !changed(slots[i].deps, deps)) return;
    const previous = slots[i];
    slots[i] = { deps };
    state.pending.push(() => {
      previous?.cleanup?.();
      slots[i].cleanup = fn();
    });
  };
  const memo = (fn: () => unknown, deps?: unknown[]) => {
    const i = state.cursor++;
    if (!slots[i] || changed(slots[i].deps, deps)) slots[i] = { deps, value: fn() };
    return slots[i].value;
  };
  const react = {
    useState(initial: unknown) {
      const i = state.cursor++;
      if (!slots[i]) slots[i] = { value: typeof initial === "function" ? (initial as () => unknown)() : initial };
      const set = (next: unknown) => {
        const value = typeof next === "function" ? (next as (v: unknown) => unknown)(slots[i].value) : next;
        if (!Object.is(value, slots[i].value)) {
          slots[i].value = value;
          state.dirty = true;
        }
      };
      return [slots[i].value, set];
    },
    useRef(initial: unknown) {
      const i = state.cursor++;
      if (!slots[i]) slots[i] = { current: initial };
      return slots[i];
    },
    useMemo: memo,
    useCallback: (fn: unknown, deps?: unknown[]) => memo(() => fn, deps),
    useEffect: effect,
    useLayoutEffect: effect,
  };
  return { slots, state, react };
});

vi.mock("react", () => ({ ...rt.react, default: rt.react }));
vi.mock("react-native", () => ({
  KeyboardAvoidingView: "KeyboardAvoidingView",
  Modal: "Modal",
  Platform: { OS: "ios" },
  Pressable: "Pressable",
  ScrollView: "ScrollView",
  StyleSheet: { create: (s: unknown) => s, hairlineWidth: 1, absoluteFill: {}, absoluteFillObject: {} },
  Text: "Text",
  TextInput: "TextInput",
  View: "View",
}));
vi.mock("react-native-safe-area-context", () => ({ SafeAreaProvider: "SafeAreaProvider", SafeAreaView: "SafeAreaView" }));
vi.mock("../theme", () => ({
  minTouch: 44,
  radius: { md: 12 },
  space: { xs: 4, sm: 8, md: 16 },
  type: { title: {}, body: {}, bodyStrong: {}, caption: {}, label: {} },
  useTheme: () => ({ colors: {} }),
}));
vi.mock("../ui/pressed", () => ({ pressedStyle: () => null }));
vi.mock("./roteiroStore", () => ({
  carregar: async () => ({}),
  guardar: () => {},
  horaAgora: () => "08:00:00",
  exportarParaArquivo: async () => ({ ok: true }),
}));
vi.mock("./roteiroDaBuild", () => ({
  ROTEIRO_DA_BUILD: {
    build: "abc1234",
    etapa: "V1-E4",
    passos: Array.from({ length: 30 }, (_, i) => ({
      id: `P${String(i + 1).padStart(2, "0")}`,
      grupo: "Grupo inventado",
      onde: "Início",
      fazer: `Passo inventado ${i + 1}.`,
      esperado: "Algo acontece.",
    })),
  },
}));

interface Native {
  y: number;
}
let mounted = new Map<string, Native>();
let tree: unknown = null;

function walk(node: any, path: string, seen: Map<string, Native>, events: Array<() => void>): void {
  if (Array.isArray(node)) {
    node.forEach((child, i) => walk(child, `${path}/${child?.key ?? i}`, seen, events));
    return;
  }
  if (!node || typeof node !== "object") return;
  const here = `${path}:${String(node.type)}`;
  if (node.type === "ScrollView") {
    let native = mounted.get(here);
    const isNew = !native;
    native ??= { y: node.props.contentOffset?.y ?? 0 };
    seen.set(here, native);
    const handle = {
      scrollTo: (to: { y?: number }) => {
        native.y = to?.y ?? 0;
      },
    };
    const ref = node.props.ref;
    if (typeof ref === "function") ref(handle);
    else if (ref) ref.current = handle;
    if (isNew) {
      events.push(() => {
        node.props.onLayout?.({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 600 } } });
        node.props.onContentSizeChange?.(390, 3000);
      });
    }
  }
  walk(node.props?.children, here, seen, events);
}

async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn++) {
    rt.state.cursor = 0;
    rt.state.dirty = false;
    tree = RoteiroModal({ visible: true, onClose: () => {} });
    const seen = new Map<string, Native>();
    const events: Array<() => void> = [];
    walk(tree, "", seen, events);
    mounted = seen;
    events.forEach((e) => e());
    rt.state.pending.splice(0).forEach((e) => e());
    await Promise.resolve();
    await Promise.resolve();
    if (!rt.state.dirty) return;
  }
  throw new Error("a tela não estabilizou");
}

function findAll(node: any, match: (n: any) => boolean, out: any[] = []): any[] {
  if (Array.isArray(node)) node.forEach((c) => findAll(c, match, out));
  else if (node && typeof node === "object") {
    if (match(node)) out.push(node);
    findAll(node.props?.children, match, out);
  }
  return out;
}

const press = async (label: string) => {
  const [button] = findAll(tree, (n) => n.type === "Pressable" && n.props.accessibilityLabel === label);
  expect(button, `botão "${label}"`).toBeDefined();
  button.props.onPress();
  await settle();
};

const rowLabel = (id: string, n: number, estado: "a_fazer" | "passou" | "falhou" | "nao_deu" = "a_fazer") =>
  t("roteiro.row.a11y", { id, state: t(`roteiro.state.${estado}`), task: `Passo inventado ${n}.` });

/** A lista é a ScrollView que contém as linhas dos passos. */
function list(): { node: any; native: Native } {
  const prefix = t("roteiro.row.a11y", { id: "P01", state: "", task: "" }).split("P01")[0]!;
  const found: Array<{ node: any; native: Native }> = [];
  const visit = (node: any, path: string) => {
    if (Array.isArray(node)) return node.forEach((c, i) => visit(c, `${path}/${c?.key ?? i}`));
    if (!node || typeof node !== "object") return;
    const here = `${path}:${String(node.type)}`;
    const rows = findAll(node.props?.children, (n) => String(n.props?.accessibilityLabel ?? "").startsWith(`${prefix}P01`));
    if (node.type === "ScrollView" && rows.length > 0) found.push({ node, native: mounted.get(here)! });
    visit(node.props?.children, here);
  };
  visit(tree, "");
  expect(found).toHaveLength(1);
  return found[0]!;
}

async function scrollListTo(y: number): Promise<void> {
  const { node, native } = list();
  native.y = y;
  const event = { nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 390, height: 3000 }, layoutMeasurement: { width: 390, height: 600 } } };
  node.props.onScroll?.(event);
  node.props.onScrollEndDrag?.(event);
  node.props.onMomentumScrollEnd?.(event);
  await settle();
}

beforeEach(async () => {
  rt.slots.length = 0;
  rt.state.pending.length = 0;
  mounted = new Map();
  await settle();
});

describe("Roteiro: a lista fica onde estava (ideia 510)", () => {
  it("abre no topo", () => {
    expect(list().native.y).toBe(0);
  });

  it("marco Falhou, toco Guardar e a lista fica onde estava", async () => {
    await scrollListTo(700);
    await press(rowLabel("P12", 12));
    await press(t("roteiro.action.falhou"));
    await press(t("roteiro.action.guardar"));
    expect(list().native.y).toBe(700);
  });

  it("o mesmo com Passou, com Não deu e com Voltar, e a posição nova vale na vez seguinte", async () => {
    await scrollListTo(700);
    await press(rowLabel("P12", 12));
    await press(t("roteiro.action.passou"));
    expect(list().native.y).toBe(700);

    await scrollListTo(900);
    await press(rowLabel("P15", 15));
    await press(t("roteiro.action.nao_deu"));
    expect(list().native.y).toBe(900);

    await press(rowLabel("P16", 16));
    await press(t("roteiro.back"));
    expect(list().native.y).toBe(900);
  });
});
