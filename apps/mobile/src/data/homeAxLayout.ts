import { axAt } from "../ui/componentRules";

export interface HomeAxLayout {
  shortcuts: "row" | "list";
  register: "floating" | "bar";
}

/**
 * Do AX4 em diante (`AX_FONT_SCALE`), os atalhos do Início passam para lista vertical e o botão Registrar
 * vira uma barra de largura inteira no fim do detent pequeno (D-398).
 */
export function homeAxLayout(fontScale: number): HomeAxLayout {
  if (axAt(fontScale)) {
    return { shortcuts: "list", register: "bar" };
  }
  return { shortcuts: "row", register: "floating" };
}
