// O treino da voz sete leve visto pela FAY: o modo treino, a espera e o passo em que ele está.
// Quem treina é tools/treinar-voz.py, num serviço à parte que segue com a FAY fechada. Aqui só se grava o que ele deve
// fazer (treino.json) e se lê o que ele conta (estado.json).
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASA, PASTA_CONFIG, gravarJson, lerJson } from './caminhos.mjs';

const OBRA = path.join(process.env.XDG_DATA_HOME || path.join(CASA, '.local', 'share'), 'fay', 'voz-piper');
const ROTEIRO = fileURLToPath(new URL('../tools/treinar-voz.py', import.meta.url));
export const SERVICO = 'fay-treino-voz';
/** Quem vigia o treino conta de 30 em 30 s. Mais que isto calado, não há ninguém treinando. */
const VIVO = 90e3;
const ESPERA = 600;

const rodar = (c, a) => new Promise((ok) => execFile(c, a, { timeout: 15000 }, (e, s, r) => ok({ ok: !e, saida: String(s || '') + String(r || '') })));

export class Treino {
  #conf; #obra; #rodar; #agora; #visto = '';
  constructor({ conf = path.join(PASTA_CONFIG, 'treino.json'), obra = OBRA, rodar: r = rodar, agora = Date.now } = {}) { this.#conf = conf; this.#obra = obra; this.#rodar = r; this.#agora = agora; }
  get conf() { return this.#conf; }
  /** A rodada em curso tem pasta própria (rodada.json, em tools/treinar-voz.py). */
  get #onde() { const o = lerJson(path.join(this.#obra, 'rodada.json'), {}).obra; return typeof o === 'string' ? path.join(this.#obra, o) : this.#obra; }
  /** O ambiente do Piper e a base de frases: sem eles não há o que treinar, e o botão nem aparece. */
  get instalado() { return existsSync(path.join(this.#obra, 'venv2')) && existsSync(path.join(this.#obra, 'base')); }
  #pedido() {
    const c = lerJson(this.#conf, {}), e = Number(c.espera);
    return { modo: c.modo === true, espera: Number.isFinite(e) && e >= 0 ? Math.round(e) : ESPERA };
  }
  /** O que a janela mostra. `fase`: base, espera, treinando, parou, outro, pronto ou, sem ninguém vigiando, desligado. */
  ler() {
    const e = lerJson(path.join(this.#onde, 'estado.json'), {}), quando = Math.round((Number(e.quando) || 0) * 1000);
    const pronto = existsSync(path.join(this.#onde, 'pontos', 'pronto')), outro = existsSync(path.join(this.#obra, 'passado'));
    const vivo = this.#agora() - quando < VIVO;
    const fase = pronto ? 'pronto' : outro ? 'outro' : vivo && typeof e.fase === 'string' ? e.fase : 'desligado';
    const n = (v) => (Number.isFinite(Number(v)) && v !== null ? Number(v) : null);
    const p = this.#pedido();
    // Terminado, a placa volta a ser dela: o botão some da lateral, e o modo ficaria ligado sem como desligar (23/12/2026).
    return { ...p, modo: p.modo && fase !== 'pronto', instalado: this.instalado, fase, motivo: typeof e.motivo === 'string' ? e.motivo : null, volta: n(e.volta), voltas: n(e.voltas), porVolta: n(e.porVolta), salvo: n(e.salvo), quando };
  }
  get modo() { return this.ler().modo; }
  /** A placa é do treino: no modo, ou com ele em andamento. Aí ela fala pela Dora. */
  get reservada() { const t = this.ler(); return t.modo || t.fase === 'treinando'; }
  mudar({ modo, espera } = {}) {
    const c = this.#pedido();
    if (typeof modo === 'boolean') c.modo = modo;
    if (Number.isFinite(Number(espera)) && espera !== null) c.espera = Math.max(0, Math.min(3600, Math.round(Number(espera))));
    gravarJson(this.#conf, c);
    return this.ler();
  }
  /** Diz se mudou desde a última pergunta, para só avisar a janela quando há novidade. */
  mudou() { const s = JSON.stringify({ ...this.ler(), quando: 0 }); if (s === this.#visto) return false; this.#visto = s; return true; }
  /** Liga o serviço se não estiver ligado. Devolve o motivo quando não dá. */
  async garantir(ambiente = process.env) {
    const t = this.ler();
    if (!t.instalado) return 'O treino não está instalado neste computador. Rode: bash tools/instalar-treino.sh';
    if (t.fase === 'pronto') return 'O treino já terminou.';
    if (t.fase === 'outro') return 'O treino está com o outro computador. Para trazer: python3 tools/bastao-voz.py assumir';
    if ((await this.#rodar('systemctl', ['--user', 'is-active', '-q', SERVICO])).ok) return null;
    // A ausência do dono se pergunta ao compositor: sem estas variáveis o serviço não saberia quando ele saiu.
    const leva = ['PATH', 'WAYLAND_DISPLAY', 'DISPLAY', 'XDG_CURRENT_DESKTOP', 'XDG_SESSION_TYPE', 'DBUS_SESSION_BUS_ADDRESS', 'FAY_LONGE'].filter((n) => ambiente[n]).map((n) => `--setenv=${n}=${ambiente[n]}`);
    const r = await this.#rodar('systemd-run', ['--user', '--unit=' + SERVICO, '--collect', '--working-directory=' + path.dirname(path.dirname(ROTEIRO)), ...leva, '--setenv=PYTHONUNBUFFERED=1', '--setenv=FAY_TREINO_CONF=' + this.#conf, '/usr/bin/python3', ROTEIRO]);
    return r.ok ? null : 'Não consegui ligar o treino: ' + r.saida.trim().slice(0, 200);
  }
}
