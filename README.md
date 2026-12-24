# Método Rosa Maria - Teoria Musical

A plataforma usa a estrutura de aulas, módulos e publicação do Desafio de Design. O editor oferece Piano, Pauta musical e Questão musical. A trilha inicial inclui a aula Ritmo e o módulo Pulso e compasso.

## Prévia local

1. Execute `npm ci`.
2. Execute `npm run preview:accounts`.
3. Abra o endereço local exibido no terminal, normalmente `http://localhost:8080`.
4. Entre como **Professor** com a senha temporária da prévia, exibida no terminal.
5. Abra **Alunos → Novo aluno**, escolha o usuário e a senha inicial e copie os dados. Em outra janela privativa, entre como **Aluno** e escolha sua senha definitiva.

A prévia de contas guarda os dados em memória durante a execução do servidor. Use `npm run preview` para gerar a prévia HTML da trilha com progresso local, sem fluxo de contas. Use `npm test` para verificar as operações de contas.

## Netlify

`npm run build` gera o front-end em `public/` e a função em `functions/`. O arquivo `netlify.toml` configura a publicação.

Configure `DEV_PASSWORD` e `SESSION_SECRET` no ambiente de produção. Use uma chave aleatória de pelo menos 32 caracteres para `SESSION_SECRET`. Após publicar esta versão, a variável `STUDENT_PASSWORD` pode ser removida. As sessões anteriores precisarão de novo login.

O professor cria as contas em **Alunos**, escolhe o usuário e a senha inicial e entrega os dados de acesso. A senha inicial vale por sete dias. O aluno escolhe a senha definitiva no primeiro acesso e pode acompanhar as conclusões em **Meu progresso**. **Redefinir senha** preserva as conclusões e encerra as sessões abertas. **Excluir aluno** revoga o acesso e apaga o progresso da conta após confirmação. Um usuário recriado começa com progresso zerado.

Em **Alunos → Selecionar aulas**, o professor pode liberar todas as aulas atuais e futuras ou escolher uma lista por estudante. A seleção usa o ID de cada aula. A trilha mostra apenas as aulas liberadas com materiais publicados, numeradas a partir de 1 na ordem do curso. A restrição vale também para o progresso, e as conclusões reaparecem se a aula for liberada de novo.

Os materiais continuam no Netlify Blobs, no namespace `music-course`. As contas e o progresso são armazenados em `music-students`.

O bloco **Áudio** recebe um MP3 de até 20 MB. O arquivo é enviado em partes e fica no Netlify Blobs, no namespace `music-students`, com os prefixos `audio/` e `audio-part/`. Só o professor e os alunos com acesso a uma aula publicada que usa o áudio conseguem ouvi-lo. O envio precisa do servidor: use `npm run preview:accounts` para testar.

As cores, medidas e raios do site e dos blocos musicais ficam em `music/styles/tokens.css`. O módulo musical (`music.js`) carrega só quando uma página usa notação ou teclado. As imagens enviadas no editor ficam no armazenamento, com o prefixo `word-image/`.

Títulos de materiais e títulos H1, H2 e H3 dos textos podem ter um ícone. A lista fica em `title-icons.mjs`, e o valor é salvo como `nome:cor`.
