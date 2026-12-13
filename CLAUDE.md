# Regras do projeto Tokify

## Revisão obrigatória de código

Sempre que alterar código neste projeto, revise o código antes de dar a tarefa por concluída, mesmo que a revisão demore:

1. Verifique erros de TypeScript (`npx tsc --noEmit`) e de build (`npm run build`).
2. Procure falhas lógicas: estados que podem travar, eventos tratados duas vezes, promessas sem tratamento de erro, `localStorage` sem try/catch, comandos enviados ao player do TikTok sem checar se o player está pronto.
3. Confira se a alteração não quebrou o que já funcionava: navegação, playlists, favoritos, persistência e o player.
4. Quando encontrar um erro, registre-o em `ERROS.md` com causa provável e local no código, e corrija se a correção for segura e pequena. Se for grande ou arriscada, descreva e pergunte antes.
5. Só informe que está pronto depois de listar o que foi revisado e o resultado.

Não pule a revisão por pressa ou porque a mudança parece pequena.

## Idioma

Respostas, comentários de commit e registros em `ERROS.md` em português do Brasil.
