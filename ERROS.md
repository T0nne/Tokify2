# Erros conhecidos – Tokify

## Abertos

1. ~~**Vídeo abre mas o som fica mudo**~~ — *corrigido em 13/12 (desmuta ao tocar; testado com player simulado; falta testar no celular)*
   - Causa provável: o player do TikTok começa mudo (política de autoplay do navegador). O app não envia o comando `unMute` quando o usuário dá play, e o estado `muted` começa como `false`, então a interface mostra "Silenciar" enquanto o áudio está desligado.
   - Local: `src/store/player.tsx` (função `toggleMute`, estado `muted`, tratamento de `onPlayerReady` / `onStateChange`).

2. **Áudio para quando o app sai da tela / vai para segundo plano** (confirmado pelo usuário em 13/12: só toca com o Chrome aberto)
   - Já existe: um WAV silencioso em loop (`src/store/player.tsx`, efeito do `anchor`) toca enquanto o player está tocando, para manter a sessão de mídia da página e os controles na tela de bloqueio.
   - Causa provável: o Chrome no Android suspende a página/iframe quando o app sai da tela, e o próprio player do TikTok pode pausar ao ficar oculto. O código não controla o player do TikTok, então não há como impedir essa pausa só com o site.
   - 13/12: instalado como PWA (commit 1c46eaa) — o usuário testou e continua parando fora do app. Não resolvido por código.
   - Não resolvido por código. Caminhos a testar: instalar na tela inicial (PWA) e medir; ou um app Android nativo (WebView com serviço de mídia), que exige protótipo.
   - Causa: o vídeo roda dentro de um iframe do TikTok. Chrome no Android costuma pausar iframes e mídia de origem cruzada quando a aba fica oculta. A Media Session e o áudio silencioso ajudam nos controles da tela de bloqueio, mas não garantem que o TikTok continue tocando.
   - Limite da plataforma web: não é possível ter o comportamento de app nativo (Spotify) só com o navegador.

## Resolvidos (nesta versão)
- Som mudo ao abrir o vídeo: o app agora envia `unMute` ao tocar, se o usuário não silenciou.
- Próxima faixa não funcionava em vídeo tocado fora de playlist.
- Fim do vídeo tratado duas vezes.
- Erros do player ignorados.
- Títulos "undefined".

## Teste no Galaxy A15 (13/12, APK de depuração)
- Notificação "Tocando seu som" aparece: OK.
- Som continua parando quando o app sai da tela, mesmo com o serviço em primeiro plano. Tentativa seguinte: página se declara visível (sem garantia). Causa provável: o WebView suspende a mídia quando a janela fica oculta, e isso não é controlado pelo site.
- Teclado: o modal de adicionar link ficava bugado. Corrigido com altura dinâmica (dvh), `interactive-widget=resizes-content` e rolagem do campo focado (a confirmar no celular).
- 13/12 (APK 7a55ada, WebView com prioridade de renderização alta): notificação mostra "Site: pausado · App: fora da tela" ao sair do app. Retomada automática do site não impede a pausa. Hipóteses restantes: o player do TikTok recusa tocar com a página oculta, ou o WebView congela a página. Sem depurador remoto não há como confirmar daqui. Pendente: decisão do usuário sobre aceitar o limite do player do TikTok ou outra abordagem.
