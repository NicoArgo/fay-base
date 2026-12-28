"""O Antigravity gerando imagem, de mentira: grava um PNG liso na pasta da conversa, como o 1.6.4. O prompt escolhe o que dá errado:
SEMCOTA acaba a cota (volta em 3h12m; SEMCOTA2 não diz quando, SEMCOTA3 diz 2 s), RECUSA não gera, DEMORA leva 30 s, REESCREVE mexe no prompt."""
import json, os, re, struct, sys, time, uuid, zlib
a = sys.argv[1:]; pedido = a[a.index('--print') + 1]; ajustes = json.loads(a[a.index('--settings') + 1])
prompt = pedido.split('-----PROMPT-----')[1].strip('\n')
base = os.environ['FAY_PASTA_AGY']; os.makedirs(base, exist_ok=True)
with open(base + '/pedidos.jsonl', 'a') as f: f.write(json.dumps({'pedido': pedido, 'ajustes': ajustes}) + '\n')
c = str(uuid.uuid4()); d = f'{base}/brain/{c}'; os.makedirs(d + '/.system_generated/logs')
def fim(texto, status='SUCCESS'): print(json.dumps({'conversation_id': c, 'status': status, 'response': texto})); sys.exit(0)
usado = prompt + ', masterpiece' if 'REESCREVE' in prompt else prompt
with open(d + '/.system_generated/logs/transcript_full.jsonl', 'w') as f:
    f.write(json.dumps({'type': 'USER_INPUT', 'content': pedido}) + '\n' + json.dumps({'type': 'PLANNER_RESPONSE', 'tool_calls': [{'name': 'generate_image', 'args': {'Prompt': usado}}]}) + '\n')
if 'SEMCOTA2' in prompt: fim('429 RESOURCE_EXHAUSTED: RATE_LIMIT_EXCEEDED', 'ERROR')
if 'SEMCOTA3' in prompt: fim('RESOURCE_EXHAUSTED: Please retry in 2s', 'ERROR')
if 'SEMCOTA' in prompt: fim('RESOURCE_EXHAUSTED: quota resets in 3h12m', 'ERROR')
if 'RECUSA' in prompt: fim('The request was blocked by the safety policy.')
time.sleep(30 if 'DEMORA' in prompt else 0.4)
f = re.search(r'AspectRatio: (\d+):(\d+)', pedido); l, h = (int(f[1]), int(f[2])) if f else (1, 1); k = 320 // max(l, h); l, h = l * k, h * k
cor = bytes(zlib.crc32(c.encode()) >> n & 255 for n in (0, 8, 16)); bruto = b''.join(b'\0' + bytes((x * (y + h) // (2 * h)) for x in cor) * l for y in range(h))
parte = lambda t, b: struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b))
open(d + '/imagem.png', 'wb').write(b'\x89PNG\r\n\x1a\n' + parte(b'IHDR', struct.pack('>IIBBBBB', l, h, 8, 2, 0, 0, 0)) + parte(b'IDAT', zlib.compress(bruto)) + parte(b'IEND', b''))
fim(d + '/imagem.png')
