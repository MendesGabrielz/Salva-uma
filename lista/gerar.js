// Lê lista.txt (ano|título|artista|número da faixa no Deezer, opcional|estilo) e grava js/musicas.js com a faixa e a capa do Deezer.
// Uso: node lista/gerar.js   (o que já está em js/musicas.js com a mesma linha não é buscado de novo)
const fs = require('fs');
const ARQ = __dirname + '/../js/musicas.js';
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const semPar = s => s.replace(/\(.*?\)/g, ' ').trim() || s;
const IGNORA = new Set(['ft', 'part', 'feat', 'os', 'as', 'de', 'do', 'da', 'mc', 'e', 'o', 'a']);
const palavras = s => { const p = norm(s).split(' '), f = p.filter(w => !IGNORA.has(w)); return f.length ? f : p; };
const comum = (a, b) => { const B = new Set(palavras(b)), A = palavras(a); return A.filter(w => B.has(w)).length / A.length; };
const espera = ms => new Promise(r => setTimeout(r, ms));

async function pega(url) {
  for (let i = 1; i <= 4; i++) {
    try { const j = await (await fetch(url, { signal: AbortSignal.timeout(10000) })).json(); if (!j.error) return j; } catch {}
    await espera(2000 * i);
  }
  return null;
}

async function deezer(titulo, artista) {
  const nome = artista.split(/,| ft\.? | \(?part\.? /i)[0], t = semPar(titulo);
  for (const q of [`artist:"${nome}" track:"${t}"`, `${t} ${nome}`, `${t} ${artista}`]) {
    const j = await pega(`https://api.deezer.com/search?limit=50&q=${encodeURIComponent(q)}`);
    const nota = x => {
      const tudo = norm(x.title + ' ' + x.album.title + ' ' + x.artist.name);
      return (norm(semPar(x.title)) === norm(t) ? 3 : 0) + 6 * comum(x.artist.name, artista) + x.rank / 1e6 * 2
        - (/karaok|made popular|party tyme|cover|tribut|remix|espanhol|instrumental|playback|sped up|slowed/.test(tudo) ? 8 : 0)
        - (/ao vivo|\blive\b|acustic/.test(tudo) ? 1.5 : 0)
        - (/sucessos|melhor|\bbest\b|essencial|\bhits\b|\bserie\b|\bmega\b|novela|selecao|colet|maxximum|perfil|\banos\b/.test(tudo) ? 1 : 0);
    };
    const [m] = (j?.data || []).filter(x => x.preview && x.duration > 60 && comum(t, x.title) >= .7 && comum(nome, x.artist.name + ' ' + x.title) >= .5).sort((a, b) => nota(b) - nota(a));
    if (m) return m;
  }
  return null;
}

(async () => {
  let antes = [];
  try { antes = require(ARQ); } catch {}
  const linhas = fs.readFileSync(__dirname + '/lista.txt', 'utf8').split('\n').filter(l => l.trim()).map(l => l.trim().split('|'));
  const saida = [], sem = [];
  const grava = () => fs.writeFileSync(ARQ, 'const MUSICAS = [\n' + saida.filter(Boolean).map(m => JSON.stringify(m)).join(',\n') + '\n];\nif (typeof module !== "undefined") module.exports = MUSICAS;   // usado por api/votos.js\n');
  let prox = 0;
  // 4 buscas por vez, com pausa: o Deezer aceita 50 pedidos a cada 5 s.
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (prox < linhas.length) {
      const i = prox++, [ano, t, a, id, e] = linhas[i];
      const velho = antes.find(m => m.ano === +ano && m.t === t && m.a === a && m.dz && (!id || m.dz === +id));
      if (velho) { saida[i] = { ano: +ano, t, a, e, capa: velho.capa, dz: velho.dz }; continue; }
      const d = id ? await pega(`https://api.deezer.com/track/${id}`) : await deezer(t, a);
      if (!d) sem.push(`${ano} ${t} / ${a}`);
      else if (process.argv.includes('-v')) console.log(`${ano} ${t} / ${a}  =>  ${d.title} / ${d.artist.name} / ${d.album.title}`);
      saida[i] = { ano: +ano, t, a, e, capa: d ? d.album.cover_big : '', dz: d ? d.id : 0 };
      if (i % 40 === 0) grava();
      await espera(250);
    }
  }));
  grava();
  console.log(`${saida.length} músicas. Sem Deezer: ${sem.length}\n${sem.join('\n')}`);
})();
