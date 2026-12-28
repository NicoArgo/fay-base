// Projeto = pasta + nome + cor. A cor sai, nesta ordem, da escolha do dono, da regra do Zorin Flow (se houver) e da paleta.
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { CASA, PASTA_CONFIG, gravarJson, lerJson } from './caminhos.mjs';

const ARQUIVO = path.join(PASTA_CONFIG, 'projetos.json');
const REGRAS = path.join(CASA, '.config', 'zorin-flow', 'dir_rules.json');
// Sem o cinza e o branco: apagados demais para separar projeto de projeto.
export const CORES = ['#2ec4d6', '#ff7800', '#9141ac', '#9ac43c', '#e9639a', '#3584e4', '#f6d32d', '#e01b24', '#26a269', '#865e3c'];
const RAIZES = (process.env.FAY_RAIZES || path.join(CASA, 'github')).split(':');

// Como o dono chama cada um, quando a pasta tem outro nome: é o que ele diz em voz alta. O lápis da FAY vale mais.
const NOMES = {};

/** Projeto solto na pasta pessoal: só o que tem git ou CLAUDE.md, para não listar Downloads e Vídeos. */
export function daCasa(casa = CASA) {
  let nomes = []; try { nomes = readdirSync(casa, { withFileTypes: true }); } catch { return []; }
  return nomes.filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => path.join(casa, d.name)).filter((p) => existsSync(path.join(p, '.git')) || existsSync(path.join(p, 'CLAUDE.md')));
}
/** Outras pastas onde há projetos, em ~/.config/fay/pastas.json: no Pop!_OS, a Área de trabalho, posta pelo instalador. Só quando ditas: varrer tudo achava pasta velha com nome repetido, que confundia a voz. */
const ditas = () => { const l = lerJson(path.join(PASTA_CONFIG, 'pastas.json'), []); return (Array.isArray(l) ? l : []).filter((p) => typeof p === 'string').map((p) => p.replace(/^~(?=\/)/, CASA)); };
/** Os projetos dessas pastas, direto ou dentro de uma que os junta ("Jogos/Labirinto"). */
export function dasDitas(pastas = ditas()) {
  const dentro = (p) => { try { return readdirSync(p, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'node_modules').map((d) => path.join(p, d.name)); } catch { return []; } };
  const projeto = (p) => existsSync(path.join(p, '.git')) || existsSync(path.join(p, 'CLAUDE.md'));
  return pastas.flatMap(dentro).flatMap((p) => (projeto(p) ? [p] : dentro(p).filter(projeto)));
}
/** Todas as pastas de projeto: as de ~/github, as da casa e as das pastas ditas. */
export function pastasDeProjeto() {
  const saida = [];
  for (const raiz of RAIZES) {
    try { for (const d of readdirSync(raiz, { withFileTypes: true })) if (d.isDirectory() && !d.name.startsWith('.')) saida.push(path.join(raiz, d.name)); } catch { /* raiz que não existe nesta máquina */ }
  }
  return process.env.FAY_RAIZES ? saida : [...saida, ...daCasa(), ...dasDitas()];
}

export const corValida = (c) => /^#[0-9a-f]{6}$/i.test(c || '');

/** A cor menos usada, para dois projetos abertos não saírem iguais enquanto houver cor livre. */
export function corLivre(usadas) {
  const n = (c) => usadas.filter((u) => u.toLowerCase() === c).length;
  return CORES.reduce((melhor, c) => (n(c) < n(melhor) ? c : melhor), CORES[0]);
}

export class Projetos {
  constructor() { this.salvos = lerJson(ARQUIVO, {}); }
  salvar() { gravarJson(ARQUIVO, this.salvos); }

  /** Todos: os já usados e as pastas de ~/github, dos mexidos por último para os mais antigos. */
  listar() {
    const vistos = new Map();
    for (const p of pastasDeProjeto()) vistos.set(p, {});
    for (const [pasta, s] of Object.entries(this.salvos)) if (existsSync(pasta)) vistos.set(pasta, s);
    return [...vistos].map(([pasta, s]) => {
      let mexido = 0;
      try { mexido = statSync(pasta).mtimeMs; } catch { /* sumiu entre listar e medir */ }
      return { pasta, nome: s.nome || this.nomePadrao(pasta), cor: s.cor || null, usado: s.usado || 0, mexido };
    }).sort((a, b) => b.usado - a.usado || b.mexido - a.mexido);
  }
  nomePadrao(pasta) { return pasta === CASA ? 'Pasta pessoal' : NOMES[path.basename(pasta)] ?? path.basename(pasta); }
  /** O nome de agora, para terminal guardado antes de a pasta ganhar nome. */
  atual(p) { return { ...p, nome: this.salvos[p.pasta]?.nome || this.nomePadrao(p.pasta) }; }

  /** O projeto pronto para uso; na primeira vez ganha cor e fica guardado. */
  usar(pasta) {
    const p = path.resolve(pasta);
    if (!existsSync(p) || !statSync(p).isDirectory()) throw new Error('Essa pasta não existe mais.');
    const s = this.salvos[p] ?? {};
    if (!s.cor) {
      const regra = (lerJson(REGRAS, {}).rules || []).find((r) => r.enabled !== false && r.path === p);
      s.cor = corValida(regra?.accent) ? regra.accent : corLivre(Object.values(this.salvos).map((x) => x.cor || ''));
      s.nome ||= regra?.name;
    }
    s.usado = Date.now();
    this.salvos[p] = s; this.salvar();
    return { pasta: p, nome: s.nome || this.nomePadrao(p), cor: s.cor };
  }
  ajustar(pasta, { nome, cor }) {
    const s = this.salvos[pasta];
    if (!s) throw new Error('Projeto desconhecido.');
    if (cor !== undefined) { if (!corValida(cor)) throw new Error('Cor inválida.'); s.cor = cor; }
    if (nome !== undefined) s.nome = String(nome).trim().slice(0, 60) || undefined;
    this.salvar();
    return { pasta, nome: s.nome || this.nomePadrao(pasta), cor: s.cor };
  }
}
