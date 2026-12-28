/** No Mac, Command vale onde o resto usa Ctrl; o Ctrl continua valendo, e é ele que as dicas dizem. Os testes importam isto sem janela. */
export const MAC = typeof window !== 'undefined' && !!window.fay?.mac
export const comCtrl = (e: { ctrlKey: boolean; metaKey: boolean }) => e.ctrlKey || (MAC && e.metaKey)
