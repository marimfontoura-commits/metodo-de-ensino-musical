# Método de Ensino Musical

A plataforma usa a estrutura de aulas, módulos e publicação do Desafio de Design. O editor oferece blocos nativos de Piano, Pauta musical e Questão musical. A trilha inicial inclui a aula Ritmo e o módulo Pulso e compasso.

## Prévia local

Execute `npm ci` e `npm run preview`. Abra o arquivo `previa-metodo-musical.html` gerado na pasta acima da raiz do projeto. Use **Editar trilha** para testar a autoria. Na prévia, o conteúdo e o progresso são salvos no navegador atual.

## Netlify

Execute `npm run build` para gerar o front-end em `public/` e a função em `functions/`. O arquivo `netlify.toml` configura a publicação.

Configure `DEV_PASSWORD`, `STUDENT_PASSWORD` e `SESSION_SECRET` no ambiente do Netlify. Use senhas distintas e uma chave aleatória de pelo menos 32 caracteres. O ambiente publicado salva os cursos no Netlify Blobs, no namespace `music-course`.

No perfil Professor, abra uma aula e um módulo para adicionar os blocos. Registre uma descrição para salvar o rascunho. Use o botão de publicação para disponibilizar a versão aos alunos.
