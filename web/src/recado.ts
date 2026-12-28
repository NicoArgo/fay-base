/** O corpo do pedido de recado. A marca de falado nasce aqui: sem ela, um "sim" ouvido do barulho valeria para apagar e gastar (regra 1).
    Na janela, tudo que ele não leu e clicou é falado. */
export const recadoDaJanela = (t: string, texto: string, clicou: boolean) => ({ t, texto, forcar: clicou, falado: !clicou })
export const recadoDoCelular = (t: string, texto: string, { anexos, n, falado }: { anexos: unknown[]; n?: string; falado?: boolean }) => ({ t, texto, anexos, n, ...(falado && { falado: true }) })
