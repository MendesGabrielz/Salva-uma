// node lista/teste.js
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const c = vm.createContext({});
vm.runInContext(['musicas.js', 'regras.js'].map(f => fs.readFileSync(__dirname + '/../js/' + f, 'utf8')).join('\n') + '\nthis.x={MUSICAS,validaEscolhas,marca,trocaEscolha,embaralha,venceDuelo,comparaAlbuns,apura,calculaAlma}', c);
const { MUSICAS, validaEscolhas, marca, trocaEscolha, embaralha, venceDuelo, comparaAlbuns, apura, calculaAlma } = c.x;
for (let ano = 1970; ano <= 2026; ano++) assert.equal(MUSICAS.filter(m => m.ano === ano).length, 10, `ano ${ano}`);
for (const m of MUSICAS) assert(m.capa && m.dz && m.e, `sem capa, áudio ou estilo: ${m.ano} ${m.t}`);
for (let n = 2; n <= 57; n++) {
  let t = { fila: embaralha([...Array(n).keys()]), passou: [] }, duelos = 0;
  while (t.fila.length > 1) { t = venceDuelo(t, t.fila[duelos % 2]); duelos++; }
  assert.equal(duelos, n - 1, `mata-mata com ${n}`);
}
assert.equal(validaEscolhas('12-', 3), '12-');
assert.equal(validaEscolhas('12', 3), '12-');   // link de antes de entrar um ano novo
for (const ruim of ['1234', '12x', '', null, '<b>']) assert.equal(validaEscolhas(ruim, 3), null);
assert.equal(trocaEscolha('---', 1, '7'), '-7-');

const compara = (a, b) => JSON.parse(JSON.stringify(comparaAlbuns(a, b)));
assert.deepEqual(compara('12-4', '1-34'), { juntos: [0, 3], iguais: [0, 3], pct: 100 });
assert.deepEqual(compara('123', '129'), { juntos: [0, 1, 2], iguais: [0, 1], pct: 67 });
assert.deepEqual(compara('1-', '-1'), { juntos: [], iguais: [], pct: 0 });

const puro = x => JSON.parse(JSON.stringify(x));
assert.deepEqual(puro(apura([1, 3, 3, 1])), { total: 8, lideres: [1, 2], pct: 38, folga: 0 });
assert.deepEqual(puro(apura([0, 0])), { total: 0, lideres: [], pct: 0, folga: 0 });
// Dois sertanejos em anos só de sertanejo pesam menos que um rock que quase não havia.
const so = e => Array(10).fill({ e }), um = [{ e: 'rock' }, ...Array(9).fill({ e: 'pop' })];
assert.deepEqual(puro(calculaAlma([[{ e: 'sertanejo', ano: 2012 }, so('sertanejo')], [{ e: 'sertanejo', ano: 2013 }, so('sertanejo')], [{ e: 'rock', ano: 1985 }, um]])),
  { alma: 'rock', decada: 1980, estilos: [{ e: 'sertanejo', n: 2, pct: 67 }, { e: 'rock', n: 1, pct: 33 }] });

// Álbum sem marca perde só o que caiu em posição trocada; o marcado já é da lista de hoje.
assert.equal(validaEscolhas('0'.repeat(56), 57).slice(45), '0-00-000-00-');
assert.equal(validaEscolhas('0'.repeat(57), 57), '0'.repeat(57));
assert.equal(validaEscolhas('8'.repeat(57), 57).slice(0, 5), '888-8');
assert.equal(validaEscolhas(marca('8'.repeat(57)), 57), '8'.repeat(57));
assert.equal(validaEscolhas('b', 57), null);
// Nenhuma música aparece em dois anos.
const chaves = MUSICAS.map(m => m.dz);
assert.equal(new Set(chaves).size, chaves.length, 'música repetida');

// Votos: recusa entrada ruim antes de tocar no banco e monta a resposta certa.
(async () => {
  const votos = require('../api/votos.js'), boa = { ano: 1970, dz: MUSICAS[0].dz, id: 'teste-1234' };
  let pedido = null, volta = { result: [String(boa.dz), '3'] };
  global.fetch = async (url, o) => { pedido = JSON.parse(o.body); return { ok: true, json: async () => volta }; };
  const chama = async (body, method = 'POST', url = '/api/votos') => { const r = { h: {}, setHeader(k, v) { this.h[k] = v; }, status(s) { this.s = s; return this; }, json(j) { this.j = j; } }; pedido = null; await votos({ method, body, headers: {}, url }, r); return r; };
  delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.KV_REST_API_URL;
  assert.equal((await chama(boa)).s, 503);
  process.env.KV_REST_API_URL = 'http://x'; process.env.KV_REST_API_TOKEN = 'y';
  assert.equal((await chama(boa, 'PUT')).s, 405);
  assert.equal((await chama(null, 'GET', '/api/votos?x=1')).s, 400); assert.equal(pedido, null);
  volta = { result: [`${boa.dz} 3 99 1`, ''] };
  const p = await chama(null, 'GET');
  assert.deepEqual(p.j.anos[1970], { [boa.dz]: 3, 99: 1 }); assert.deepEqual(p.j.anos[1971], {}); assert.match(p.h['Cache-Control'], /s-maxage/);
  volta = { result: [String(boa.dz), '3'] };
  for (const ruim of [undefined, {}, { ...boa, ano: 1971 }, { ...boa, dz: String(boa.dz) }, { ...boa, id: 'a b' }, { ...boa, id: 5 }]) { assert.equal((await chama(ruim)).s, 400); assert.equal(pedido, null); }
  const r = await chama(boa);
  assert.equal(r.s, 200); assert.equal(r.j.votos[boa.dz], 3); assert.equal(pedido[3], 'votos:1970');
  volta = { result: null }; assert.equal((await chama(boa)).s, 429);
  console.log('ok');
})();
