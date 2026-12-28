// O gosto e o humor (e o quadro, em par_do_quadro.mjs), iguais nos dois computadores (dono, 22/12/2026). Viajam pelo repositório das memórias, em comum-fay/, como
// listas em que só se acrescenta: o Git junta as linhas dos dois lados sem conflito. O que se apaga vira uma linha que diz isso.
import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PASTA_CONFIG } from './caminhos.mjs';
import { perfil, trocarPerfil } from './aprendiz.mjs';
import { apagados, momentos, trocarMomentos } from './momentos.mjs';
import { apagadas, cultura, trocarCultura } from './cultura.mjs';
import { temSegredo } from './segredos.mjs';

const GOSTO = path.join(PASTA_CONFIG, 'gosto.jsonl');
const linhas = (f) => { try { return readFileSync(f, 'utf8').split('\n').filter((l) => { try { return !!JSON.parse(l); } catch { return false; } }); } catch { return []; } };
// Nos valores, e não na linha: as aspas do JSON fariam um título com a palavra "senha" parecer uma senha.
const limpa = (o) => !temSegredo(Object.values(o).filter((v) => typeof v === 'string').join('\n'));
const acrescentar = (f, novas) => { if (novas.length) appendFileSync(f, novas.join('\n') + '\n', { mode: 0o600 }); };

export class Pareamento {
  constructor(memorias, quadro = null) { this.quadro = quadro; this.pasta = path.join(memorias, 'comum-fay'); this.gosto = path.join(this.pasta, 'gosto.jsonl'); this.humor = path.join(this.pasta, 'humor.jsonl'); this.licoes = path.join(this.pasta, 'perfil.jsonl'); this.cultura = path.join(this.pasta, 'cultura.jsonl'); }
  /** Daqui para o repositório. Devolve quantos registros ficaram por parecerem ter senha. */
  levar() {
    mkdirSync(this.pasta, { recursive: true, mode: 0o700 });
    const la = new Set(linhas(this.gosto)), daqui = linhas(GOSTO).filter((l) => !la.has(l)), vao = daqui.filter((l) => limpa(JSON.parse(l)));
    acrescentar(this.gosto, vao);
    const humor = linhas(this.humor).map((l) => JSON.parse(l)), tem = new Set(humor.map((m) => m.id)), foi = new Set(humor.map((m) => m.apagou));
    const novos = momentos().filter((m) => !tem.has(m.id)), bons = novos.filter(limpa);
    acrescentar(this.humor, [...bons, ...apagados().filter((id) => !foi.has(id)).map((apagou) => ({ apagou }))].map((m) => JSON.stringify(m)));
    // Lição muda (mais um dia, corrigida): cada versão é uma linha, e quem lê fica com a mais nova.
    const p = perfil(), jaForam = new Set(linhas(this.licoes)), idos = new Set([...jaForam].map((l) => JSON.parse(l).apagou)), licoes = p.itens.filter((i) => !jaForam.has(JSON.stringify(i)));
    const boas = licoes.filter((i) => limpa({ licao: i.licao, ...i.provas.map((x) => x.trecho) }));
    acrescentar(this.licoes, [...boas, ...p.apagados.filter((a) => !idos.has(a.id)).map((a) => ({ apagou: a.id, licao: a.licao }))].map((x) => JSON.stringify(x)));
    // Cultura: como a lição, cada versão da ficha é uma linha, e a esquecida vira uma linha que diz isso, com o nome.
    const jaCultura = new Set(linhas(this.cultura)), fichas = cultura().filter((c) => !jaCultura.has(JSON.stringify(c))), limpas = fichas.filter(limpa);
    acrescentar(this.cultura, [...limpas.map((c) => JSON.stringify(c)), ...apagadas().map((a) => JSON.stringify({ apagou: a.id, nome: a.nome, quando: a.quando })).filter((l) => !jaCultura.has(l))]);
    return daqui.length - vao.length + novos.length - bons.length + licoes.length - boas.length + fichas.length - limpas.length + (this.quadro?.levar() ?? 0);
  }
  /** Do repositório para cá, depois de o Git juntar. Só escreve se mudou alguma coisa. */
  trazer() {
    const aqui = linhas(GOSTO), tem = new Set(aqui), novas = [...new Set(linhas(this.gosto))].filter((l) => !tem.has(l));
    if (novas.length) {
      const quando = (l) => JSON.parse(l).quando ?? 0;
      writeFileSync(GOSTO + '.tmp', [...aqui, ...novas].sort((a, b) => quando(a) - quando(b)).join('\n') + '\n', { mode: 0o600 }); renameSync(GOSTO + '.tmp', GOSTO);
    }
    const humor = linhas(this.humor).map((l) => JSON.parse(l));
    trocarMomentos(humor.filter((m) => m.id && m.tirada), humor.flatMap((m) => m.apagou ?? []));
    const licoes = linhas(this.licoes).map((l) => JSON.parse(l));
    trocarPerfil(licoes.filter((i) => i.id && i.licao && Array.isArray(i.dias) && Array.isArray(i.provas)), licoes.filter((a) => a.apagou).map((a) => ({ id: a.apagou, licao: a.licao ?? '' })));
    const fichas = linhas(this.cultura).map((l) => JSON.parse(l));
    trocarCultura(fichas.filter((c) => c.id && c.nome && c.oque && ['fila', 'vale'].includes(c.estado)), fichas.filter((c) => c.apagou).map((c) => ({ id: c.apagou, nome: c.nome ?? '', quando: c.quando })));
    this.quadro?.trazer();
  }
}
