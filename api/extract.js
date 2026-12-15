export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET');

  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'URL não fornecida' });

  try {
    const r = await fetch(`https://tikwm.com/api/?url=${encodeURIComponent(url)}`);
    const d = await r.json();
    if (d.code === 0 && d.data) {
      return res.status(200).json({
        audioUrl: d.data.play,
        title: d.data.title,
        cover: d.data.cover,
      });
    }
    return res.status(404).json({ error: 'Vídeo não encontrado' });
  } catch (e) {
    return res.status(500).json({ error: 'Falha ao contatar API' });
  }
}
