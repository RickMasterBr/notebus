const rotulo = (c) => /^\s*(C\d+)\b/i.exec(c)?.[1].toUpperCase();

// pura: restaura o texto inteiro do criterio quando o worker entregou so o rotulo Cn ou um comeco do texto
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
      if (comeco.length === 1 && (!r || criterios.filter((c) => rotulo(c) === r).length === 1)) alvo = comeco[0];
    }
    if (alvo === undefined) return item;
    alterados.push({ indice, original });
    return { ...item, criterio: alvo };
  });
  return { itens: novos, alterados };
};
