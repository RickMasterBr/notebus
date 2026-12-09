import { View } from "react-native";
import { useScreenBottomSpace } from "./useScreenScrollAreaHeight";

/** Espaçador no fim do conteúdo em telas cheias para o último item ficar alcançável acima da pílula (D-506). */
export function ScreenBottomSpacer() {
  const height = useScreenBottomSpace();
  if (height === 0) return null;
  return (
    <View
      style={{ height }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
