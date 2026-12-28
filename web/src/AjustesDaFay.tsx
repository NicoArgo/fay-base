import { pedir } from './nucleo'
import { VOZES, type Preferencias } from './preferencias'
import { Palavras } from './Palavras'
import type { Treino } from './frases-treino'

/** O que se ajusta nela mora na central, na parte a que pertence, e não nas Preferências, que ficaram com o aplicativo (dono, 23/12/2026).
    As escolhas seguem no mesmo lugar (`fay.preferencias`): mudou a tela, e não o que estava guardado. Aqui quem fala é ela: "eu" é a Fay. */
type Props = { p: Preferencias; mudar: (p: Preferencias) => void }
const DA_CASA = ['pf_dora', 'fay_leve', 'fay']

export function AjustesDaVoz({ p, mudar, treino, aoErro }: Props & { treino: Treino | null; aoErro: (e: Error) => void }) {
  const espera = treino ? Math.max(1, Math.round(treino.espera / 60)) : 0
  return (
    <div className="ajustes-da-fay">
      <label className="rotulo">Quando eu falo
        <select className="campo" value={p.fala} onChange={(e) => mudar({ ...p, fala: e.target.value as Preferencias['fala'] })}><option value="tudo">Sempre que um terminal termina ou espera</option><option value="resposta">Respondo ao que você pediu por voz e aviso quem te espera</option><option value="nada">Nunca</option></select>
      </label>
      <label className="rotulo">Minha voz no modo conversa<select className="campo" value={p.vozConversa} onChange={(e) => mudar({ ...p, vozConversa: e.target.value })}>{VOZES.map(([id, n]) => <option key={id} value={id}>{id === 'fay' ? n + ' (uns 10 s até responder)' : id === 'pf_dora' || id === 'fay_leve' ? n + ' (responde mais rápido)' : n}</option>)}</select></label>
      <label className="rotulo">Voz de sotaque, no lugar das três<select className="campo" value={DA_CASA.includes(p.voz) ? '' : p.voz} onChange={(e) => mudar({ ...p, voz: e.target.value || 'fay_leve' })}><option value="">Nenhuma</option>{VOZES.filter(([id]) => !DA_CASA.includes(id)).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
      <label className="rotulo">Velocidade: {p.velocidade.toLocaleString('pt-BR')}<input type="range" min={0.7} max={1.5} step={0.05} value={p.velocidade} onChange={(e) => mudar({ ...p, velocidade: +e.target.value })} /></label>
      <label className="chave"><input type="checkbox" checked={p.baiano} onChange={(e) => mudar({ ...p, baiano: e.target.checked })} /> Tempero baiano: um "oxe" ou um "vixe" de vez em quando, nos próximos terminais (a Dora não usa)</label>
      {treino?.instalado && treino.fase !== 'pronto' && <>
        <label className="chave"><input type="checkbox" checked={p.anelTreino} onChange={(e) => mudar({ ...p, anelTreino: e.target.checked })} /> Mostrar o anel com o passo do treino enquanto a voz treina</label>
        <label className="rotulo">Fora do modo treino, a voz treina depois de {espera} min sem você mexer<input type="range" aria-label="Espera para o treino começar sozinho" min={1} max={30} value={espera} onChange={(e) => { pedir<Treino>('treinoMudar', { espera: +e.target.value * 60 }).catch(aoErro) }} /></label>
      </>}
    </div>
  )
}

export function AjustesDoOuvido({ p, mudar }: Props) {
  return (
    <div className="ajustes-da-fay">
      <label className="rotulo">{p.silencio ? `Paro de ouvir depois de ${p.silencio} s em silêncio` : 'Só paro de ouvir quando você mandar'}<input type="range" aria-label="Silêncio para parar de ouvir" min={0} max={10} value={p.silencio} onChange={(e) => mudar({ ...p, silencio: +e.target.value === 1 ? 2 : +e.target.value })} /></label>
      <label className="rotulo">{p.volta ? `Depois que um terminal fala, sua resposta vai para ele por ${p.volta} s` : 'Sua fala vai sempre para o terminal da tela'}<input type="range" aria-label="Prazo para responder a quem falou" min={0} max={30} value={p.volta} onChange={(e) => mudar({ ...p, volta: +e.target.value })} /></label>
      <label className="chave"><input type="checkbox" checked={p.conferir} onChange={(e) => mudar({ ...p, conferir: e.target.checked })} /> Perguntar antes de enviar o que você falou</label>
      <label className="chave"><input type="checkbox" checked={p.responder} onChange={(e) => mudar({ ...p, responder: e.target.checked })} /> Depois de uma pergunta minha, ouvir sua resposta sem você apertar nada (com a janela aberta)</label>
      <p className="dica">Ao falar, também valem: "é isso" ou "pode enviar" termina e envia, "apaga a última frase" corrige, "cancela" joga fora. Segurando o botão, só paro quando você solta.</p>
      <Palavras mud={p.poderes} mudar={(poderes) => mudar({ ...p, poderes })} />
    </div>
  )
}
