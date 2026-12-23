// POST { ano, dz, id } registra (ou troca) o voto de uma pessoa no ano e devolve { votos: { dz: total } }.
// GET devolve o placar de todos os anos, { anos: { ano: { dz: total } } }, guardado por uma hora na rede da Vercel.
// Precisa de um Redis da Upstash ligado ao projeto na Vercel, que preenche as variáveis de ambiente.
const { createHash } = require('crypto');
const MUSICAS = require('../js/musicas.js');

const LIMITE_POR_HORA = 600;
const ANOS = [...new Set(MUSICAS.map(m => m.ano))];
// Um script só para ler tudo em um comando. Cada ano volta como "dz total dz total".
const PLACAR = `local r = {} for i, k in ipairs(KEYS) do r[i] = table.concat(redis.call('HGETALL', k), ' ') end return r`;
const emVotos = lista => { const v = {}; for (let i = 0; i + 1 < lista.length; i += 2) v[lista[i]] = +lista[i + 1]; return v; };
// Tudo em um script para o voto ser atômico: dois cliques ao mesmo tempo não contam em dobro.
const VOTA = `
local n = redis.call('INCR', KEYS[3])
if n == 1 then redis.call('EXPIRE', KEYS[3], 3600) end
if n > tonumber(ARGV[3]) then return false end
local antes = redis.call('HGET', KEYS[2], ARGV[1])
if antes ~= ARGV[2] then
  if antes then redis.call('HINCRBY', KEYS[1], antes, -1) end
  redis.call('HINCRBY', KEYS[1], ARGV[2], 1)
  redis.call('HSET', KEYS[2], ARGV[1], ARGV[2])
end
return redis.call('HGETALL', KEYS[1])`;

async function redis(comando) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${chaveDoBanco()}` }, signal: AbortSignal.timeout(4000), body: JSON.stringify(comando) });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || r.status);
  return j.result;
}
const chaveDoBanco = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const temBanco = () => (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL) && chaveDoBanco();

async function placar(req, res) {
  // Um endereço só: com "?x=1" cada variação furaria o cache e gastaria o banco.
  if (req.url?.includes('?')) return res.status(400).json({ erro: 'Sem parâmetros' });
  if (!temBanco()) return res.status(503).json({ erro: 'Banco de votos não configurado' });
  try {
    const linhas = await redis(['EVAL', PLACAR, ANOS.length, ...ANOS.map(a => `votos:${a}`)]);
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600');
    res.status(200).json({ anos: Object.fromEntries(ANOS.map((a, i) => [a, emVotos(linhas[i] ? linhas[i].split(' ') : [])])) });
  } catch (e) {
    console.error('placar', e.message);
    res.status(502).json({ erro: 'O banco de votos não respondeu' });
  }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return placar(req, res);
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST' });

  let corpo;
  try { corpo = req.body; } catch {}   // a Vercel lança erro aqui quando o JSON é inválido
  const { ano, dz, id } = corpo || {};
  if (typeof id !== 'string' || !/^[\w-]{8,64}$/.test(id) || !MUSICAS.some(m => m.ano === ano && m.dz === dz))
    return res.status(400).json({ erro: 'Voto inválido' });

  if (!temBanco()) return res.status(503).json({ erro: 'Banco de votos não configurado' });

  // shortcut: o id vem do navegador, então dá para fraudar limpando os dados; exigir login se a votação valer algo.
  const ip = createHash('sha256').update(chaveDoBanco() + (req.headers['x-real-ip'] || '')).digest('hex').slice(0, 20);
  try {
    const lista = await redis(['EVAL', VOTA, 3, `votos:${ano}`, `quem:${ano}`, `ip:${ip}`, id, String(dz), LIMITE_POR_HORA]);
    if (!lista) return res.status(429).json({ erro: 'Muitos votos seguidos. Tente mais tarde.' });
    res.status(200).json({ votos: emVotos(lista) });
  } catch (e) {
    console.error('votos', e.message);
    res.status(502).json({ erro: 'O banco de votos não respondeu' });
  }
};
