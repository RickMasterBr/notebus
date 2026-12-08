const rotulo = (c) => /^\s*(C\d+)\b/i.exec(c)?.[1].toUpperCase();
const corpo = (c) => c.trim().replace(/^C\d+(?:\s+|[:.-]\s*)/i, '').trim();
const rotuloUnico = (r, lista) => !r || lista.filter((c) => rotulo(c) === r).length === 1;

// pura: restaura o texto inteiro do criterio quando o worker entregou so o rotulo Cn, um comeco ou o texto sem prefixo
export const normalizarCriterios = (itens, criterios) => {
  if (!Array.isArray(itens) || !Array.isArray(criterios)) return { itens, alterados: [] };
  const alterados = [];
  const novos = itens.map((item, indice) => {
    const original = item?.criterio;
    const texto = String(original ?? '').trim();
    if (criterios.some((c) => c.trim() === texto)) return item;
    let alvo;
    if (/^C\d+$/i.test(texto)) {
      const doRotulo = criterios.filter((c) => rotulo(c) === texto.toUpperCase());
      if (doRotulo.length === 1) alvo = doRotulo[0];
    } else if (texto.length >= 2) {
      const comeco = criterios.filter((c) => c.startsWith(texto));
      const r = rotulo(texto);
      if (comeco.length === 1 && rotuloUnico(r, criterios)) alvo = comeco[0];
      if (alvo === undefined && r && corpo(texto).length >= 4 && rotuloUnico(r, criterios)) {
        const doMesmoRotulo = criterios.filter((c) => rotulo(c) === r && corpo(c).startsWith(corpo(texto)));
        if (doMesmoRotulo.length === 1) alvo = doMesmoRotulo[0];
      }
      if (alvo === undefined && !r && texto.length >= 4) {
        const exatos = criterios.filter((c) => Boolean(rotulo(c)) && corpo(c) === texto);
        if (exatos.length === 1 && rotuloUnico(rotulo(exatos[0]), criterios)) alvo = exatos[0];
        else if (texto.length >= 6) {
          const comecos = criterios.filter((c) => Boolean(rotulo(c)) && corpo(c).startsWith(texto));
          if (comecos.length === 1 && rotuloUnico(rotulo(comecos[0]), criterios)) alvo = comecos[0];
        }
      }
    }
    if (alvo === undefined) return item;
    alterados.push({ indice, original });
    return { ...item, criterio: alvo };
  });
  return { itens: novos, alterados };
};
