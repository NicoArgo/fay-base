// O primeiro import de todo teste (`provas.test.mjs` cobra): uma pasta pessoal de mentira, que some no fim. Rodar os testes escrevia no histórico
// do bash e no registro do wrangler do dono (vistoria de 25/12/2026, M22). Processo que sobra reprova o arquivo de teste.
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { base, cobrarSobras } from '../tools/limpeza.mjs';

const deVerdade = os.homedir();
export const casa = path.join(base, 'casa'); mkdirSync(casa);
// As peças do Python instaladas só para o dono (Pillow) continuam à vista. Ler não suja.
process.env.PYTHONUSERBASE ??= path.join(deVerdade, '.local');
Object.assign(process.env, { HOME: casa, PYTHONDONTWRITEBYTECODE: '1' });
for (const v of ['XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'XDG_CACHE_HOME', 'XDG_STATE_HOME', 'XDG_RUNTIME_DIR', 'FAY_DIR', 'CLAUDE_CONFIG_DIR']) delete process.env[v];
cobrarSobras((l) => { console.error('Sobrou processo do teste:\n' + l.map(([p, c]) => `  ${p} ${c}`).join('\n')); process.exitCode = 1; });
