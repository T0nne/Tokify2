// api/extract.js
export default async function handler(req, res) {
  // Habilita CORS para o frontend consumir
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET');

  const { url } = req.query;

  if (!url) {
    return res.status(400).json({ error: 'URL do TikTok não fornecida.' });
  }

  try {
    // API pública do TikWM que resolve o vídeo
    const apiUrl = `https://tikwm.com/api/?url=${encodeURIComponent(url)}`;
    const response = await fetch(apiUrl);
    const data = await response.json();

    if (data.code === 0 && data.data) {
      return res.status(200).json({
        audioUrl: data.data.play, // Link direto do MP4
        title: data.data.title,
        cover: data.data.cover
      });
    } else {
      return res.status(404).json({ error: 'Vídeo não encontrado ou privado.' });
    }
  } catch (error) {
    return res.status(500).json({ error: 'Falha ao contatar a API do TikTok.' });
  }
}
