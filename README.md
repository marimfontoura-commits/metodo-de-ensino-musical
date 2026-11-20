# Método de Ensino Musical

A plataforma usa a estrutura de aulas, módulos e publicação do Desafio de Design. O editor oferece Piano, Pauta musical e Questão musical. A trilha inicial inclui a aula Ritmo e o módulo Pulso e compasso.

## Prévia local

1. Execute `npm ci`.
2. Execute `npm run preview:accounts`.
3. Abra o endereço local exibido no terminal, normalmente `http://localhost:8080`.
4. Entre como **Professor** com a senha temporária da prévia, exibida no terminal.
5. Abra **Alunos → Novo aluno**, crie um usuário e copie os dados. Em outra janela privativa, entre como **Aluno** e escolha sua senha definitiva.

A prévia de contas guarda os dados em memória durante a execução do servidor. Use `npm run preview` para gerar a prévia HTML da trilha com progresso local, sem fluxo de contas. Use `npm test` para verificar as operações de contas.

## Netlify

`npm run build` gera o front-end em `public/` e a função em `functions/`. O arquivo `netlify.toml` configura a publicação.

Configure `DEV_PASSWORD` e `SESSION_SECRET` no ambiente de produção. Use uma chave aleatória de pelo menos 32 caracteres para `SESSION_SECRET`. Após publicar esta versão, a variável `STUDENT_PASSWORD` pode ser removida. As sessões anteriores precisarão de novo login.

O professor cria as contas em **Alunos** e entrega a senha temporária individual, que tem validade de sete dias. O aluno escolhe sua senha no primeiro acesso. A opção **Gerar nova senha** preserva as conclusões e encerra as sessões abertas da conta. As novas contas começam com progresso zerado.

Os materiais continuam no Netlify Blobs, no namespace `music-course`. As contas e o progresso são armazenados em `music-students`.
