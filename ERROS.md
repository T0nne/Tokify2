# Erros conhecidos – Tokify

## Abertos

1. ~~**Vídeo abre mas o som fica mudo**~~ — *corrigido em 13/12 (desmuta ao tocar; testado com player simulado; falta testar no celular)*
   - Causa provável: o player do TikTok começa mudo (política de autoplay do navegador). O app não envia o comando `unMute` quando o usuário dá play, e o estado `muted` começa como `false`, então a interface mostra "Silenciar" enquanto o áudio está desligado.
   - Local: `src/store/player.tsx` (função `toggleMute`, estado `muted`, tratamento de `onPlayerReady` / `onStateChange`).

2. **Áudio para quando o app sai da tela / vai para segundo plano**
   - Causa: o vídeo roda dentro de um iframe do TikTok. Chrome no Android costuma pausar iframes e mídia de origem cruzada quando a aba fica oculta. A Media Session e o áudio silencioso ajudam nos controles da tela de bloqueio, mas não garantem que o TikTok continue tocando.
   - Limite da plataforma web: não é possível ter o comportamento de app nativo (Spotify) só com o navegador.

## Resolvidos (nesta versão)
- Som mudo ao abrir o vídeo: o app agora envia `unMute` ao tocar, se o usuário não silenciou.
- Próxima faixa não funcionava em vídeo tocado fora de playlist.
- Fim do vídeo tratado duas vezes.
- Erros do player ignorados.
- Títulos "undefined".
