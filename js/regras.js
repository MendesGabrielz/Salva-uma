// As escolhas são um texto com um caractere por ano: 0 a 9 = posição da música na lista do ano, "-" = sem escolha.
// Mudar a ordem das músicas em lista.txt muda o significado dos links já compartilhados.
// Álbum e link de antes de 2026 entrar têm 56 anos. Nessa mudança a lista de 2016 a 2025 foi refeita:
// a escolha que caiu em uma posição trocada (ano: posições) fica em branco, para não virar outra música.
const TROCADAS = { 46: '02679', 47: '236', 48: '235679', 49: '0235789', 50: '45679', 51: '2469', 52: '1356789', 53: '045789', 54: '12457', 55: '123467' };
// Correção dos anos de lançamento: álbum e link gravados depois dela terminam em "b"; sem o "b", são da lista anterior.
const TROCADAS_B = { 3: '8', 6: '45', 16: '3', 17: '13', 18: '237', 31: '1', 34: '7', 35: '7', 36: '38', 37: '27', 38: '8', 39: '1' };
const marca = s => s + 'b';
const limpa = (s, trocadas) => [...s].map((c, i) => trocadas[i]?.includes(c) ? '-' : c).join('');
const validaEscolhas = (s, anos) => {
  if (!new RegExp(`^[0-9-]{1,${anos}}b?$`).test(s || '')) return null;
  if (s.endsWith('b')) return s.slice(0, -1).padEnd(anos, '-');
  if (s.length === 56) s = limpa(s, TROCADAS);
  s = limpa(s, TROCADAS_B);
  return s.padEnd(anos, '-');
};

const trocaEscolha = (s, i, c) => s.slice(0, i) + c + s.slice(i + 1);

function embaralha(lista) {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}

// Mata-mata: fila = quem ainda joga nesta fase, passou = quem já venceu. Número ímpar: o último passa direto.
function venceDuelo({ fila, passou }, vencedor) {
  fila = fila.slice(2);
  passou = [...passou, vencedor];
  if (fila.length === 1) { passou.push(fila[0]); fila = []; }
  return fila.length ? { fila, passou } : { fila: passou, passou: [] };
}

// Compara só os anos em que os dois escolheram.
function comparaAlbuns(a, b) {
  const juntos = [...a].map((_, i) => i).filter(i => a[i] !== '-' && b[i] !== '-');
  const iguais = juntos.filter(i => a[i] === b[i]);
  return { juntos, iguais, pct: juntos.length ? Math.round(iguais.length / juntos.length * 100) : 0 };
}

// Resume os votos de um ano. folga = quantos pontos percentuais a líder tem sobre a segunda.
function apura(conta) {
  const total = conta.reduce((a, b) => a + b, 0), [maior, segundo] = [...conta].sort((a, b) => b - a);
  return { total, lideres: total ? conta.flatMap((c, n) => c === maior ? [n] : []) : [], pct: total ? Math.round(maior / total * 100) : 0, folga: total ? (maior - segundo) / total * 100 : 0 };
}

// pares = [música escolhida, as 10 do ano]. A alma é o estilo salvo mais vezes do que sairia no sorteio:
// sem esse desconto quase todo mundo seria sertanejo, que ocupa a maior parte da lista de 2010 em diante.
function calculaAlma(pares) {
  const n = {}, sobra = {};
  for (const [m, dez] of pares) {
    n[m.e] = (n[m.e] || 0) + 1;
    sobra[m.e] = (sobra[m.e] || 0) + 1;
    for (const x of dez) sobra[x.e] = (sobra[x.e] || 0) - 1 / dez.length;
  }
  const estilos = Object.keys(n).sort((a, b) => n[b] - n[a] || sobra[b] - sobra[a]).map(e => ({ e, n: n[e], pct: Math.round(n[e] / pares.length * 100) }));
  const alma = Object.keys(n).sort((a, b) => sobra[b] - sobra[a])[0];
  const dec = {};
  for (const [m] of pares) if (m.e === alma) { const d = m.ano - m.ano % 10; dec[d] = (dec[d] || 0) + 1; }
  return { alma, decada: +Object.keys(dec).sort((a, b) => dec[b] - dec[a])[0], estilos };
}
