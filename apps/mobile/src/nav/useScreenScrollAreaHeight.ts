import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { containerHeightOf, detentMetrics } from "../sheets/scrollInset";
import { useTripPillInset } from "../ui/TripPill";
import { screenBottomSpace } from "./screenBottom";
import { useScreenEntry } from "./ScreenContext";
import { screenScrollAreaHeight } from "./screenScrollArea";

/**
 * Altura da área de rolagem para telas em moldura cheia (`useScreenEntry() !== null`) ou folhas comuns (`null`).
 * Chama os ganchos sempre na mesma ordem e mantém o piso de 80 pt usado pelas telas.
 */
export function useScreenScrollAreaHeight(
  snapPoints: readonly (string | number)[],
  handleHeight: number,
): number {
  const entry = useScreenEntry();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();

  if (entry !== null) {
    return Math.max(
      80,
      screenScrollAreaHeight({
        windowHeight: window.height,
        topInset: insets.top,
        bottomInset: 0,
        pillInset: 0,
        handleHeight,
      }),
    );
  }

  return Math.max(
    80,
    Math.round(
      detentMetrics(snapPoints, containerHeightOf(window.height, insets.top), handleHeight)[0]
        ?.scrollAreaHeight ?? 0,
    ),
  );
}

/**
 * Espaço no fim do conteúdo de telas cheias (área segura mais pílula); 0 em folha (D-506).
 */
export function useScreenBottomSpace(): number {
  const entry = useScreenEntry();
  const insets = useSafeAreaInsets();
  const pillInset = useTripPillInset();
  return screenBottomSpace(entry !== null, insets.bottom, pillInset);
}
