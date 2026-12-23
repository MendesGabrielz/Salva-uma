// node lista/teste.js
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const c = vm.createContext({});
vm.runInContext(['musicas.js', 'regras.js'].map(f => fs.readFileSync(__dirname + '/../js/' + f, 'utf8')).join('\n') + '\nthis.x={MUSICAS,validaEscolhas,trocaEscolha,embaralha,venceDuelo,comparaAlbuns}', c);
const { MUSICAS, validaEscolhas, trocaEscolha, embaralha, venceDuelo, comparaAlbuns } = c.x;
for (let ano = 1970; ano <= 2025; ano++) assert.equal(MUSICAS.filter(m => m.ano === ano).length, 10, `ano ${ano}`);
for (const m of MUSICAS) assert(m.capa && m.dz, `sem capa ou áudio: ${m.ano} ${m.t}`);
for (let n = 2; n <= 56; n++) {
  let t = { fila: embaralha([...Array(n).keys()]), passou: [] }, duelos = 0;
  while (t.fila.length > 1) { t = venceDuelo(t, t.fila[duelos % 2]); duelos++; }
  assert.equal(duelos, n - 1, `mata-mata com ${n}`);
}
assert.equal(validaEscolhas('12-', 3), '12-');
for (const ruim of ['12', '12x', '', null, '<b>']) assert.equal(validaEscolhas(ruim, 3), null);
assert.equal(trocaEscolha('---', 1, '7'), '-7-');

const compara = (a, b) => JSON.parse(JSON.stringify(comparaAlbuns(a, b)));
assert.deepEqual(compara('12-4', '1-34'), { juntos: [0, 3], iguais: [0, 3], pct: 100 });
assert.deepEqual(compara('123', '129'), { juntos: [0, 1, 2], iguais: [0, 1], pct: 67 });
assert.deepEqual(compara('1-', '-1'), { juntos: [], iguais: [], pct: 0 });

// Votos: recusa entrada ruim antes de tocar no banco e monta a resposta certa.
(async () => {
  const votos = require('../api/votos.js'), boa = { ano: 1970, dz: MUSICAS[0].dz, id: 'teste-1234' };
  let pedido = null, volta = { result: [String(boa.dz), '3'] };
  global.fetch = async (url, o) => { pedido = JSON.parse(o.body); return { ok: true, json: async () => volta }; };
  const chama = async (body, method = 'POST') => { const r = { setHeader() {}, status(s) { this.s = s; return this; }, json(j) { this.j = j; } }; pedido = null; await votos({ method, body, headers: {} }, r); return r; };
  delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.KV_REST_API_URL;
  assert.equal((await chama(boa)).s, 503);
  process.env.KV_REST_API_URL = 'http://x'; process.env.KV_REST_API_TOKEN = 'y';
  assert.equal((await chama(boa, 'GET')).s, 405);
  for (const ruim of [undefined, {}, { ...boa, ano: 1971 }, { ...boa, dz: String(boa.dz) }, { ...boa, id: 'a b' }, { ...boa, id: 5 }]) { assert.equal((await chama(ruim)).s, 400); assert.equal(pedido, null); }
  const r = await chama(boa);
  assert.equal(r.s, 200); assert.equal(r.j.votos[boa.dz], 3); assert.equal(pedido[3], 'votos:1970');
  volta = { result: null }; assert.equal((await chama(boa)).s, 429);
  console.log('ok');
})();
