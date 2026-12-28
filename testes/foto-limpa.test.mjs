// A foto sai sem lugar nem aparelho, e com a mesma imagem. As fotos nascem aqui, com o Pillow do sistema.
import './casa.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fotoLimpa, temLugar } from '../nucleo/foto_limpa.mjs';
const py = (codigo, entrada) => execFileSync('python3', ['-c', codigo], { input: entrada, maxBuffer: 1e8 });
let pillow = true; try { py('import PIL'); } catch { pillow = false; }
const FAZER = (f) => `
import io, sys
from PIL import Image, PngImagePlugin
i = Image.effect_noise((64, 40), 90).convert('RGB'); e = Image.Exif(); e[0x0112] = 6; e[0x010F] = 'MARCASECRETA'; e[0x8825] = {1: 'S', 2: (23.0, 33.0, 1.0), 3: 'W', 4: (46.0, 38.0, 1.0)}
o = io.BytesIO(); f = '${f}'; k = {'exif': e.tobytes()} if f != 'GIF' else {'comment': b'MARCASECRETA'}
if f == 'PNG': p = PngImagePlugin.PngInfo(); p.add_text('prompt', 'MARCASECRETA'); k['pnginfo'] = p
if f == 'JPEG': k['comment'] = b'MARCASECRETA'; k['progressive'] = True
if f == 'GIF': k.update(save_all=True, append_images=[i.rotate(90)], loop=0)
i.save(o, f, **k); sys.stdout.buffer.write(o.getvalue())`;
const LER = `
import io, sys, json, hashlib
from PIL import Image
i = Image.open(io.BytesIO(sys.stdin.buffer.read())); e = i.getexif(); q = getattr(i, 'n_frames', 1); h = hashlib.sha1()
for n in range(q): i.seek(n); h.update(i.convert('RGB').tobytes())
print(json.dumps({'giro': e.get(0x0112), 'lugar': len(e.get_ifd(0x8825)), 'quadros': q, 'pontos': h.hexdigest()}))`;
for (const f of ['JPEG', 'PNG', 'WEBP', 'GIF']) test(`${f}: sai o lugar e o aparelho, fica a imagem`, { skip: !pillow && 'sem Pillow' }, () => {
  const b = py(FAZER(f)), antes = JSON.parse(py(LER, b)); assert.ok(b.includes('MARCASECRETA')); if (f !== 'GIF') assert.ok(antes.lugar > 0);
  const l = fotoLimpa(Buffer.concat([b, Buffer.from('MARCASECRETA no fim')])), d = JSON.parse(py(LER, l));
  assert.ok(!l.includes('MARCASECRETA')); assert.equal(d.lugar, 0); assert.equal(d.pontos, antes.pontos); assert.equal(d.quadros, antes.quadros);
  if (f === 'JPEG' || f === 'WEBP') assert.equal(d.giro, 6, 'o giro fica, senão a foto aparece deitada');
  assert.ok(fotoLimpa(l).equals(l), 'limpar de novo não muda nada');
});
test('o que não se entende é recusado, e não mandado como está', () => {
  for (const b of [Buffer.from('ffd8ffe1ffff00', 'hex'), Buffer.from('nada'), Buffer.from('<svg/>'), Buffer.from('89504e470d0a1a0a00', 'hex')]) assert.throws(() => fotoLimpa(b), /dados escondidos/);
  assert.ok(temLugar(Buffer.from('....\xa9xyz+23-46', 'latin1'))); assert.ok(!temLugar(Buffer.from('ftypmp42')));
});
