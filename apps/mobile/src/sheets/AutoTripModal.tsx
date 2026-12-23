/**
 * Tela "Viagem automática" (D-562), aberta de Ajustes. Usa `Modal` do react-native, como o Roteiro, sem mexer na pilha de
 * folhas. Abaixo das posições, os palpites para conferir e o placar (D-563). O `ToastHost` da Início fica por trás do `Modal`:
 * este mostra o mesmo aviso, com o Desfazer, por cima desta tela.
 */
import { Linking, Modal, ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { AUTO_TRIP_POSITIONS, POSITION_DETAIL, POSITION_NAME, type AutoTripRefusal } from "../data/autoTrip";
import { autoTrip } from "../data/autoTripNative";
import { useAutoTrip } from "../data/useAutoTrip";
import type { GuessesValue } from "../data/useGuesses";
import { type MessageKey, t } from "../i18n";
import { space, type, useTheme } from "../theme";
import { GroupedList, GroupedRow } from "../ui/GroupedList";
import { NoticeCard } from "../ui/NoticeCard";
import { ScreenTopBar } from "../ui/ScreenTopBar";
import { ToastHost } from "../ui/ToastHost";
import { AutoTripGuesses } from "./AutoTripGuesses";

const REFUSAL: Record<AutoTripRefusal, { title: MessageKey; body: MessageKey; settings: boolean }> = {
  location: { title: "auto_trip.refused.location", body: "auto_trip.refused.location_path", settings: true },
  motion: { title: "auto_trip.refused.motion", body: "auto_trip.refused.motion_path", settings: true },
  failed: { title: "auto_trip.failed", body: "auto_trip.failed_body", settings: false },
};

export function AutoTripModal({ visible, onClose, guesses }: { visible: boolean; onClose: () => void; guesses: GuessesValue }) {
  const { colors } = useTheme();
  const { position, refusal, busy } = useAutoTrip();
  const notice = refusal ? REFUSAL[refusal] : null;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]}>
          <ScreenTopBar title={t("auto_trip.title")} variant="modal" onBack={onClose} />
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={[type.body, { color: colors.textSecondary }]}>{t("auto_trip.intro")}</Text>
            <GroupedList>
              {AUTO_TRIP_POSITIONS.map((p, i) => {
                const name = t(POSITION_NAME[p]);
                const detail = t(POSITION_DETAIL[p]);
                const current = p === position;
                const canChoose = p !== "on" && !current && !busy;
                return (
                  <GroupedRow
                    key={p}
                    title={name}
                    detail={detail}
                    accessory={current ? "value" : "none"}
                    value={t("auto_trip.current")}
                    accessibilityLabel={t(current ? "auto_trip.row.a11y_current" : "auto_trip.row.a11y", { name, detail })}
                    onPress={canChoose ? () => void autoTrip.choose(p) : undefined}
                    isLast={i === AUTO_TRIP_POSITIONS.length - 1}
                  />
                );
              })}
            </GroupedList>
            {notice ? (
              <NoticeCard
                title={t(notice.title)}
                body={t(notice.body)}
                accessibilityLabel={`${t(notice.title)}. ${t(notice.body)}`}
                onPress={notice.settings ? () => void Linking.openSettings() : undefined}
              />
            ) : null}
            <AutoTripGuesses guesses={guesses} />
          </ScrollView>
          <ToastHost />
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: space.md, gap: space.md },
});
