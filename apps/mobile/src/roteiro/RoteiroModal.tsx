/**
 * Modal do Roteiro desta build (v1-e2-34, ideia 313).
 * Usa `Modal` do react-native sem alterar a pilha de folhas (`stack.ts`).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { type MessageKey, t } from "../i18n";
import { minTouch, radius, space, type, useTheme } from "../theme";
import { pressedStyle } from "../ui/pressed";
import {
  type EstadoPasso,
  type Passo,
  type ResultadoValor,
  type Resultados,
  agrupar,
  parseRoteiro,
  registrar,
  resumo,
} from "./roteiro";
import { ROTEIRO_DA_BUILD } from "./roteiroDaBuild";
import { carregar, exportarParaArquivo, guardar, horaAgora } from "./roteiroStore";

type TelaInterna =
  | { kind: "lista" }
  | { kind: "passo"; passo: Passo }
  | { kind: "falhou"; passo: Passo };

const ESTADO_KEY: Record<EstadoPasso, MessageKey> = {
  a_fazer: "roteiro.state.a_fazer",
  passou: "roteiro.state.passou",
  falhou: "roteiro.state.falhou",
  nao_deu: "roteiro.state.nao_deu",
};

export function RoteiroModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const roteiro = useMemo(() => parseRoteiro(ROTEIRO_DA_BUILD), []);
  const [resultados, setResultados] = useState<Resultados>({});
  const [tela, setTela] = useState<TelaInterna>({ kind: "lista" });
  const [falhouTexto, setFalhouTexto] = useState("");
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const listScrollRef = useRef<ScrollView>(null);
  const listScrollYRef = useRef(0);

  useEffect(() => {
    if (!visible || !roteiro) {
      listScrollYRef.current = 0;
      return;
    }
    let cancelled = false;
    listScrollYRef.current = 0;
    listScrollRef.current?.scrollTo({ y: 0, animated: false });
    setTela({ kind: "lista" });
    setExportError(null);
    void carregar(roteiro.build).then((loaded) => {
      if (!cancelled) setResultados(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, roteiro]);

  if (!roteiro) return null;

  const resumoAtual = resumo(roteiro, resultados);
  const grupos = agrupar(roteiro, resultados);

  const registrarPasso = (id: string, resultado: ResultadoValor, texto?: string) => {
    const novo = {
      id,
      resultado,
      quando: horaAgora(),
      ...(texto !== undefined ? { texto } : {}),
    };
    const next = registrar(resultados, novo);
    setResultados(next);
    guardar(roteiro.build, next);
    setTela({ kind: "lista" });
  };

  const handleExportar = async () => {
    if (exporting) return;
    setExportError(null);
    setExporting(true);
    try {
      const outcome = await exportarParaArquivo(roteiro, resultados);
      if (!outcome.ok) {
        setExportError(t("roteiro.export.error"));
      }
    } finally {
      setExporting(false);
    }
  };

  const handleRequestClose = () => {
    if (tela.kind === "falhou") {
      setTela({ kind: "passo", passo: tela.passo });
    } else if (tela.kind === "passo") {
      setTela({ kind: "lista" });
    } else {
      onClose();
    }
  };

  const estadoColor = (estado: EstadoPasso): string => {
    if (estado === "passou") return colors.accent;
    if (estado === "falhou") return colors.danger;
    if (estado === "nao_deu") return colors.warning;
    return colors.textSecondary;
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleRequestClose}
    >
      <SafeAreaProvider>
        <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]}>
          <View style={[styles.topBar, { borderBottomColor: colors.divider }]}>
            {tela.kind === "lista" ? (
              <Text accessibilityRole="header" style={[type.title, styles.topTitle, { color: colors.text }]}>
                {t("settings.roteiro.row")}
              </Text>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("roteiro.back")}
                onPress={handleRequestClose}
                style={({ pressed }) => [styles.navButton, pressedStyle(pressed)]}
              >
                <Text style={[type.bodyStrong, { color: colors.accent }]}>{t("roteiro.back")}</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("roteiro.close")}
              onPress={onClose}
              style={({ pressed }) => [styles.navButton, pressedStyle(pressed)]}
            >
              <Text style={[type.bodyStrong, { color: colors.accent }]}>{t("roteiro.close")}</Text>
            </Pressable>
          </View>

          {tela.kind === "lista" && (
            <View style={styles.body}>
              <View style={[styles.summaryHeader, { borderBottomColor: colors.divider, backgroundColor: colors.surface }]}>
                <Text style={[type.caption, { color: colors.textSecondary }]}>
                  {t("roteiro.build_header", { build: roteiro.build, etapa: roteiro.etapa })}
                </Text>
                <Text style={[type.bodyStrong, { color: colors.text }]}>
                  {t("roteiro.summary", {
                    done: resumoAtual.feitos,
                    total: resumoAtual.total,
                    failed: resumoAtual.falhou,
                  })}
                </Text>
              </View>

              <ScrollView
                ref={listScrollRef}
                contentContainerStyle={styles.scrollContent}
                scrollEventThrottle={16}
                onScroll={(e) => {
                  listScrollYRef.current = e.nativeEvent.contentOffset.y;
                }}
                onContentSizeChange={() => {
                  listScrollRef.current?.scrollTo({
                    y: listScrollYRef.current,
                    animated: false,
                  });
                }}
              >
                {grupos.map((grupo) => (
                  <View key={grupo.grupo} style={styles.groupSection}>
                    <Text accessibilityRole="header" style={[type.label, styles.groupTitle, { color: colors.textSecondary }]}>
                      {grupo.grupo}
                    </Text>
                    <View style={[styles.groupBox, { borderColor: colors.divider, backgroundColor: colors.surface }]}>
                      {grupo.passos.map(({ passo, estado }, index) => {
                        const stateLabel = t(ESTADO_KEY[estado]);
                        const hasBorder = index < grupo.passos.length - 1;
                        return (
                          <Pressable
                            key={passo.id}
                            accessibilityRole="button"
                            accessibilityLabel={t("roteiro.row.a11y", {
                              id: passo.id,
                              state: stateLabel,
                              task: passo.fazer,
                            })}
                            onPress={() => setTela({ kind: "passo", passo })}
                            style={({ pressed }) => [
                              styles.stepRow,
                              hasBorder && {
                                borderBottomWidth: StyleSheet.hairlineWidth,
                                borderBottomColor: colors.divider,
                              },
                              pressedStyle(pressed),
                            ]}
                          >
                            <View style={styles.stepRowTop}>
                              <Text style={[type.bodyStrong, { color: colors.text }]}>{passo.id}</Text>
                              <Text style={[type.label, { color: estadoColor(estado) }]}>{stateLabel}</Text>
                            </View>
                            <Text style={[type.body, { color: colors.textSecondary }]}>{passo.fazer}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </ScrollView>

              <View style={[styles.footer, { borderTopColor: colors.divider, backgroundColor: colors.surface }]}>
                {exportError ? (
                  <Text accessibilityLiveRegion="polite" style={[type.caption, { color: colors.danger }]}>
                    {exportError}
                  </Text>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("roteiro.action.exportar")}
                  disabled={exporting}
                  onPress={() => void handleExportar()}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    { backgroundColor: colors.accent },
                    exporting && { opacity: 0.5 },
                    pressedStyle(pressed, exporting),
                  ]}
                >
                  <Text style={[type.bodyStrong, { color: colors.onAccent }]}>
                    {t("roteiro.action.exportar")}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {tela.kind === "passo" && (
            <ScrollView contentContainerStyle={styles.scrollContent}>
              <View style={styles.stepHeader}>
                <Text accessibilityRole="header" style={[type.title, { color: colors.text }]}>
                  {t("roteiro.step.title", { id: tela.passo.id })}
                </Text>
                <Text style={[type.caption, { color: colors.textSecondary }]}>{tela.passo.grupo}</Text>
              </View>

              <View style={[styles.detailCard, { backgroundColor: colors.surface, borderColor: colors.divider }]}>
                <Text style={[type.label, { color: colors.textSecondary }]}>{t("roteiro.label.onde")}</Text>
                <Text style={[type.body, { color: colors.text }]}>{tela.passo.onde}</Text>
              </View>

              <View style={[styles.detailCard, { backgroundColor: colors.surface, borderColor: colors.divider }]}>
                <Text style={[type.label, { color: colors.textSecondary }]}>{t("roteiro.label.fazer")}</Text>
                <Text style={[type.body, { color: colors.text }]}>{tela.passo.fazer}</Text>
              </View>

              <View style={[styles.detailCard, { backgroundColor: colors.surface, borderColor: colors.divider }]}>
                <Text style={[type.label, { color: colors.textSecondary }]}>{t("roteiro.label.esperado")}</Text>
                <Text style={[type.body, { color: colors.text }]}>{tela.passo.esperado}</Text>
              </View>

              <View style={styles.actionsColumn}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("roteiro.action.passou")}
                  onPress={() => registrarPasso(tela.passo.id, "passou")}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    { backgroundColor: colors.accent },
                    pressedStyle(pressed),
                  ]}
                >
                  <Text style={[type.bodyStrong, { color: colors.onAccent }]}>
                    {t("roteiro.action.passou")}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("roteiro.action.falhou")}
                  onPress={() => {
                    setFalhouTexto(resultados[tela.passo.id]?.texto ?? "");
                    setTela({ kind: "falhou", passo: tela.passo });
                  }}
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    { backgroundColor: colors.surface, borderColor: colors.danger },
                    pressedStyle(pressed),
                  ]}
                >
                  <Text style={[type.bodyStrong, { color: colors.danger }]}>
                    {t("roteiro.action.falhou")}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("roteiro.action.nao_deu")}
                  onPress={() => registrarPasso(tela.passo.id, "nao_deu")}
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    { backgroundColor: colors.surface, borderColor: colors.divider },
                    pressedStyle(pressed),
                  ]}
                >
                  <Text style={[type.bodyStrong, { color: colors.text }]}>
                    {t("roteiro.action.nao_deu")}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          )}

          {tela.kind === "falhou" && (
            <KeyboardAvoidingView
              style={styles.body}
              behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
              <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                <View style={styles.stepHeader}>
                  <Text accessibilityRole="header" style={[type.title, { color: colors.text }]}>
                    {t("roteiro.step.title", { id: tela.passo.id })}
                  </Text>
                  <Text style={[type.body, { color: colors.textSecondary }]}>{tela.passo.fazer}</Text>
                </View>

                <View style={styles.fieldBlock}>
                  <Text style={[type.label, { color: colors.textSecondary }]}>
                    {t("roteiro.falhou.prompt")}
                  </Text>
                  <TextInput
                    multiline
                    value={falhouTexto}
                    onChangeText={setFalhouTexto}
                    placeholder={t("roteiro.falhou.prompt")}
                    placeholderTextColor={colors.textSecondary}
                    accessibilityLabel={t("roteiro.falhou.prompt")}
                    textAlignVertical="top"
                    style={[
                      type.body,
                      styles.notesInput,
                      {
                        color: colors.text,
                        backgroundColor: colors.surface,
                        borderColor: colors.divider,
                      },
                    ]}
                  />
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("roteiro.action.guardar")}
                  onPress={() =>
                    registrarPasso(
                      tela.passo.id,
                      "falhou",
                      falhouTexto.length > 0 ? falhouTexto : undefined,
                    )
                  }
                  style={({ pressed }) => [
                    styles.primaryButton,
                    { backgroundColor: colors.accent },
                    pressedStyle(pressed),
                  ]}
                >
                  <Text style={[type.bodyStrong, { color: colors.onAccent }]}>
                    {t("roteiro.action.guardar")}
                  </Text>
                </Pressable>
              </ScrollView>
            </KeyboardAvoidingView>
          )}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  body: {
    flex: 1,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    minHeight: minTouch,
  },
  topTitle: {
    flex: 1,
  },
  navButton: {
    minHeight: minTouch,
    minWidth: minTouch,
    justifyContent: "center",
    paddingHorizontal: space.xs,
  },
  summaryHeader: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: space.xs,
  },
  scrollContent: {
    padding: space.md,
    gap: space.md,
  },
  groupSection: {
    gap: space.xs,
  },
  groupTitle: {
    paddingHorizontal: space.xs,
  },
  groupBox: {
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  stepRow: {
    minHeight: minTouch,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    gap: space.xs,
  },
  stepRowTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  footer: {
    padding: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: space.sm,
  },
  stepHeader: {
    gap: space.xs,
  },
  detailCard: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.xs,
  },
  actionsColumn: {
    gap: space.sm,
    paddingTop: space.xs,
  },
  primaryButton: {
    minHeight: 50,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  secondaryButton: {
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  fieldBlock: {
    gap: space.xs,
  },
  notesInput: {
    minHeight: 140,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: space.md,
  },
});
