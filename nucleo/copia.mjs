// Cópia diária do que não dá para refazer: o gosto, as respostas do quadro, os projetos, a lista de terminais e o juízo das frases da voz.
// Fica em outra pasta deste mesmo disco: salva de arquivo estragado ou apagado, não de disco perdido. Esta cópia
// não vai para o git; o gosto e o humor vão, por outro caminho (pareamento.mjs, com o ok do dono em 22/12/2026). O índice, o consumo e o som se refazem e ficam de fora.
//   node nucleo/copia.mjs                     lista as cópias
//   node nucleo/copia.mjs restaurar <dia>     volta àquele dia, com a FAY e o núcleo fechados
import { copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASA, PASTA_CONFIG, SOQUETE, gravarJson, lerJson } from './caminhos.mjs';

export const PASTA_COPIAS = process.env.FAY_DIR ? path.join(PASTA_CONFIG, 'copias') : path.join(process.env.XDG_DATA_HOME || path.join(CASA, '.local/share'), 'fay/copias');
/** Recado ao par_do_quadro.mjs: o quadro voltou a uma cópia, e de quando ela é. Some depois de levado. */
export const VOLTOU = path.join(PASTA_CONFIG, 'quadro/voltou.json');
export const SOLTOS = ['gosto.jsonl', 'momentos.json', 'momentos-apagados.json', 'cultura.json', 'cultura-apagadas.json', 'cultura-ajuste.json', 'perfil.json', 'projetos.json', 'terminais.json', 'meus-agentes.json', 'imagens.json', 'vozes.json', 'preferencias.json', 'pronuncia.json', 'pastas.json', 'sincronia.json', 'dono.json', 'enderecos.json', 'quadro/cartoes.json'];
/** O resto do que se guarda aqui, e por que não entra. Arquivo novo tem de cair numa das duas listas: `copia.test.mjs` cobra, porque três ficaram de fora sem ninguém notar. */
export const DE_FORA = {
  'celular.json': 'tem chave', 'covil.json': 'tem chave', 'banana-chave.json': 'é chave', 'eleven-chave.json': 'é chave', 'gasto.json': 'conta antiga de volta faria o teto valer duas vezes',
  'consumo.json': 'se mede de novo', 'uso.json': 'se lê de novo', 'treino.json': 'andamento do treino, que recomeça', 'recados-vistos.json': 'vale por minutos', 'covil-sala.jsonl': 'conversa que mora no Covil',
  'quadro/voltou.json': 'recado para a sincronia', 'quadro/soltos.json': 'lista de limpeza do quadro, que se refaz',
};
/** O juízo do dono sobre as frases da voz mora ao lado de cada base, fora da pasta da FAY. É trabalho de ouvido, que não se refaz. */
const DADOS = process.env.FAY_DIR || path.join(process.env.XDG_DATA_HOME || path.join(CASA, '.local/share'), 'fay'), BASE_DA_VOZ = /^voz-treino[\w-]*$/;
const IMAGENS = path.join(PASTA_COPIAS, 'imagens'), FICAM = 30, DIA = /^\d{4}-\d\d-\d\d$/;
export const hoje = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const copias = () => { try { return readdirSync(PASTA_COPIAS).filter((n) => DIA.test(n)).sort(); } catch { return []; } };
const listar = (p) => { try { return readdirSync(p); } catch { return []; } };
/** As imagens e sons que um quadro cita, dos cartões e dos riscos. Vídeo fica de fora: até 200 MB cada, dobrados no mesmo disco (dono, 22/12/2026). */
const citadas = (cartoes) => cartoes.flatMap((c) => [c.tipo === 'video' ? null : c.arquivo, c.arquivo2, ...(c.respostas ?? []).map((r) => r.risco)]).filter(Boolean).map((n) => path.basename(n));

/** As geradas gastaram cota e não se refazem, e as referências podem ter saído do lugar. */
const doBanana = (d) => (Array.isArray(d?.itens) ? d.itens : []).flatMap((i) => [...(i.refs ?? []), ...(i.sugestao?.refs ?? []), ...(i.versoes ?? []).map((v) => v.arquivo)]).filter(Boolean).map((n) => path.basename(n));
/** As falas gastaram crédito. As provas de voz e as amostras prontas não: servem só para escolher. */
const dasVozes = (d) => (Array.isArray(d?.itens) ? d.itens : []).flatMap((i) => (i.versoes ?? []).map((v) => v.arquivo)).filter(Boolean).map((n) => path.basename(n));
/** De onde sai e para onde volta cada arquivo que uma cópia cita. */
const arquivosDe = (dia) => [[citadas(lerJson(path.join(dia, 'quadro/cartoes.json'), [])), path.join(PASTA_CONFIG, 'quadro/arquivos')], [doBanana(lerJson(path.join(dia, 'imagens.json'), {})), path.join(PASTA_CONFIG, 'imagens')], [dasVozes(lerJson(path.join(dia, 'vozes.json'), {})), path.join(PASTA_CONFIG, 'vozes')]].flatMap(([l, onde]) => l.map((n) => [n, path.join(onde, n)]));
/** Ligação em vez de cópia: não ocupa o disco de novo, e apagar um lado não leva o outro. Em disco diferente, copia. */
const ligar = (de, para) => { try { linkSync(de, para); } catch { copyFileSync(de, para + '.meio'); renameSync(para + '.meio', para); } };

const conferir = (a, nome) => { try { JSON.parse(readFileSync(a, 'utf8')); } catch { throw new Error(`O arquivo ${nome} está ilegível. As cópias de antes continuam guardadas.`); } };
/** Só o que ainda não está na cópia: o primeiro do dia vale. `comoEsta`: ao voltar, o de agora se guarda até estragado, que pode ser o motivo da volta. */
function copiarJuizos(para, comoEsta = false) {
  for (const b of listar(DADOS).filter((n) => BASE_DA_VOZ.test(n))) {
    const de = path.join(DADOS, b, 'juizo.json'), a = path.join(para, 'juizos', b + '.json'); if (!existsSync(de) || existsSync(a)) continue;
    if (!comoEsta) conferir(de, b + '/juizo.json'); mkdirSync(path.dirname(a), { recursive: true, mode: 0o700 }); copyFileSync(de, a + '.meio'); renameSync(a + '.meio', a);
  }
}

/** Uma por dia, e a do dia não se refaz: estrago à tarde não passa por cima da cópia da manhã. Devolve o dia, ou null se já havia. */
export function copiar(dia = hoje()) {
  const destino = path.join(PASTA_COPIAS, dia), meio = destino + '.meio';
  if (existsSync(destino)) { copiarJuizos(destino); return null; }
  rmSync(meio, { recursive: true, force: true }); // resto de uma cópia interrompida
  mkdirSync(path.join(meio, 'quadro'), { recursive: true, mode: 0o700 }); mkdirSync(IMAGENS, { recursive: true, mode: 0o700 });
  for (const a of SOLTOS) {
    const de = path.join(PASTA_CONFIG, a); if (!existsSync(de)) continue;
    if (a.endsWith('.json')) conferir(de, a);
    copyFileSync(de, path.join(meio, a));
  }
  copiarJuizos(meio);
  // Imagem nunca muda depois de guardada: uma vez basta para todos os dias.
  for (const [n, de] of arquivosDe(meio)) { const para = path.join(IMAGENS, n); if (existsSync(de) && !existsSync(para)) ligar(de, para); }
  renameSync(meio, destino); // só vira cópia do dia quando está inteira
  for (const velho of copias().slice(0, -FICAM)) rmSync(path.join(PASTA_COPIAS, velho), { recursive: true, force: true });
  const usadas = new Set(copias().flatMap((d) => arquivosDe(path.join(PASTA_COPIAS, d)).map(([n]) => n)));
  for (const n of listar(IMAGENS)) if (!usadas.has(n)) rmSync(path.join(IMAGENS, n), { force: true });
  return dia;
}
/** O que está em uso não se perde: vai inteiro para uma pasta "antes-de-voltar". */
export function restaurar(dia) {
  if (!DIA.test(dia ?? '') || !copias().includes(dia)) throw new Error('Não há cópia desse dia. As que existem: ' + (copias().join(', ') || 'nenhuma'));
  const de = path.join(PASTA_COPIAS, dia), antes = path.join(PASTA_COPIAS, `antes-de-voltar-${Date.now()}`);
  mkdirSync(path.join(antes, 'quadro'), { recursive: true, mode: 0o700 }); for (const p of ['quadro/arquivos', 'imagens', 'vozes']) mkdirSync(path.join(PASTA_CONFIG, p), { recursive: true, mode: 0o700 });
  copiarJuizos(antes, true); // antes de trocar qualquer coisa: a falha aqui deixava metade voltada (vistoria de 25/12/2026, M10)
  for (const a of SOLTOS) if (existsSync(path.join(PASTA_CONFIG, a))) copyFileSync(path.join(PASTA_CONFIG, a), path.join(antes, a));
  // Quem leva o quadro ao outro computador precisa saber: sem isto, o que a cópia não tem parecia tirado pelo dono, e sumia nos dois (A2).
  const lista = path.join(de, 'quadro/cartoes.json'); if (existsSync(lista)) gravarJson(VOLTOU, { feita: Math.round(statSync(lista).mtimeMs) });
  for (const a of SOLTOS) {
    if (existsSync(path.join(de, a))) copyFileSync(path.join(de, a), path.join(PASTA_CONFIG, a));
  }
  for (const n of listar(path.join(de, 'juizos')).filter((n) => n.endsWith('.json') && BASE_DA_VOZ.test(n.slice(0, -5)))) { const b = path.join(DADOS, n.slice(0, -5)); mkdirSync(b, { recursive: true }); copyFileSync(path.join(de, 'juizos', n), path.join(b, 'juizo.json')); }
  for (const [n, para] of arquivosDe(de)) if (!existsSync(para) && existsSync(path.join(IMAGENS, n))) copyFileSync(path.join(IMAGENS, n), para);
  // A janela tem as dela e gravaria por cima do que voltou: a marca diz que desta vez vale a cópia.
  const prefs = path.join(de, 'preferencias.json'); if (existsSync(prefs)) gravarJson(path.join(PASTA_CONFIG, 'preferencias.json'), { ...lerJson(prefs, {}), voltou: true });
  return antes;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , acao, dia] = process.argv;
  if (acao !== 'restaurar') console.log(copias().join('\n') || 'Nenhuma cópia ainda.');
  else {
    // Com o núcleo aberto, ele gravaria a lista dele por cima do que voltou.
    const aberto = await new Promise((ok) => { const s = net.connect(SOQUETE); s.on('connect', () => { s.destroy(); ok(true); }); s.on('error', () => ok(false)); });
    if (aberto) { console.error('O núcleo da FAY está aberto. Encerre a FAY e o núcleo antes de voltar uma cópia.'); process.exit(1); }
    try { console.log(`Voltou ao dia ${dia}. O que estava em uso ficou em ${restaurar(dia)}`); } catch (e) { console.error(e.message); process.exit(1); }
  }
}
