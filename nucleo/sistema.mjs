// Em que sistema a FAY roda. FAY_SISTEMA=darwin faz o Linux seguir o caminho do Mac: é como se testa daqui o que não pede um Mac de verdade.
export const MAC = (process.env.FAY_SISTEMA || process.platform) === 'darwin';
