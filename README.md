# Treino de Inglês

App web para praticar inglês em sessões de 2 a 3 minutos, com exercícios de gramática, escrita curta e Speaking no estilo do IELTS Academic. Projeto independente, sem ligação com os organizadores do exame.

- Funciona no celular, instalado pela Tela de Início, e abre sem internet depois da primeira vez.
- Progresso, textos e gravações ficam só no aparelho. Não há servidor, conta nem estatísticas de uso.
- O ditado pode usar servidores da Apple e exigir internet.
- "Corrigir no Claude" abre o claude.ai com o enunciado e o texto daquele exercício, só quando a pessoa toca no botão.

## Arquivos

| Arquivo | Para que serve |
|---|---|
| `exercicios.json` | Todos os exercícios e temas |
| `app.js` | Sessões, repetição, progresso e telas |
| `voz.js` | Gravação, ditado e Speaking |
| `estilo.css` | Aparência |
| `sw.js` | Uso sem internet e atualização |
| `manifest.webmanifest`, `icone-*.png` | Instalação e ícone |
