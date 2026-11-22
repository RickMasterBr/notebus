// Guarda de ligação do diagnóstico do achado 13 (v1-e2-35): a Início mede depois de voltar a ficar descoberta, só com `diag`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const raw = readFileSync(join(__dirname, "HomeSheet.tsx"), "utf8");
const src = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s+/g, " ");

describe("HomeSheet: diagnóstico da volta (achado 13)", () => {
  it("C1: onChange registra o índice antes de descartar índice negativo", () => {
    expect(src).toMatch(/\(index: number\) => \{ if \(DIAG_SCROLL\) recordDiagEvent\(`home onChange idx=\$\{index\}`\); if \(index < 0\) return;/);
  });

  it("C2: o efeito novo começa por if (!DIAG_SCROLL) return, mede dentro do temporizador e limpa todos", () => {
    const m = /const diagVoltaRef = useRef\(covered\); useEffect\(\(\) => \{ (.*?) \}, \[covered, sheetTop\]\);/.exec(src);
    expect(m).not.toBeNull();
    const body = m![1]!;
    expect(body.startsWith("if (!DIAG_SCROLL) return;")).toBe(true);
    expect(body).toContain("diagVoltaRef.current && !covered");
    expect(body).toContain("[200, 2000, 5000, 10000, 15000]");
    expect(body).toMatch(/setTimeout\(\(\) => \{ diagBoxRef\.current\?\.measureInWindow\(/);
    expect(body).toContain("home volta${ms}ms");
    expect(body).toContain("pos=");
    expect(body).toContain("idx=");
    expect(body).toContain("box y=");
    expect(body).toContain("h=");
    expect(body).toContain("timers.forEach(clearTimeout)");
  });

  it("C3: toda chamada de recordDiagEvent do arquivo vem logo depois de if (DIAG_SCROLL)", () => {
    const calls = [...src.matchAll(/(.{0,24})recordDiagEvent\(/g)];
    expect(calls.length).toBeGreaterThan(8);
    for (const c of calls) expect(c[1]).toMatch(/if \(DIAG_SCROLL\) $/);
  });

  it("C4: a View de conteúdo leva a ref de medição e continua sem colapsar", () => {
    expect(src).toContain("const pill = useRef<View>(null); const diagBoxRef = useRef<View>(null);");
    expect(src).toContain("<View ref={diagBoxRef} style={styles.content} collapsable={false}>");
  });
});
