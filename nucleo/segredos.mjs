// O que tem cara de senha ou chave, numa lista só. Eram duas, e divergiram: o que uma barrava a outra deixava sair (vistoria de 26/12/2026).
// Pega os formatos conhecidos; não é garantia. Formato novo entra em CERTAS, com um exemplo inventado em `segredos.test.mjs`.
const M = '[segredo]';
/** Aqui se tem certeza bastante para recusar a página, ou não deixar a nota viajar. Nome de campo ("chave: `x_y`") e caminho passam. */
const CERTAS = [
  [/-----BEGIN [A-Z0-9 ]*PRIVATE KEY[\s\S]*?(?:-----END [^-]*-----|$)/g, M],
  [/\b(?:sk-(?=[\w-]*\d)[\w-]{20,}|[sr]k_(?:live|test)_\w{16,}|sk_[0-9a-f]{40,}|whsec_[\w+/=]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|glpat-[\w-]{16,}|npm_\w{30,}|xox[abeprs]-[\w-]{10,}|xapp-[\w-]{20,}|A[KS]IA[0-9A-Z]{16}|AIza[\w-]{30,}|GOCSPX-[\w-]{20,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}|covilbot_[\w-]{20,})/g, M],
  [/(\bhooks\.slack\.com\/services\/)[\w/]{20,}/gi, '$1' + M],
  [/(\b(?:Bearer|Basic)\s+)(?=[\w.~+/-]*\d|[\w.~+/-]{24})[\w.~+/-]{12,}=*/gi, '$1' + M],
  // Senha no meio do endereço: postgres://nome:senha@servidor.
  [/(\b[a-z][a-z\d+.-]{1,20}:\/\/[^\s:/@"'`]+:)(?=[^\s@/]*\d)[^\s@/"'`]{6,}(?=@)/gi, '$1' + M],
  // NOME_API_KEY=valor, como num .env. `=process.env.X` e caminho não são o valor.
  [/(\b\w*(?:API_?KEY|ACCESS_?KEY|PRIVATE_KEY|SECRET|TOKEN|PASSWORD|PASSWD|SENHA|_PW)\w*\s*=\s*)(?!process\.|import\.|env\.|[~/.])(?=[\w+/.=~-]*\d)[\w+/.=~-]{8,}/g, '$1' + M],
  // Entre aspas e com número no meio: senha é "Jaca2026".
  [/((?:senha|password|passwd|_pw|token|secret|segredo|api[_-]?key|access[_-]?key)\b[^\n.]{0,25}?(?:é|:|=)\s*[`"'])(?=[^`"'\s]*\d)[^`"'\s]{6,}(?=[`"'])/gi, '$1' + M],
];
/** Só para tapar: na dúvida, some. Recusar por estas pararia nota e página à toa. */
const FROUXAS = [
  [/\bsk-[\w-]{16,}/g, M],
  [/\b((?:senha|password|passwd|secret|token|api[_-]?key|bearer)["']?\s*[:=]\s*["']?)[^\s"',;]{6,}/gi, '$1' + M],
];
export const temSegredo = (texto) => CERTAS.some(([r]) => String(texto).search(r) >= 0);
export const semSegredo = (texto) => [...CERTAS, ...FROUXAS].reduce((s, [r, por]) => s.replace(r, por), String(texto));
/** O nome da conta e a árvore de pastas do dono não interessam a quem lê lá fora. Vale dentro de código: nenhum caminho daqui funciona lá. */
export const semCaminho = (texto) => String(texto).replace(/\/(?:home|Users)\/[^/\s"'`<>)\\]+/g, '~');
