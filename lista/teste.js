// node lista/teste.js
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const c = vm.createContext({});
vm.runInContext(['musicas.js', 'regras.js'].map(f => fs.readFileSync(__dirname + '/../js/' + f, 'utf8')).join('\n') + '\nthis.x={MUSICAS,validaEscolhas,trocaEscolha,embaralha,venceDuelo}', c);
const { MUSICAS, validaEscolhas, trocaEscolha, embaralha, venceDuelo } = c.x;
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
console.log('ok');
