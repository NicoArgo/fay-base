// O disco do computador: o que ocupa (pasta, jogo, programa, cache, lixeira) e o que dá para apagar daqui.
// Nada apaga sozinho: toda ação vem de um clique na janela, com o comando à vista (regra 1 do projeto; voz não aprova).
// O que é do dono vai para a lixeira; de vez, só cache, pelo comando da própria ferramenta, e a lixeira em si.
import { execFile } from 'node:child_process';
import { accessSync, constants, existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { statfs } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASA, PASTA_CLAUDE, PASTA_CONFIG } from './caminhos.mjs';

const VALE = 10 * 60e3; // medir a pasta pessoal fria leva perto de 100 s (22/12/2026): não se mede de novo a cada visita
const MOSTRA = 200, GRANDE_MB = 200, ARQUIVOS = 60;
const FERRAMENTA_DA_STEAM = /^(Proton\b|Steam Linux Runtime|Steamworks Common)/;
const CACHES = [
  { id: 'uv', nome: 'Pacotes Python do uv', pasta: '.cache/uv', comando: ['uv', 'cache', 'clean'] },
  { id: 'pip', nome: 'Pacotes Python do pip', pasta: '.cache/pip', comando: ['pip', 'cache', 'purge'] },
  { id: 'npm', nome: 'Pacotes do npm', pasta: '.npm/_cacache', comando: ['npm', 'cache', 'clean', '--force'] },
];

const dentro = (p, de) => p === de || p.startsWith(de.endsWith('/') ? de : de + '/');
/** O comando como se digitaria no terminal: é o que a janela mostra antes do clique. */
export const mostrar = (argv) => argv.map((a) => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a.replace(/'/g, `'\\''`)}'`)).join(' ');

/**
 * Por que este caminho não se apaga daqui, ou '' se pode. `guardados`: [[caminho, motivo]]; `fixas`: as pastas padrão
 * (Documentos, Downloads); `projetos`: as pastas dos projetos da FAY. Dentro de um projeto pode: `node_modules` é dele.
 */
export function protegido(alvo, { casa, guardados = [], fixas = [], projetos = [] }) {
  if (typeof alvo !== 'string' || !path.isAbsolute(alvo) || alvo.includes('\0')) return 'Caminho inválido.';
  const p = path.resolve(alvo);
  if (!dentro(p, casa) || p === casa) return 'Fora da sua pasta pessoal.';
  if (!path.relative(casa, p).includes('/') && path.basename(p).startsWith('.')) return 'Pasta de configuração: entre nela e escolha o que apagar.';
  if (fixas.includes(p)) return 'Pasta padrão do sistema: entre nela e escolha o que apagar.';
  for (const [g, motivo] of guardados) { if (dentro(p, g)) return 'Protegido: ' + motivo + '.'; if (dentro(g, p)) return 'Dentro dela fica protegido: ' + motivo + '.'; }
  for (const j of projetos) if (dentro(j, p)) return p === j ? 'É um projeto da FAY: entre nele e escolha o que apagar.' : 'Tem projeto da FAY dentro.';
  return '';
}
/** As linhas do `du -0 -k`: [{ kb, caminho }]. Nome de arquivo pode ter quebra de linha, por isso o separador nulo. */
export function lerDu(saida) {
  return saida.split('\0').flatMap((l) => { const i = l.indexOf('\t'); return i > 0 ? [{ kb: Number(l.slice(0, i)), caminho: l.slice(i + 1) }] : []; });
}
/** Um `appmanifest_*.acf` da Steam. */
export function lerAcf(texto) {
  const de = (k) => texto.match(new RegExp(`^\\s*"${k}"\\s+"([^"]*)"`, 'mi'))?.[1] ?? '';
  const id = de('appid'), nome = de('name');
  return /^\d+$/.test(id) && nome ? { id, nome, kb: Math.round(Number(de('SizeOnDisk') || 0) / 1024), ferramenta: FERRAMENTA_DA_STEAM.test(nome) } : null;
}
/** As bibliotecas da Steam, do `libraryfolders.vdf`. */
export const bibliotecasDe = (vdf) => [...vdf.matchAll(/^\s*"path"\s+"([^"]+)"/gmi)].map(([, p]) => p.replace(/\\\\/g, '\\'));
/** A lista do `flatpak list --columns=application,name,size,installation`, com LC_ALL=C: tamanho em unidade decimal. */
export function lerFlatpak(saida) {
  const VEZES = { bytes: 1, kB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12 };
  return saida.split('\n').flatMap((l) => {
    const [id, nome, tamanho = '', onde = ''] = l.split('\t'), m = tamanho.trim().match(/^([\d.,]+)[^\w.,]*([A-Za-z]+)$/); // entre o número e a unidade vem um espaço que não quebra, e no LC_ALL=C ele sai como "?"
    return id && /^[\w.-]+$/.test(id) && nome ? [{ id, nome, kb: m && VEZES[m[2]] ? Math.round(Number(m[1].replace(',', '.')) * VEZES[m[2]] / 1024) : null, onde: onde.trim() === 'user' ? 'user' : 'system' }] : [];
  });
}

const rodar = (p, args, o = {}) => new Promise((ok, nao) => execFile(p, args, { timeout: 180000, maxBuffer: 256e6, ...o }, (e, s, err) => (e ? nao(Object.assign(e, { saida: s, stderr: err })) : ok(s))));
/** A última linha do que o programa reclamou, sem o "Command failed" do Node na frente. */
const queixa = (e) => (String(e.stderr || '').trim().split('\n').pop() || (e.killed ? 'Passou do prazo.' : e.message)).slice(0, 240);
const acha = (nome, env) => (env.PATH ?? '').split(':').filter(Boolean).map((d) => path.join(d, nome)).find((f) => { try { accessSync(f, constants.X_OK); return true; } catch { return false; } });
const livreMB = async (onde) => { try { const f = await statfs(onde); return Math.round(f.bavail * f.bsize / 2 ** 20); } catch { return null; } };

export class Disco {
  #casa; #env; #projetos; #guardados; #fixas; #lixeira;
  #pastas = new Map(); #medindo = new Map(); #resumo = null; #arquivos = null; #agindo = false;
  /** `env()` e `projetos()` são lidos a cada uso: o ambiente e a lista de projetos mudam com a FAY aberta. */
  constructor({ casa = CASA, env = () => process.env, projetos = () => [], guardados } = {}) {
    this.#casa = realpathSync(casa); this.#env = env; this.#projetos = projetos;
    const c = (...p) => path.join(this.#casa, ...p);
    this.#lixeira = path.join(env().XDG_DATA_HOME && dentro(env().XDG_DATA_HOME, this.#casa) ? env().XDG_DATA_HOME : c('.local/share'), 'Trash');
    this.#guardados = guardados ?? [
      [PASTA_CONFIG, 'dados da FAY'], [c('.local/share/fay'), 'memórias, vozes e cópias da FAY'], [PASTA_CLAUDE, 'conversas e ajustes do Claude'], [c('.claude.json'), 'ajustes do Claude'],
      [fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, ''), 'o código da FAY'], [c('Área de trabalho/Master Claude'), 'a central das regras'],
      // O cache do Hugging Face guarda o modelo da voz dela junto dos outros (tools/instalar-voz.sh): até separar um do outro, fica inteiro.
      [c('.cache/huggingface'), 'tem os modelos da voz da Fay'], [c('.gemini'), 'ajustes do Antigravity'],
      [c('.ssh'), 'suas chaves'], [c('.gnupg'), 'suas chaves'], [c('.local/share/keyrings'), 'suas senhas'], [this.#lixeira, 'a lixeira se esvazia pelo botão dela'],
    ];
    try { this.#fixas = [...readFileSync(c('.config/user-dirs.dirs'), 'utf8').matchAll(/^XDG_\w+_DIR="\$HOME\/([^"]+)"/gm)].map(([, p]) => c(p)); } catch { this.#fixas = []; }
  }
  get casa() { return this.#casa; }
  #motivo(p) { return protegido(p, { casa: this.#casa, guardados: this.#guardados, fixas: this.#fixas, projetos: this.#projetos() }); }
  /** O `du` reclama de pasta sem permissão e sai com erro, mas o que mediu vale: fica marcado como incompleto. */
  async #du(args) {
    try { return { linhas: lerDu(await rodar('nice', ['-n', '19', 'du', '-x', '-k', '-0', ...args])), incompleto: false }; }
    catch (e) { if (!e.saida) throw new Error('Não consegui medir: ' + queixa(e)); return { linhas: lerDu(e.saida), incompleto: true }; }
  }
  async #total(pasta) { return existsSync(pasta) ? (await this.#du(['-s', '--', pasta]).catch(() => null))?.linhas.at(-1)?.kb ?? null : null; }
  /** Os filhos diretos de uma pasta, com tamanho: [{ nome, caminho, kb }], do maior para o menor. */
  async #filhos(pasta) {
    if (!existsSync(pasta)) return [];
    const { linhas } = await this.#du(['-a', '-d', '1', '--', pasta]).catch(() => ({ linhas: [] }));
    return linhas.filter((l) => l.caminho !== pasta).map((l) => ({ nome: path.basename(l.caminho), caminho: l.caminho, kb: l.kb })).sort((a, b) => b.kb - a.kb);
  }
  #item = (l) => { let pasta = false; try { pasta = lstatSync(l.caminho).isDirectory(); } catch { /* sumiu depois de medido */ } return { ...l, pasta, protegido: this.#motivo(l.caminho), comando: mostrar(['gio', 'trash', '--', l.caminho]) }; };

  /** O que há numa pasta da pasta pessoal, do maior para o menor. Uma medida por pasta de cada vez, e guardada por 10 min. */
  pasta({ pasta = this.#casa, deNovo = false } = {}) {
    let real; try { real = realpathSync(pasta); } catch { return Promise.reject(new Error('Essa pasta não existe mais.')); }
    if (!dentro(real, this.#casa)) return Promise.reject(new Error('Só mostro o que está na sua pasta pessoal.'));
    const tem = this.#pastas.get(real);
    if (!deNovo && tem && Date.now() - tem.quando < VALE) return Promise.resolve(tem);
    if (this.#medindo.has(real)) return this.#medindo.get(real);
    const p = (async () => {
      const { linhas, incompleto } = await this.#du(['-a', '-d', '1', '--', real]);
      const todos = linhas.filter((l) => l.caminho !== real).sort((a, b) => b.kb - a.kb), resto = todos.slice(MOSTRA);
      const r = { quando: Date.now(), pasta: real, casa: this.#casa, kb: linhas.find((l) => l.caminho === real)?.kb ?? todos.reduce((s, l) => s + l.kb, 0), incompleto,
        itens: todos.slice(0, MOSTRA).map((l) => this.#item({ nome: path.basename(l.caminho), ...l })), outros: { n: resto.length, kb: resto.reduce((s, l) => s + l.kb, 0) } };
      this.#pastas.set(real, r);
      return r;
    })().finally(() => this.#medindo.delete(real));
    this.#medindo.set(real, p);
    return p;
  }
  /** Os maiores arquivos da pasta pessoal, pelo que ocupam no disco. */
  arquivos({ deNovo = false } = {}) {
    if (!deNovo && this.#arquivos && Date.now() - this.#arquivos.quando < VALE) return Promise.resolve(this.#arquivos);
    return this.#chave('arquivos', async () => {
      let s; try { s = await rodar('nice', ['-n', '19', 'find', this.#casa, '-xdev', '-type', 'f', '-size', `+${GRANDE_MB}M`, '-printf', '%k\\t%p\\0']); } catch (e) { if (!e.saida) throw new Error('Não consegui procurar: ' + queixa(e)); s = e.saida; }
      const itens = lerDu(s).sort((a, b) => b.kb - a.kb).slice(0, ARQUIVOS).map((l) => this.#item({ nome: path.basename(l.caminho), ...l }));
      return (this.#arquivos = { quando: Date.now(), casa: this.#casa, minimo: GRANDE_MB, itens });
    });
  }
  #chave(k, f) { if (!this.#medindo.has(k)) this.#medindo.set(k, f().finally(() => this.#medindo.delete(k))); return this.#medindo.get(k); }

  #steam() {
    const c = (...p) => path.join(this.#casa, ...p), vistas = new Set(), jogos = new Map();
    for (const raiz of [c('.var/app/com.valvesoftware.Steam/.local/share/Steam'), c('.local/share/Steam'), c('.steam/steam')]) {
      let libs = [raiz]; try { libs = libs.concat(bibliotecasDe(readFileSync(path.join(raiz, 'steamapps/libraryfolders.vdf'), 'utf8'))); } catch { continue; }
      for (const lib of libs) {
        let pasta; try { pasta = realpathSync(path.join(lib, 'steamapps')); } catch { continue; }
        if (vistas.has(pasta)) continue; vistas.add(pasta);
        for (const n of readdirSync(pasta)) if (/^appmanifest_\d+\.acf$/.test(n)) try { const j = lerAcf(readFileSync(path.join(pasta, n), 'utf8')); if (j && !j.ferramenta) jogos.set(j.id, { id: j.id, nome: j.nome, kb: j.kb, onde: 'Steam', comando: mostrar(['xdg-open', 'steam://uninstall/' + j.id]) }); } catch { /* manifesto pela metade */ }
      }
    }
    return [...jogos.values()];
  }
  async #programas() {
    const env = this.#env();
    if (!acha('flatpak', env)) return [];
    const [lista, dados] = await Promise.all([
      rodar('flatpak', ['list', '--app', '--columns=application,name,size,installation'], { timeout: 20000, env: { ...env, LC_ALL: 'C' } }).then(lerFlatpak).catch((e) => { console.error('disco: flatpak:', queixa(e)); return []; }),
      this.#filhos(path.join(this.#casa, '.var/app')),
    ]);
    const de = new Map(dados.map((d) => [d.nome, d.kb]));
    return lista.map((p) => ({ ...p, dados: de.get(p.id) ?? 0, comando: mostrar(this.#desinstalar(p)) })).sort((a, b) => (b.kb ?? 0) + b.dados - (a.kb ?? 0) - a.dados);
  }
  #desinstalar = (p) => ['flatpak', 'uninstall', '-y', '--noninteractive', p.onde === 'user' ? '--user' : '--system', p.id];

  /** Lixeira, caches, jogos e programas. Leva segundos com o disco frio; fica guardado por 10 min e some depois de cada limpeza. */
  resumo({ deNovo = false } = {}) {
    if (!deNovo && this.#resumo && Date.now() - this.#resumo.quando < VALE) return Promise.resolve(this.#resumo);
    return this.#chave('resumo', async () => {
      const env = this.#env(), c = (...p) => path.join(this.#casa, ...p);
      const [lixeira, caches, garrafas, soltos, programas, livre] = await Promise.all([
        this.#total(this.#lixeira),
        Promise.all(CACHES.map(async (x) => ({ id: x.id, nome: x.nome, kb: await this.#total(c(x.pasta)), tem: !!acha(x.comando[0], env), comando: mostrar(x.comando) }))),
        this.#filhos(c('.var/app/com.usebottles.bottles/data/bottles/bottles')), this.#filhos(c('Games')), this.#programas(), livreMB(this.#casa),
      ]);
      const pastas = [...garrafas.map((g) => ({ ...g, onde: 'Bottles' })), ...soltos.map((g) => ({ ...g, onde: 'Pasta Games' }))].filter((g) => g.kb >= 1024).map((g) => ({ ...this.#item(g), onde: g.onde, id: g.caminho }));
      return (this.#resumo = { quando: Date.now(), casa: this.#casa, livre, lixeira: { kb: lixeira, comando: mostrar(['gio', 'trash', '--empty']) }, caches: caches.filter((x) => x.kb), jogos: [...this.#steam(), ...pastas].sort((a, b) => b.kb - a.kb), programas });
    });
  }

  /** Uma limpeza por vez. Diz quanto o disco ganhou medindo antes e depois, e não pelo tamanho que se esperava. */
  async #agir(nome, f) {
    if (this.#agindo) throw new Error('Já tem uma limpeza em curso: espere ela acabar.');
    this.#agindo = true;
    const antes = await livreMB(this.#casa);
    try { await f(); } catch (e) { console.error('disco:', nome, 'FALHA:', queixa(e)); throw new Error(queixa(e)); } finally { this.#agindo = false; this.#pastas.clear(); this.#resumo = this.#arquivos = null; }
    const depois = await livreMB(this.#casa), liberou = antes === null || depois === null ? null : Math.max(0, depois - antes);
    console.error('disco:', nome, 'feito, liberou', liberou, 'MB');
    return { liberou };
  }
  /** A Steam e o flatpak não sabem de pasta pessoal de mentira: em teste, desinstalariam o programa de verdade. */
  #soDeVerdade() { if (this.#casa !== realpathSync(CASA)) throw new Error('Em pasta pessoal de teste não desinstalo nada.'); }
  #ambiente() { return { ...this.#env(), HOME: this.#casa }; }
  /**
   * O `gio` que vai rodar. `gio trash --empty` fala com um serviço do sistema, que ignora HOME e esvaziaria a lixeira de verdade
   * do dono: numa pasta pessoal de mentira (teste, prova) só serve um `gio` de mentira, posto dentro dela.
   */
  #gio() {
    const g = acha('gio', this.#ambiente());
    if (!g) throw new Error('Não achei o gio para mexer na lixeira.');
    if (this.#casa !== realpathSync(CASA) && !dentro(realpathSync(g), this.#casa)) throw new Error('Pasta pessoal de teste sem gio de teste: não mexo na lixeira de verdade.');
    return g;
  }
  /** Para a lixeira, de onde volta. Lixeira no mesmo disco não libera espaço: isso é com o esvaziar. */
  apagar({ caminho } = {}) {
    let real; try { real = path.join(realpathSync(path.dirname(String(caminho))), path.basename(String(caminho))); lstatSync(real); } catch { return Promise.reject(new Error('Isso não existe mais.')); }
    const m = this.#motivo(String(caminho)) || this.#motivo(real);
    if (m) return Promise.reject(new Error(m));
    return this.#agir('lixeira ' + real, () => rodar(this.#gio(), ['trash', '--', real], { env: this.#ambiente() }));
  }
  esvaziar() { return this.#agir('esvaziar a lixeira', () => rodar(this.#gio(), ['trash', '--empty'], { env: this.#ambiente(), timeout: 600000 })); }
  limpar({ id } = {}) {
    const x = CACHES.find((y) => y.id === id), env = this.#ambiente();
    if (!x) return Promise.reject(new Error('Não conheço esse cache.'));
    if (!acha(x.comando[0], env)) return Promise.reject(new Error(`Não achei o ${x.comando[0]} para limpar.`));
    if (this.#casa !== realpathSync(CASA) && !dentro(realpathSync(acha(x.comando[0], env)), this.#casa)) return Promise.reject(new Error('Pasta pessoal de teste sem limpador de teste: não limpo o cache de verdade.'));
    return this.#agir('cache ' + id, () => rodar(acha(x.comando[0], env), x.comando.slice(1), { env, cwd: this.#casa, timeout: 600000 }));
  }
  /** Quem desinstala é a Steam, na janela dela: apagar a pasta por fora deixaria a biblioteca achando que o jogo está lá. */
  async jogo({ id } = {}) {
    if (!this.#steam().some((j) => j.id === id)) throw new Error('Não achei esse jogo na Steam.');
    this.#soDeVerdade();
    await rodar('xdg-open', ['steam://uninstall/' + id], { env: this.#env(), timeout: 15000 }).catch((e) => { throw new Error('A Steam não abriu: ' + queixa(e)); });
    this.#resumo = null;
    return { abriu: true };
  }
  async programa({ id } = {}) {
    const p = (await this.#programas()).find((x) => x.id === id);
    if (!p) throw new Error('Esse programa não está instalado.');
    this.#soDeVerdade();
    const argv = this.#desinstalar(p);
    return this.#agir('desinstalar ' + id, () => rodar(argv[0], argv.slice(1), { env: this.#env(), timeout: 600000 }));
  }
}
