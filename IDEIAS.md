# Ideias e backlog – Tokify

Conceito: um app com cara de player de música (estilo Spotify) para organizar vídeos do TikTok. Não é cópia do Spotify. O foco são os vídeos do TikTok.

## Prioridade alta
- ~~**Exportar e importar playlists em JSON.**~~ *Feito (14/12): botões Exportar e Importar na biblioteca. Importar não duplica vídeos e renomeia playlists com o mesmo nome.* Pendente: exportar só uma playlist. Exportar uma playlist (ou a biblioteca inteira) para um arquivo `.json` e importar de volta, em outro aparelho ou depois de limpar o navegador. Ao importar, não duplicar vídeos já existentes.

## Backlog (a definir)
- Notas e avaliação por vídeo.
- Coleções por projeto (ex.: "Viagem Japão") com progresso de "já assisti".
- Marcar como visto.
- Lembrete de vídeo salvo sem ser aberto há muito tempo.
- Compartilhar uma playlist por link (lista codificada na URL).
- Revisão rápida: um vídeo aleatório da biblioteca com sua nota.
- Marcar um trecho de um vídeo com comentário.

## Técnico (limpeza e organização)
- Limpar código morto do player, mantendo os campos que a tela usa (`armed`, `blocked`, `hasProgress`, `reload`, `setSlot`). Lição da tentativa anterior: remover campos sem ajustar a tela quebra o build.
- Centralizar o tratamento de erros do player em um lugar só, com mensagens claras para cada caso.
- Separar a lógica de reprodução dos componentes de tela, para testar sem o navegador.
- Testes automatizados do fluxo de playlist (adicionar, tocar, avançar, exportar, importar).

## Fora do escopo por enquanto
- Tocar o som dos vídeos com a tela desligada (limite do player do TikTok; não será feito por download de áudio de terceiros).
